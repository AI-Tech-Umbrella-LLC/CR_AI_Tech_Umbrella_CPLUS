# Feed de mercado

Precios, ATH (cripto) y máximo de 52 semanas (acciones/ETF) de los activos que la gente tiene
cargados. La app, el asesor, la valuación y las alertas **leen del store** `market_price_cache`;
casi nunca le pegan a un proveedor en vivo.

## Tres caminos, una sola capa

| camino | dónde corre | cuándo | lee las llaves de |
|---|---|---|---|
| **Colector** — `scripts/market-data-collect.ts` | GitHub Actions, disparado por Vercel Cron | cada hora (minuto 17) | secrets y variables del Action |
| **En vivo** — `src/lib/market-data/providers.ts` | Vercel | cuando el store no tiene el dato fresco | env de Vercel |
| **Refresco rápido** — `src/lib/market-data/refresco-rapido.ts` | Vercel Cron | cripto cada minuto; acciones y ETF cada 5 con el mercado abierto y hasta 20 minutos después del cierre | env de Vercel |

Los tres piden acciones y ETF a través de la misma capa, `src/lib/market-data/vendors/`. Ahí
hay **una** implementación de cada proveedor, detrás de un contrato único (`getQuotes` /
`getHighlights`). Cambiar de proveedor es cambiar variables, no código.

El colector corre en GitHub y no en Vercel porque desde Vercel CoinGecko no respondía (timeouts
hasta para BTC, y el store terminaba en $0).

**Quién lo dispara.** Hasta diciembre de 2026 lo agendaba el `schedule` del propio workflow, y
GitHub descartaba casi todas las corridas (una por día o menos, con el cron cada hora). Ahora el
reloj lo pone Vercel Cron: `/api/market-data/dispatch` (minuto 17) pide un `workflow_dispatch` a la
API de GitHub, que sí corre siempre. Necesita en Vercel `GITHUB_DISPATCH_TOKEN`: un fine-grained
PAT de la cuenta `support@`, solo para este repo, con **Actions: Read and write**. Si falta, vence
o no tiene permiso, el cron responde 503/502 y se ve en rojo en Vercel → Cron Jobs. Rotarlo antes
de que venza.

## El refresco rápido

`/api/market-data/refresco-rapido` corre cada minuto y no depende de GitHub ni de que alguien abra
Inversiones. Escribe solo el precio; los máximos los sigue trayendo el colector por hora, que además
queda de respaldo.

- **Cripto, cada minuto.** BTC siempre, más lo que alguien tiene o vigila. Un lote a Binance
  (`data-api.binance.vision`), y Coinbase, moneda por moneda, para lo que falte. Nunca CoinGecko: su
  cuota es mensual. Un par sin operaciones en los últimos 10 minutos se descarta. Binance rechaza el
  lote entero si un solo par no existe, así que antes se filtra con la lista de pares vigentes, que se
  guarda un día.
- **Mismo ticker, otra moneda.** Binance y Coinbase se buscan por ticker y CoinGecko por id. Si el
  precio nuevo es más de 1,5 veces mayor o menor que uno de CoinGecko de las últimas 24 horas, no se
  escribe y sale en `dudosos`.
- **Acciones y ETF, cada 5 minutos**, de lunes a viernes de 9:30 a 16:15 de Nueva York, por la cadena
  de `MARKET_PROVIDER_STOCKS`. Las cuatro corridas desde las 16:00 guardan el precio de cierre: sin
  ellas, el último sería de las 15:55 hasta que pasara el colector. Hasta 30 símbolos por corrida (la
  mitad de las 60 llamadas por minuto de Finnhub), los más viejos primero.
- **Presupuesto.** Si `MARKET_BUDGET_DAILY_<PROVEEDOR>` está en **Vercel**, un proveedor que pasaría
  el umbral queda fuera de este camino. Twelve Data solo entra con su tope declarado.
- **No se pisan.** Un candado en Upstash que vence solo a los 35 segundos.

En Vercel → Logs, buscar `market-data.refresco-rapido`: una línea por corrida con pedidos, escritos,
fuentes, llamadas y milisegundos.

