# Pagos de Apple Wallet con un atajo de iOS (fase 1)

Cada vez que la persona paga con Apple Wallet, una automatización de **Atajos** manda el pago a
CARTERA+ (`POST /api/ingest/wallet`). No hace falta un build nuevo de la app de iOS.

## Qué pasa con cada pago

| Situación | Respuesta (`estado`) | Qué hace CARTERA+ |
|---|---|---|
| El comercio tiene regla con sobre y «Registrar solo cuando ya conozco el comercio» está encendido | `registrado` | Crea la transacción confirmada (origen `apple_wallet`). |
| Cualquier otro caso | `por-revisar` | Deja una propuesta en **Transacciones → Por revisar**. Al confirmarla con un sobre, «Recordar este comercio» crea la regla. |
| El mismo pago ya entró (reintento del atajo, o el aviso del banco llegó antes) | `duplicado` | Nada. |
| Importación apagada en Configuración | `desactivado` | Nada. |
| El pago no trae monto | `sin-monto` | Nada. |
| El plan no incluye la ingesta (Pro+) | `sin-plan` | Nada. |
| Llave inválida o revocada | `no-autorizado` (401) | Nada. |

Todas las respuestas traen `mensaje`, que es lo que el atajo muestra en la notificación.

## Activarlo (un minuto, sin armar nada en Atajos)

Todo se hace desde **Configuración → Pagos con Apple Wallet** (web o la app en el iPhone):

1. **Importar mis pagos de Apple Wallet:** al encenderlo, CARTERA+ genera tu llave (`cpw_…`) y
   la deja **copiada** («Llave copiada»). Mientras se muestra, «Copiar llave» la vuelve a copiar.
   Solo se ve esta vez; si la perdés, «Revocar y generar nueva».
2. **Agregar atajo:** abre el atajo compartido «Cartera + Pago». Atajos te pide la llave: pegala
   y tocá **Agregar atajo**.
3. **Activar automatización:** abre Atajos. En **Automatización**, encendé «Cartera + Pago» y
   elegí **Ejecutar inmediatamente**.
4. **Probar conexión:** corre el atajo una vez. Al volver a CARTERA+ dice **Conectado ✓** si el
   servidor lo recibió; si en un minuto no llegó, «Todavía no llegó: revisá el paso 3».

La llave se puede pegar con o sin `Bearer`, con espacios o comillas: el servidor la limpia.
La prueba solo mira si la llave se usó (`last_used_at`); un atajo corrido sin un pago de Wallet
de entrada llega sin monto (`sin-monto` o `invalido`) y no registra nada, pero ya cuenta como uso.

## Mantener el atajo compartido

El atajo «Cartera + Pago» se comparte por iCloud y su enlace va en
`NEXT_PUBLIC_WALLET_SHORTCUT_URL` (el botón «Agregar atajo»). Cómo está armado:

- Una automatización de **Wallet** (cualquier tarjeta, Ejecutar inmediatamente) que llama al
  atajo con la transacción.
- La llave va en una acción **Texto** con el contenido `PEGA_TU_LLAVE`, configurada como
  **pregunta de importación** («Al importar, preguntar»: «Pegá tu llave de CARTERA+»).
- **Obtener contenido de URL**: `POST https://carteraplus.aitechumbrella.com/api/ingest/wallet`,
  encabezado `Authorization` = `Bearer [Texto]` (la variable de la acción Texto), cuerpo JSON:

  | Clave | Valor |
  |---|---|
  | `comercio` | Comercio |
  | `monto` | Importe |
  | `tarjeta` | Tarjeta o pase |
  | `nombre` | Nombre |
  | `fecha` | Fecha actual |

- **Obtener valor del diccionario** → `mensaje`, y **Mostrar notificación** con ese valor.

Reglas:

- **Nunca** lo compartas con una llave real adentro: antes de compartir, la acción Texto tiene que
  decir `PEGA_TU_LLAVE`. Una llave compartida deja registrar pagos en esa cuenta a quien tenga el
  enlace; si pasó, revocala en Configuración.
- El nombre tiene que seguir siendo **«Cartera + Pago»**: «Probar conexión» lo corre por nombre.
- Cada cambio al atajo exige **volver a compartirlo** (iCloud da un enlace nuevo) y actualizar
  `NEXT_PUBLIC_WALLET_SHORTCUT_URL` en Vercel. El enlace viejo sigue instalando la versión vieja.

### Armarlo a mano (si no hay enlace compartido)

Sin `NEXT_PUBLIC_WALLET_SHORTCUT_URL` no aparece «Agregar atajo». Se arma igual que arriba, en
**Atajos → Automatización → Nueva automatización → Wallet → Nuevo atajo en blanco**, con la llave
en el encabezado: `Authorization` = `Bearer cpw_…`.

## Si no llega nada

- **Datos móviles para Wallet:** Ajustes → Datos móviles → activá **Wallet** (y **Atajos**). Sin
  eso, el atajo no sale cuando pagás fuera del Wi-Fi.
- Revisá que la automatización diga «Ejecutar inmediatamente»; si pide confirmación, el pago
  queda esperando hasta que la toques.
- **Atajos duplicados:** si en Atajos aparece «Cartera + Pago 2» (se agregó dos veces), «Probar
  conexión» corre el viejo. Dejá uno solo, llamado exactamente «Cartera + Pago».
- Si la notificación dice que la llave no es válida, generá una nueva en Configuración, borrá el
  atajo y volvé a agregarlo (paso 2) con la llave nueva.

## Detalles técnicos

- **Llave:** `cpw_` + 32 bytes aleatorios. Solo se guarda su sha256 en
  `wallet_ingest_tokens`; nunca se loguea. Apagar la importación o regenerar revoca las vivas.
  `tokenDeAutorizacion` acepta `Bearer cpw_…`, `cpw_…` sola, `Bearer Bearer cpw_…`, espacios o
  saltos de línea alrededor y comillas; lo que queda tiene que ser `cpw_` + base64url.
- **Monto:** se lee como lo formatea Atajos según la región («₡5 000,00», «$12.34», «CRC 5.000»).
  `₡`/`CRC` → CRC, `$`/`US$`/`USD` → USD; sin símbolo, la moneda principal de la persona.
- **Idempotencia:** `external_ref = wallet:` + hash(usuario, comercio normalizado, monto, moneda,
  minuto del pago).
- **Conciliación:** antes de crear nada, `reconcile.buscarCandidato` compara en ±1 día contra las
  transacciones y las propuestas pendientes del hogar que entraron por **otra** puerta (correo del
  banco, recibo, a mano). Lo que vino de Wallet no se compara: dos cafés iguales el mismo día son
  dos pagos. El reintento del mismo pago lo frena `external_ref` (mismo minuto).
- **Rate-limit:** 20 pagos por minuto por llave y 60 intentos por minuto por IP (Upstash).
- **Plan:** el mismo gate que la lectura de correo (`email_ingest`, Pro+).
