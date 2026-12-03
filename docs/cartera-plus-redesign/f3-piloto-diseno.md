# F3 · Piloto: Home v2 y Gastos (decisión 63)

Diseño, no implementación. Lo que sigue es el inventario de lo que hay, la lista de lo que falta,
los PR propuestos con su coste, y el criterio de salida del blueprint traducido a pruebas que se
puedan correr. Las secciones del blueprint que manda son la **10 · Dashboard master proposal** y la
de **Gastos y sobres** dentro de la 11, con la arquitectura de la 14.

Todo lo que se afirma acá del código está verificado contra `main` en `098fd3a6`. Donde digo
«falta», es que lo busqué y no está.

---

## 1. Inventario de hoy

### `/dashboard`

`src/app/(dashboard)/dashboard/page.tsx` (148 líneas) carga y
`src/modules/dashboard/components/dashboard-view.tsx` (402) pinta. Siete bloques del mismo peso, que
es justo lo que el blueprint llama «falla la prueba de 5 segundos»:

| Bloque                    | Componente                                    | Datos                                      |
| ------------------------- | --------------------------------------------- | ------------------------------------------ |
| Saludo + marca del agente | `AgentMark`                                   | —                                          |
| Observaciones             | `observations.tsx`                            | `DashboardInsights` (`engine/insights.ts`) |
| Hub de configuración      | dentro de `dashboard-view`                    | `profile_completion`                       |
| Norte                     | `NorteBand` ← `engine/pillars.ts` (`NorteVM`) | `BaseSummary`, metas                       |
| Cuatro pilares            | `PillarCard` ×4 ← `PillarVM`                  | `engine/pillars.ts`                        |
| Salud + composición       | `HealthCard` + `CompositionCard`              | `HealthScore`, `expenseByNature`           |
| Perspectivas              | `PerspectivesCard`                            | genérico                                   |