## Aviso cuando los precios envejecen

`/api/market-data/salud` corre cada 5 minutos y mira la edad de lo guardado:

| frente | se considera viejo |
|---|---|
| Cripto | BTC con más de 10 minutos, o más de la mitad de las demás monedas con más de 30 |
| Acciones y ETF | más de la mitad con más de 30 minutos, con el mercado abierto hace al menos media hora |

Con precios viejos registra `PRECIOS_VIEJOS` en cada corrida, responde 503 (se ve en rojo en Vercel →
Cron Jobs) y manda **un** correo por incidente a `OPS_ALERT_EMAIL`, con el remitente de los demás
correos. Cuando los precios llevan 15 minutos seguidos al día (35 en acciones), registra
`PRECIOS_RECUPERADOS` y manda otro. Ese margen evita un correo por hora si el refresco rápido está
caído y solo queda el colector.

`OPS_ALERT_EMAIL` va en Vercel. Sin ella no hay correo, solo el registro. El incidente abierto se
guarda en Upstash (`vigilancia:precios`).

## Las llaves viven en DOS lugares

**Esto ya costó una vuelta.** El `FINNHUB_TOKEN` del Action devolvió 401 desde el 2026-08-23, y
durante más de diez días nadie lo notó: la app seguía mostrando precios frescos de los ETF porque
el camino en vivo, con **otro** token (el de Vercel), los escribía cuando alguien abría Patrimonio.

Cada llave se carga en los dos lados, por separado:

| variable | Actions | Vercel | para qué |
|---|---|---|---|
| `MASSIVE_API_KEY` | secret | env | Massive, si está en la cadena de acciones |
| `TWELVEDATA_API_KEY` | secret | env | Twelve Data, si está en la cadena de acciones |
| `FINNHUB_TOKEN` | secret | env | Finnhub (respaldo) **y** el buscador de símbolos de la app |
| `COINGECKO_API_KEY` | secret | env | CoinGecko. Opcional: sin ella, API pública |
| `COINGECKO_API_PLAN` | variable | env | `pro` con cualquier plan pago. Ver abajo |
| `MARKET_PROVIDER_STOCKS` | variable | env | cadena de acciones/ETF |
| `MARKET_PROVIDER_CRYPTO` | variable | env | cadena de cripto |
| `MARKET_EXCHANGE_SUFFIXES` | variable | env | bolsas extra para Twelve Data |
| `MARKET_BUDGET_*` | variable | env, opcional | guarda de costo del colector y del refresco rápido |
| `MARKET_RUNS_PER_DAY` | variable | — | corridas por día del colector |

Al rotar una llave: **las dos**. Al cambiar de proveedor: **los dos**, y la cadena también.

## Elegir proveedor

La cadena es una lista en orden. El primero es el primario; los demás, respaldos que reciben
**solo** lo que los anteriores no resolvieron.

```
MARKET_PROVIDER_STOCKS=massive,finnhub     # Massive primario, Finnhub free de respaldo
MARKET_PROVIDER_STOCKS=twelvedata,finnhub  # Twelve Data primario
MARKET_PROVIDER_CRYPTO=coingecko
```

Sin setear, la cadena es la de siempre: `finnhub` para acciones y `coingecko` para cripto. Un
nombre mal escrito se descarta con aviso en el log.

### Massive vs. Twelve Data, lo que importa para decidir

| | Massive Stocks Starter | Twelve Data |
|---|---|---|
| Bolsas | **solo EE. UU.** | EE. UU. + Londres y otras |
| ETF UCITS (`VWRA.L`) | no los tiene: caen al respaldo | sí: `VWRA.L` → `VWRA:LSE` |
| Precio | 1 llamada para todos (snapshot) | 1 llamada para todos (lote) |
| Máximo 52 semanas | 1 llamada **por símbolo** (barras del año), con fecha | viene en la misma llamada, **sin fecha** |
| Cómo cobra | llamadas ilimitadas | **1 crédito por símbolo**, aunque vayan en lote |
| Frescura | 15 min diferido | según plan |

Con Finnhub free de respaldo, **un ETF de Londres no lo cotiza nadie** si el primario es Massive:
Finnhub free tampoco cubre Londres. Con la configuración de antes (`finnhub` solo), un UCITS cargado
no se habría recolectado. Twelve Data se eligió por esa capacidad, no por un hueco actual.

Twelve Data cotiza muchos instrumentos de Londres **en peniques** (`GBp`). El adaptador los pasa a
libras antes de guardarlos; sin eso un ETF de £98 quedaría como 9.800.

### CoinGecko: pasar de Demo a un plan pago

Los planes pagos (Basic incluido) usan otro host y otro header:

| plan | host | header |
|---|---|---|
| demo | `api.coingecko.com/api/v3` | `x-cg-demo-api-key` |
| pago | `pro-api.coingecko.com/api/v3` | `x-cg-pro-api-key` |

Mezclarlos **no degrada: falla**. Y las dos llaves no se distinguen mirándolas. Por eso el plan se
declara aparte con `COINGECKO_API_PLAN=pro`, y el cambio va **junto**: llave nueva + `pro`, en los
dos lugares, a la vez.

## Guarda de costo

El colector cuenta **créditos** por proveedor —lo que factura cada plan, no requests— y al final de
cada corrida imprime:

```
créditos coingecko: 1 esta corrida → ~24/día · tope 3300/día (1%)
créditos twelvedata: 3 esta corrida → ~72/día · tope 60/día (120%) — a este ritmo el plan se agota
```

El tope se configura en créditos por día: `MARKET_BUDGET_DAILY_COINGECKO=3300` (el Basic trae
100.000 al mes ÷ 30). Al pasar `MARKET_BUDGET_WARN_RATIO` (0.8 por defecto) sale un `::warning::`;
al pasar el 100%, un `::error::`. Ninguno de los dos corta la corrida.

Dos cosas que conviene saber:

- **Es una proyección.** Cada corrida es un proceso nuevo y no hay dónde guardar un acumulado sin
  migración: el "diario" es lo de esta corrida × `MARKET_RUNS_PER_DAY` (24). Es exacto mientras la
  cantidad de símbolos no cambie a mitad del día.
- **No ve el camino en vivo.** Vercel gasta del mismo plan si usa la misma cuenta, y el colector no
  lo cuenta. Por eso el aviso es al 80% y no al 100%.

## Autoverificación

El colector falla la corrida (y GitHub avisa por mail) en dos casos. En los dos **escribe primero**
lo que sí consiguió:

1. **Un tipo de activo entero sin precios.** Había acciones objetivo y ningún proveedor de la cadena
   trajo precio válido. El mensaje nombra la cadena y las llaves a revisar.
2. **El primario no resolvió nada.** Con cadena de más de uno, si el primario devolvió cero precios
   válidos, falla aunque el respaldo haya cubierto todo. Es el mismo silencio de Finnhub un piso más
   arriba: un proveedor pago con la llave vencida, tapado por el respaldo gratis, mientras la corrida
   sale verde. Si falla por esto, es la llave **o** que ese proveedor no cotiza esos símbolos.

Además, al arrancar avisa si un proveedor está en la cadena y **no tiene llave**: no falla, devuelve
vacío, y es exactamente como se esconde un 401.

## Nunca un $0

Un precio ≤0, `null` o `NaN` no se escribe: la fila del store conserva el último precio bueno y su
fecha. Un máximo inválido no se manda (ni en `null`), así que tampoco pisa el bueno de antes. Un
proveedor que devuelve 0 para un símbolo cuenta como que falló para ese símbolo, y el símbolo pasa
al siguiente de la cadena.

## Correr el colector a mano

```bash
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... FINNHUB_TOKEN=... \
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/market-data-collect.ts
```

Node ≥22.18 (el workflow usa 24). No hace falta `npm install`: el script y todo lo que importa es
TypeScript sin dependencias, y Node le quita los tipos al vuelo. Por eso los archivos de `vendors/`
se importan entre sí con la extensión `.ts` y no usan `@/`.