**Del núcleo de gráficos ya usa**, y esto es lo que hace el piloto más barato de lo que parece:
`ChartFrame`, `LeyendaDona` y `DonutChart` (por `charts/lazy`) — la dona de composición entró al
marco en la 26.3 (#919). O sea que la tarjeta que el blueprint saca del Home es, hoy, la única que
ya está migrada.

**Motores existentes del módulo**: `engine/pillars.ts` (los `PillarVM` y el `NorteVM`),
`engine/kpis.ts` (`FlujoKpi`, `AhorroKpi`, `DeudasKpi`, `InversionesKpi`, `LibertadKpi`,
`PatrimonioKpi`), `engine/home-cards.ts` (`selectPresupuesto`, `selectIngresos`, `selectGastos`,
`selectAhorros`, `selectDeudas`, `selectInversiones`, `selectProteccion`, `selectPatrimonio`),
`engine/vs-mes.ts`, `engine/insights.ts`. Servicios: `dashboard-service.ts`,
`home-cards-service.ts`.

### `/gastos`

`src/app/(dashboard)/gastos/page.tsx` compone tres piezas y nada más:

1. `EssentialExpenseSummary` (de `wealth`),
2. `RitmoPanel` (`components/shared/ritmo-panel`) con `getSenalesRitmo` y `getSobresOciosos`, solo
   si el periodo es el mes en curso,
3. `IncomeExpenseSection` de `financial-base/components/v2/sections.tsx` con `kind="expense"`.

Dentro de esa sección: los **frascos** (`components/v2/expense-jars/`, 13 ficheros, con `jar-row`,
los modales normal/vinculado/huérfanos, la barra de herramientas y el modal de aviso del
presupuesto) sobre el motor puro `engine/expense-jars.ts`; el **histórico** `HistoricoGasto` del
núcleo con su `LeyendaHistoricoGasto` y `tablaHistoricoGasto`; la **dona** de reparto; y un
`PerformanceChart`.

**Del núcleo ya usa**: `ChartFrame`, `HistoricoGasto`, `LeyendaHistoricoGasto`,
`tablaHistoricoGasto`, `LeyendaDona`, `describirGrafico`, `tablaDeDatos`, `DonutChart`,
`PerformanceChart`, `diasDelMes`. Es la ruta más migrada del producto: la 26.4 (#920) le pasó la
dona al marco y la 26.5 cerró la fase 2.

---

## 2. Servicios de datos: lo que hay y lo que falta

### «Libre para gastar» **no existe**

Lo busqué por los cuatro nombres posibles (`libre para gastar`, `libreParaGastar`, `freeToSpend`,
`free_to_spend`) y no aparece en `src/`: solo en el blueprint y en `08-technology-decision.md`, las
dos veces como fórmula **pendiente**. Hay que construirlo, y es la primera dependencia de todo lo
demás.

Lo que la fórmula del blueprint necesita, y de dónde sale:

| Término                                      | Dónde vive hoy                                                                                                                                                              | Estado                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `ingreso_esperado_mes`                       | `budget_items` de ingreso del periodo, materializados por `ensureRecurringIncome` (`budget-service.ts:619`, lo llama `base-view.ts:67`)                                     | **existe**                                                             |
| ingreso real                                 | `BaseSummary.realIncome` (`base-service.ts:51`)                                                                                                                             | **existe**                                                             |
| `gasto_real_a_hoy`                           | `BaseSummary.realExpense`, y por sobre `ExpenseRangeView.expenseByKey`                                                                                                      | **existe**                                                             |
| cuotas de deuda no pagadas del mes           | `debt_payments` + `recomputeFromPayments`; los frascos vinculados ya saben qué entidad tiene compromiso mensual (`jar.kind === "linked"`, `linkedKind`)                     | **falta el agregado**: hay que preguntar «de este mes, qué no se pagó» |
| aportes DCA/metas planificados no ejecutados | `holding_contributions` con su índice único `(holding_id, period_year, period_month)`, y el insight `aporte_pendiente` (`detectors.ts:357`) que ya detecta exactamente esto | **existe la detección**, falta sumarla en ₡                            |
| líneas de sobres fijos sin transacción       | `budget_items.source_kind ≠ 'manual'` + recurrencia; `engine/derived-budget.ts` y `syncDerivedBudget`                                                                       | **falta el agregado**                                                  |

**Lo que debe devolver el servicio nuevo** (`free-to-spend-service.ts`, en `financial-base`, que es
donde viven el presupuesto y las transacciones):

```ts
type LibreParaGastar = {
  monto: number; // el titular
  moneda: string;
  ingresoEsperado: number; // los tres términos, para el tooltip de la fórmula
  gastoAHoy: number;
  compromisosPendientes: number;
  // El ritmo: una serie por día del mes con el acumulado ideal y el real, y el día de hoy.
  ritmo: { dia: number; ideal: number; real: number }[];
  hoy: number;
  // El veredicto, ya resuelto en el servidor: la pantalla no vuelve a decidir el signo.
  veredicto: "al_ritmo" | "por_encima" | "por_debajo" | "mes_recien_abierto" | "sin_presupuesto";
  desvio: number; // ₡ contra el ritmo ideal, con signo
};
```

Tres cosas que el blueprint pide y que conviene fijar antes de dibujar, porque son decisiones y no
detalles:

- **El ritmo ideal no es una recta** cuando hay ingresos quincenales: se construye con las fechas de
  cobro esperadas si existen (las sabe `engine/income-schedule.ts`) y con una recta cuando no. El
  servicio devuelve la serie ya construida; la pantalla no la calcula.
- **Casos borde declarados**, no inferidos: `mes_recien_abierto` (día 1-2) y `sin_presupuesto` son
  estados del veredicto, para que la UI no tenga que adivinar con un `if` sobre el monto.
- **La zona horaria**: «el día de hoy» sale de `lib/time/user-time`, nunca de `new Date().getDate()`
  — en Vercel eso es UTC y el día del mes se corre.

### Gastos

| Pieza del blueprint                                                                            | Estado                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trayectoria acumulada ideal vs real del mes                                                    | **falta** (la comparte con el titular del Home: el mismo `ritmo` del servicio de arriba)                                                                                                                                                                                                       |
| Treemap por sobre con drill-down grupo → sobre → categoría                                     | **falta** el gráfico; los datos están en `expenseByKey` + `engine/expense-jars.ts`, que ya agrupa en 6 grupos + 4 vinculados                                                                                                                                                                   |
| Tendencia 12 meses apilada por grupo                                                           | **existe** (`HistoricoGasto` + `ExpenseRangeView.history` y `budgetByMonth`, con `?range` de `1m                                                                                                                                                                                               | 3m  | 6m  | ytd | all`) |
| Top comercios                                                                                  | **falta el agregado**: `transactions.merchant_or_source` existe por fila, y hay comparación difusa de comercios en `lib/ingestion/reconcile.ts`, `lib/ai/statement-reconcile.ts` y la guarda anti-duplicado, pero no hay servicio que agrupe                                                   |
| Anomalías                                                                                      | **falta**: `src/lib/insights/detectors.ts` tiene 13 detectores y **ninguno** es de anomalía (el más cercano es `detectDisfruteSpike`). La regla del blueprint —transacción > media + 2σ de su categoría en 6 meses, o categoría > 1,3× su promedio de 3 meses— no está escrita en ningún sitio |
| Lista de sobres con «queda» y estado                                                           | **existe** (`jar-row`)                                                                                                                                                                                                                                                                         |
| Presupuesto como control center: presupuestado · real · comprometido · disponible · proyectado | **parcial**: los tres primeros existen; «comprometido» y «proyectado» salen del mismo agregado de compromisos que pide el titular                                                                                                                                                              |
| Interacción enlazada (clic en sobre filtra tendencia y comercios)                              | **falta**; `nuqs` ya está instalado y es lo que el blueprint propone para llevar el filtro en la URL                                                                                                                                                                                           |

---

## 3. Lo que el blueprint exige contra lo que la cuenta demo permite mostrar

La cuenta demo (`scripts/demo/seed-demo-familia.mjs`) tiene **12 meses cerrados** con arco
antes/después más el mes en curso a medias, anclada al instante congelado. Eso cubre casi todo:

| Lo que exige el blueprint           | ¿La demo lo puede mostrar?                                                                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titular con ritmo del mes           | **Sí**: el mes en curso está cortado en «hoy» a propósito                                                                                                                                                                                                             |
| Tendencia 12 meses por grupo        | **Sí**: 12 cerrados es exactamente el mínimo                                                                                                                                                                                                                          |
| Treemap grupo → sobre → categoría   | **Sí**: el guion llena los 6 grupos normales y los 4 vinculados                                                                                                                                                                                                       |
| Anomalías (media + 2σ a 6 meses)    | **Sí**, con una salved: el arco antes/después mete un salto deliberado en enero 26 («giro»), así que los meses de la frontera van a dar anómalos _de verdad_. Es una propiedad de la demo, no un defecto, pero las capturas la van a mostrar y conviene decirlo antes |
| Compromisos de los próximos 14 días | **Sí**: deudas, metas y aportes DCA están sembrados                                                                                                                                                                                                                   |
| **Top comercios**                   | **NO.** Esto es el hallazgo que más cambia el plan                                                                                                                                                                                                                    |

**El detalle de los comercios.** En el sembrador, `merchant_or_source` aparece en **5 filas** y con
**2 valores distintos**: «BAC Credomatic» y «Banco de Costa Rica», y las dos en transacciones
vinculadas. El ayudante que crea los gastos normales —`gasto(fecha, desc, monto, catKey, nature)`,
línea 1078— llena `description` y **no** `merchant_or_source`. O sea que un panel de top comercios
sobre la cuenta demo sale vacío, o con dos bancos.

Consecuencia concreta para el plan: `feat/gastos-merchants-anomalies` **depende de sembrar
comercios**, y ese cambio del sembrador mueve casi todas las capturas que listan transacciones
(`/transacciones`, `/gastos`, `/m/*`). Hay dos salidas y las dos cuestan:

1. **Sembrar comercios reales de Costa Rica** (Automercado, Walmart, Gasolinera Delta, Soda…) sobre
   los gastos del guion. Es lo correcto para el producto: deja ver la pantalla que el blueprint
   quiere. Cuesta un PR propio, con su diff visual y su revisión, antes del de comercios.
2. **Derivar el comercio de `description`** cuando `merchant_or_source` es nulo. Barato, pero
   convierte el panel en una lista de descripciones y el agregado deja de significar lo que dice.

Recomiendo la 1, en su propio PR (`chore/demo-comercios`), antes de los dos últimos de la cadena.
No lo cuento entre los cinco PR que pediste, pero sin él el quinto no tiene qué mostrar.

---

## 4. PR propuestos

Cada uno con las rutas que mueve el diff visual, las dependencias y las corridas. «Corridas» cuenta
**1 verde por PR** más las de los rebases que la cola serial obliga (ver
`ruleset-estricto-cola-serial`): con `strict`, cada merge invalida al siguiente.

### 1 · `feat/free-to-spend-service`

- **Qué**: el servicio y su motor puro. Sin interfaz.
- **Rutas del diff**: **ninguna**. `Diff visual` sale saltado, que cuenta como verde.
- **Depende de**: nada. Es la raíz.
- **Pruebas**: unitarias del motor (los tres términos, el ritmo con cobros quincenales y sin ellos,
  los dos casos borde, y el signo del desvío). Es una fórmula nueva, así que por la regla del
  blueprint lleva test propio.
- **Corridas**: 1.

### 2 · `feat/home-v2`

- **Qué**: las seis franjas de la sección 10. El titular con `KpiHero` + el gráfico de ritmo
  (Recharts, nivel 1), las tres tarjetas de contexto, la acción única, las señales, el riel
  compacto y el registro rápido. Salen del Home la dona de composición, el hub completado y las
  perspectivas genéricas.
- **Rutas del diff**: `/dashboard` (6 capturas) y `/m` si la versión móvil entra en el mismo PR.
  Recomiendo que **no**: el móvil en su propio PR, para que el zip de Elsa sea legible.
- **Depende de**: el 1.
- **Pruebas**: las de la sección 6 de abajo.
- **Corridas**: 1 + 1 de rebase = **2**.

### 3 · `feat/gastos-trajectory`

- **Qué**: la trayectoria acumulada del mes en `/gastos`, con la marca de hoy y la línea de
  presupuesto. Reutiliza el `ritmo` del servicio 1 — el mismo número que el titular del Home, que es
  la razón de que el servicio vaya primero.
- **Rutas del diff**: `/gastos` (6) y `/m/gastos` si entra.
- **Depende de**: el 1. Es independiente del 2.
- **Corridas**: 1 + 1 de rebase = **2**.

### 4 · `feat/gastos-treemap-linked`

- **Qué**: el treemap con drill-down y el enlace: clic en un sobre filtra la tendencia y los
  comercios, con el filtro en la URL (`nuqs`). Primer gráfico de **ECharts 6 modular**, así que trae
  el envoltorio `EChart` y la tabla accesible alternativa.
- **Rutas del diff**: `/gastos` (6).
- **Depende de**: el 3 (comparten pantalla; si van en paralelo, el segundo rebasa sobre el primero).
- **Ojo**: es el PR que estrena ECharts, así que es también el que tiene que probar el presupuesto
  de peso — que `echarts` **no** aparezca en el chunk de `/dashboard`.
- **Corridas**: 1 + 1 de rebase = **2**.

### 5 · `feat/gastos-merchants-anomalies`

- **Qué**: el agregado de comercios y el detector de anomalías con la regla del blueprint, como
  detector nuevo en `src/lib/insights/detectors.ts` para que entre por la campana y por las señales
  del Home sin cablear nada aparte.
- **Rutas del diff**: `/gastos` (6), `/dashboard` (6, por la señal nueva) y la campana.
- **Depende de**: el 4, y de `chore/demo-comercios` para tener qué mostrar.
- **Corridas**: 1 + 1 de rebase = **2**.

**Total: 9 corridas** para los cinco, más 1 del PR del sembrador de comercios = **10**, más las
revisiones de Elsa (cuatro zips: Home, trayectoria, treemap, comercios).

**Orden recomendado**: 1 → (2 ‖ 3) → 4 → `chore/demo-comercios` → 5. El 2 y el 3 no se pisan
(pantallas distintas), así que pueden ir en paralelo si la cola de merges lo permite. **El último de
la cola tiene que ser siempre uno cuya evidencia sea el diff visual**, por lo que aprendimos en la
ronda 30: un merge cancela la corrida de `main` del commit anterior y con ella los artefactos de
capturas, así que el PR que colgaba de ese SHA pierde la línea base y su `Diff visual` muere por una
causa mecánica (ver `merge-cancela-la-linea-base-visual`).

---

## 5. Lo que hay que decidir antes de dibujar

1. **Comercios en la demo**: sembrarlos (recomendado) o derivarlos de `description`.
2. **Móvil en el mismo PR o aparte.** Recomiendo aparte, por el tamaño del zip.
3. **La corrección previa obligatoria del blueprint.** Dice que el diagnóstico de deuda del panel
   lee el ancla (`debts.balance`) en vez del saldo vivo (`recomputeFromPayments`), que eso produce
   la alerta falsa de la tarjeta BAC, y que la rama `claude/agitated-wescoff-65711d` ya lo corrige
   y **debe mergearse antes del rediseño del Home**.

   Lo que verifiqué: esa rama **no existe en el remoto** (`git ls-remote --heads`), y
   `selectDeudas` sigue leyendo `d.balance` (`engine/home-cards.ts:216-222`), alimentado por
   `dashboard-service.ts:214` (`saldos: deudas.valor.debts.map((d) => d.balance)`).
   `recomputeFromPayments` vive en `control/engine/amortization.ts:273` y el panel no lo llama.

   O sea que la dependencia está **abierta**, y no la cierro acá porque arreglar un diagnóstico de
   deuda no es un pulido de interfaz: es un número que la gente lee. Hay que decidir si el arreglo
   se rehace (y entonces es un PR propio, antes del 2) o si el blueprint se corrige porque el ancla
   sí se mantiene al día. No afirmo cuál: para saberlo hay que mirar quién escribe `debts.balance`
   al registrar un pago, y eso es trabajo de ese PR, no de este diseño.

---

## 6. El criterio de salida, traducido a pruebas

El blueprint pide tres cosas para aprobar el piloto. Dos se pueden automatizar y una no, y conviene
no fingir que sí.

### a) La prueba de 5 segundos de Memo — **no se automatiza, pero su estructura sí**

El criterio literal es: «un usuario que nunca vio la app, en 5 segundos, dice cuánto puede gastar, si
va bien o mal este mes, y qué es lo primero que debería hacer». Eso lo dice una persona, no un test.
Lo que sí se puede afirmar es la **estructura que lo hace posible**, y es lo que propongo como spec
de a11y en `tests/a11y/home-v2.spec.ts`:

- **Un solo dato grande**: exactamente un elemento con el tamaño del titular dentro del Home. Se
  mide con `getComputedStyle(...).fontSize` sobre los candidatos y se afirma que hay uno y solo uno
  por encima del umbral del `KpiHero`. Si mañana alguien añade un segundo número gigante, la
  jerarquía se rompe y el caso lo dice.
- **El veredicto es texto, no solo color**: el titular tiene una frase con el signo («vas ₡ X por
  encima del ritmo ideal»), afirmada por contenido. Es también el requisito de la skill `dataviz`
  («nunca depender solo del color»).
- **Una sola acción primaria**: un único elemento con el rol de la acción destacada.
- **Tres números, no más, por encima del pliegue** a 390 px: se cuentan los `.tnum` visibles dentro
  del primer viewport. El blueprint dice «si hay que leer más de tres números, la jerarquía falla»;
  eso es contable.
- **El gráfico de ritmo tiene su tabla**: la invariante del marco, que ya custodia `ChartFrame`.

### b) Home sin ECharts — **test de artefacto, no de código**

El blueprint lo escribe como criterio de CI: «`next experimental-analyze` no muestra `echarts` en el
chunk cliente de `/dashboard`». Traducido a lo que este repo ya sabe hacer —la regla (e) de las
rondas: verificar el artefacto, no el código de salida—:

```bash
rm -rf .next && node scripts/dev/con-env.mjs npm run build
# y entonces, sobre el manifiesto de la ruta:
#   los chunks de /dashboard no pueden contener "echarts"
```

Como guarda permanente, un test de Vitest que lea `.next/app-build-manifest.json`, resuelva los
chunks de `/dashboard` y falle si alguno trae `echarts`. Dos cosas que hay que cuidar para que la
guarda no sea un adorno: que **falle de verdad** si se importa ECharts en el Home (se comprueba
importándolo a propósito una vez), y que **no pase por ausencia** — si el manifiesto no existe o no
tiene la ruta, el test falla diciendo eso, no pasa en silencio. Es el mismo modo de fallo que ya nos
mordió con un localizador que afirmaba sobre una cadena vacía.

### c) Capturas en 3 anchos — **ya lo tenemos**

El arnés toma 2 temas × 3 anchos (390, 768, 1280) de cada ruta, así que el criterio se cumple con
añadir las rutas nuevas a `scripts/qa/routes.json` si alguna lo es (ninguna de las cinco lo es: son
las dos de siempre). Lo que sí hay que hacer en cada PR del piloto es el zip con su `ALTURAS.txt`
para Elsa, separando causas como en #954.

### d) Lo que el blueprint pide y no está en el criterio de salida

Por honestidad con la lista: la sección 23 del blueprint también exige **axe sin violaciones
serias** y el **presupuesto de peso** antes de reemplazar una pantalla. El primero ya corre (los dos
shards de `E2E a11y`); el segundo solo existe como criterio para ECharts y haría falta un número
para el bundle del Home si se quiere exigir de verdad.

---

## 7. Correcciones posteriores al diseño (3-dic-2026)

Tres afirmaciones de este documento se revisaron contra `main` (`380d0895`) antes de escribir el
primer PR. Se dejan acá, y no reescribiendo lo de arriba, para que se vea qué cambió y por qué.

1. **La «corrección previa obligatoria» (§5.3) ya está en `main`: no hace falta un PR.** El
   diagnóstico de deuda del panel no lee el ancla. `dashboard-service.ts:214` toma
   `deudas.valor.debts.map((d) => d.balance)`, pero ese `d` es un `DebtVM` de `getDebtsOverview`,
   y su `balance` sale de `currentDebtBalance` (`debts-service.ts:93`, ancla replayada por los
   pagos) — la misma función que usan Patrimonio y las fichas (`home-cards-service.ts:176`). El
   diagnóstico de `getControlSummary` se corrigió con `deriveDebtsForEngine`. Lo cubren
   `tests/unit/deuda-vigente-canonica.test.ts`, `debt-diagnosis-saldada.test.ts` y
   `debt-saldada-no-abono.test.ts`. La decisión 66 se cierra por evidencia y el blueprint se
   corrige: `debts.balance` es el ancla por diseño, y nadie que responda «cuánto debo» la lee
   cruda.
2. **Los aportes a inversión no son un compromiso aparte (§2).** `aporte_pendiente`
   (`detectors.ts`) no detecta un aporte sin ejecutar: detecta un aporte ya registrado cuyo precio
   falta confirmar. El aporte mensual de una posición recurrente se registra solo como gasto al
   cargar Patrimonio o el panel (`ensureMonthlyContributions`), así que ya está dentro de
   `gasto_real_a_hoy`. Los compromisos son las líneas derivadas de gasto del presupuesto
   (`source_kind` ≠ `manual`): cuota de deuda, aporte a meta, prima de póliza y recurrentes.
3. **El ritmo ideal no carga los compromisos como si fueran gasto repartible.** Una recta sobre
   todo el presupuesto deja «por encima del ritmo» a quien paga el alquiler el día 1. En el
   servicio, la parte comprometida entra en el ideal el día en que se paga y solo el presupuesto
   variable se reparte en el mes (en recta, o por tramos de cobro cuando todas las fuentes de
   ingreso tienen día conocido). El tipo cambia en dos cosas respecto del de §2: `ritmo[].real`
   es `number | null` (nulo en los días que no llegaron) y se agregan `compromisos` (el detalle),
   `diasDelMes`, `diasRestantes` y `porDia`. La franja de «al ritmo» es ±5 % del presupuesto
   variable (`TOLERANCIA_RITMO`).
