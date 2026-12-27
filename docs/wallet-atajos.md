# Pagos de Apple Wallet con un atajo de iOS (fase 1)

Cada vez que la persona paga con Apple Wallet, una automatización de **Atajos** manda el pago a
CARTERA+ (`POST /api/ingest/wallet`). No hace falta un build nuevo de la app de iOS.

## Qué pasa con cada pago

| Situación | Respuesta (`estado`) | Qué hace CARTERA+ |
|---|---|---|
| El comercio tiene regla con sobre y «Registrar solo cuando ya conozco el comercio» está encendido | `registrado` | Crea la transacción confirmada (origen `apple_wallet`). |
| Cualquier otro caso | `por-revisar` | Deja una propuesta en **Transacciones → Pagos por guardar**. Al confirmarla con un sobre, «Recordar este comercio» crea la regla (también en los avisos de gasto del banco). |
| El pago trae comercio pero no monto | `monto-pendiente` | Lo anota aparte, en **Transacciones → Falta el monto**. Ver «Cuando falta el monto». |
| El mismo pago ya entró (reintento del atajo, disparador que corrió dos veces, o el aviso del banco llegó antes) | `duplicado` | Nada. |
| Importación apagada en Configuración | `desactivado` | Nada. |
| No trae ni comercio ni monto (es «Probar conexión» o el botón ▶), o trae comercio pero no se pudo anotar | `sin-monto` | Nada. Si no se pudo anotar, el mensaje pide registrarlo a mano. |
| El atajo mandó el nombre de una variable («Shortcut Input → Amount») en vez del valor, y no llegó ni un comercio real ni un monto | `sin-monto` | Nada. El mensaje dice cómo corregirlo. Ver «El atajo manda el nombre del campo». |
| El plan no incluye la ingesta (`email_ingest` en `src/lib/plan.ts`) | `sin-plan` | Nada. |
| Llave inválida o revocada | `no-autorizado` (401) | Nada. |

Todas las respuestas traen `mensaje`, que es lo que el atajo muestra en la notificación.

## Dónde se ven los pagos que esperan

| Dónde | Qué se ve |
|---|---|
| Hoy (`/m` v2), con datos del mes o sin ellos | Una tarjeta debajo de la cifra principal con el más reciente y **Elegir sobre** (o **Completar pago** si falta el monto). Con más de uno, «Ver los N». |
| Flujo → Transacciones (`/m` v2) | Un grupo **Pagos por guardar** arriba de la lista. Cada pago dice «Falta el sobre» o «Falta el monto». |
| Panel de la web | Un aviso con el más reciente, que lleva a las tarjetas de Transacciones. |
| Transacciones de la web y «Administrar movimientos» de `/m` | Las bandejas **Falta el monto** y **Pagos por guardar**. |

En `/m` v2 los dos lugares abren la misma hoja, sin salir de la pantalla: se toca el sobre y
**Guardar gasto**. El sobre que ya se usó en ese comercio va primero. «Recordar este comercio» viene
encendido. **Corregir** deja cambiar monto, moneda, comercio, fecha y nota, y **No es un gasto mío**
lo quita de la lista. Hasta que se guarda, el pago no suma en los gastos.

En las bandejas, las fechas y la selección múltiple aparecen desde 5 pagos (`MINIMO_PARA_LOTE`). Para
confirmar de a uno hay que elegir el sobre; un lote puede ir sin sobre y queda en «Por clasificar».

## Cuando falta el monto

A veces Wallet avisa del pago sin decir de cuánto fue. El pago no se pierde: queda con estado
`sin_monto` y no cuenta como gasto hasta que tenga importe. Como todo lo que espera revisión, se
borra a los 30 días si nadie lo completa. Se completa de una de dos maneras:

- **Con el correo del banco.** Cuando llega el aviso de un gasto en un comercio parecido, con la
  misma fecha o un día de diferencia, le pone el monto, la moneda y la tarjeta. El comercio y la
  fecha siguen siendo los del pago. Gana el pago de la misma fecha y, entre iguales, el más viejo.
  El pago pasa a **Pagos por guardar**, o se registra solo si quien pagó tiene encendido «Registrar solo
  cuando ya conozco el comercio», hay regla con sobre, el aviso es confiable (0,9 o más) y ese
  gasto no está ya registrado por otro lado.
- **A mano.** En **Transacciones → Falta el monto** se escribe cuánto fue y se guarda, o se toca
  «No fue una compra» para quitarlo. Un monto escrito por la persona nunca se pisa. Si ya hay un
  gasto que parece el mismo, no se registra otra vez: pasa a **Pagos por guardar** y ahí se decide.

No se anota un pago sin monto si en los últimos 2 minutos ya se anotó otro de esa persona en un
comercio parecido, ni si en los últimos 30 minutos llegó un aviso del banco de ese comercio, con
fecha de compra a un día o menos, que no está unido a otro pago.

**Si el pago y el aviso traen tarjetas distintas** (últimos 4 dígitos), no se unen: son dos compras.
Apple Pay puede mostrar dígitos distintos a los de la tarjeta física; en ese caso la persona escribe
el monto.

**Cuando el pago ya es un gasto registrado**, el aviso del banco se une solo si es claramente el
mismo: monto, moneda y fecha iguales, comercio parecido y sin tarjetas distintas. Cada gasto recibe
un solo aviso, así que dos cafés iguales esperan dos avisos. Ante la duda, el aviso queda en
**Pagos por guardar**.

**Si los correos del banco se registran solos** (tienen su propio interruptor, en «Correos del banco»),
un aviso no entra directo mientras haya un pago de Apple Pay que pueda ser el mismo y espere el suyo:
mismo monto y moneda a un día o menos, o uno sin monto de esa fecha.

## Cuando no está claro si es el mismo pago

A veces el aviso del banco y el pago de Apple Pay podrían ser la misma compra, pero no es claro: el
comercio no se parece, la tarjeta es otra o el pago llegó sin monto. Ahí no se unen solos: la fila
del aviso, en **Pagos por guardar**, pregunta «¿Es el mismo pago?». En la hoja de `/m` v2 la pregunta sale
desde los dos lados (el aviso y el pago), y hasta contestarla no aparecen los sobres ni «Guardar».

| El pago de Apple Pay | Cuándo se pregunta |
|---|---|
| Tiene monto (espera en Pagos por guardar o ya es un gasto) y no recibió su aviso | Mismo monto y moneda, un día o menos de diferencia, y comercio que no se parece o tarjeta distinta |
| Le falta el monto | Misma fecha, y los dos entraron con 60 minutos o menos de diferencia |

Se pregunta solo si hay **un** candidato de cada lado. Con dos cafés del mismo precio no se pregunta.

- **«Sí, es el mismo»** une el aviso al pago y no crea ningún gasto. El pago queda con el nombre del
  banco, y con la tarjeta si le faltaba. Si le faltaba el monto, recibe el del aviso y pasa a Pagos por guardar.
- **«No, son dos»** se recuerda: por ese aviso y ese pago no se vuelve a preguntar, ni se unen solos al
  confirmar el pago. Si aparece otro pago que podría ser ese aviso, por ese sí se pregunta. Lo ve todo el
  hogar.
- «Todos» no marca las filas con pregunta: se resuelven una por una.

## Cómo llegó cada movimiento

El detalle de un movimiento dice **Cómo llegó**: «Apple Pay», «Correo de BAC», «Apple Pay y correo
de BAC», «A mano y correo de BAC» o «Recibo y correo de BAC». Si lo avisó una notificación dice
«Notificación del teléfono», sola o con los otros: «Apple Pay, notificación del teléfono y correo de BAC». Sin aviso del banco, lo anotado a
mano, con un recibo o desde un archivo no dice nada. Corregir un movimiento no cambia ese dato. En
**Pagos por guardar**, cada fila también lo muestra.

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

  **Importe y Comercio tienen que salir de la transacción de Wallet**: se toca la variable
  «Entrada del atajo», se elige el tipo **Transacción** y después el dato («Importe»,
  «Comercio»). Si la entrada se usa como **Texto**, solo llega el nombre del comercio y todos los
  pagos quedan sin monto.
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

### El atajo manda el nombre del campo

Si el atajo se armó a mano y la notificación dice «El atajo mandó el nombre del campo en vez del
pago», en el cuerpo JSON quedó **escrito** el nombre de la variable («Shortcut Input → Merchant»,
«Entrada del atajo → Comercio») y no la variable. Se arregla en el iPhone:

1. Abrí la automatización en **Atajos** y buscá **Obtener contenido de URL**.
2. En `comercio`, borrá el texto y elegí la variable **Entrada del atajo** (**Shortcut Input** en
   inglés). Tiene que quedar como una burbuja de color, no como texto.
3. Tocá la burbuja, elegí el tipo **Transacción** y después el comercio.
4. Hacé lo mismo en `monto` con el importe, y en `nombre` y `tarjeta` si los mandás.

Ese texto vale como un campo que no llegó (`wallet/relleno.ts`):

- **Sin comercio real ni monto:** no se anota nada. Ese pago hay que registrarlo a mano.
- **Comercio real y monto mal:** el pago queda en **Falta el monto**, como cualquier pago sin monto.
  La notificación es la de siempre: si todos los pagos llegan así, revisá `monto` en el atajo.
- **Monto real y comercio mal:** el pago sigue como siempre, con el `nombre` si llegó bien o sin
  comercio.

Los nombres en español están sin confirmar en un iPhone: las guías publicadas no coinciden y Apple
no los documenta. El importe puede decir «Importe», «Monto» o «Cantidad»; el comercio, «Comercio» o
«Comerciante»; y la entrada, «Entrada del atajo» o «Entrada de atajo».

## Pagos por notificación (iOS 27 o más)

Desde iOS 27, Atajos puede correr **cuando llega una notificación** de una app y recibe su texto. El
atajo «Cartera + Avisos» manda ese texto a la misma dirección, con la misma llave. Sirve con Wallet y
con la app del banco. La entrada es la misma que va a usar Android más adelante.

### Qué manda y qué contesta

| Clave | Valor | Largo máximo |
|---|---|---|
| `app` | Nombre de la app y su identificador. Pueden llegar vacíos | 120 |
| `titulo` | Título | 200 |
| `subtitulo` | Subtítulo | 200 |
| `texto` | Cuerpo | 1.000 |
| `fecha` | Fecha de la notificación, en formato **ISO 8601** con hora | 64 |

Si además llega `comercio`, `monto` o `nombre`, es el atajo de siempre y lo demás se ignora.

Contesta lo mismo que el atajo de siempre, con dos cosas más:

- `estado: "descartado"` (200): la notificación no era un pago. No se guardó nada.
- `avisar`: `"si"` solo cuando quedó un pago nuevo o se completó uno. Con `"no"`, el atajo no muestra
  nada: un pago que ya estaba, una promoción o una llave vencida no molestan. Si los pagos dejan de
  llegar, se ve en Configuración («Último pago recibido») o con «Probar conexión».

### Cómo se lee

- **Wallet** manda tres partes: el banco, «COMERCIO. CIUDAD, PROVINCIA» y el monto. No está confirmado
  en qué campo viene cada una, así que se reconocen por su forma. El comercio se guarda sin el lugar.
- **Una billetera con el monto y la tarjeta juntos** («₡2,500.00 con Visa •••• 0000», como podría avisar
  Google Wallet) también se lee. Ese formato no está visto en un teléfono, así que espera siempre en
  Pagos por guardar, aunque haya regla.
- **App del banco o SMS:** los mismos lectores que el correo. Lo que no sale de una plantilla exacta
  espera siempre en **Pagos por guardar**, aunque el comercio ya se conozca.
- **Se descarta:** claves y códigos, pedidos de aprobar una compra, rechazos, devoluciones y anulaciones,
  retiros, transferencias entre cuentas propias, pagos de tarjeta, dinero recibido, promociones, saldos,
  estados de cuenta y todo lo que no diga claramente que hubo una compra.

El texto de la notificación **nunca se guarda ni se escribe en un registro**, sea un pago o no
(`raw_text` queda vacío). De lo descartado solo se anota el motivo. Sentry tampoco recibe el cuerpo de
las peticiones.

### Un solo gasto

El mismo pago puede llegar por el toque de Apple Pay, por la notificación y por el correo. **Es la misma
compra si** llegó por **otro** camino, con 10 minutos o menos de diferencia, el mismo monto y moneda, un
comercio parecido y sin dos tarjetas distintas.

- **Dos cafés iguales son dos gastos:** dan dos avisos del **mismo** camino. Cada compra recibe un solo
  aviso de cada camino.
- **El toque llegó sin monto:** la notificación lo completa.
- **Mismo monto, pero otro comercio, otra tarjeta, un comercio que falta o más de 10 minutos (hasta una
  hora):** no se unen ni se registran solos. En **Pagos
  por guardar**, el que llegó después pregunta «¿Es el mismo pago?». También entre dos personas del hogar: el
  banco le avisa a quien tiene la cuenta la compra que hizo la otra.
- **El correo que llega después** se une como siempre. Si llegó antes, la notificación no suma nada.

La regla está en `src/lib/ingestion/telefono/un-solo-gasto.ts`. La garantía la da la base: la función
`guardar_pago_del_telefono` (migración `20261227000001_pagos_por_notificacion.sql`) atiende de a uno por
persona. Quien guarda dice qué pagos vio; si entró otro en el medio, la función no guarda nada y se
decide de nuevo. Sin la migración, el atajo de siempre sigue igual y las notificaciones no se guardan.

### Cómo armar «Cartera + Avisos»

Sin probar todavía en un iPhone. Los nombres de Atajos en español pueden variar; entre paréntesis va el
nombre en inglés.

1. En **Atajos**, creá un atajo nuevo llamado exactamente **«Cartera + Avisos»**: «Probar conexión» lo
   corre por ese nombre.
2. Agregale la automatización **Notificación** («When I receive a notification from»):
   - en **App**, elegí **Wallet** y la app de tu banco;
   - dejá los **filtros vacíos**;
   - **Confirmar antes de ejecutar** (Confirm Before Run), **apagado**;
   - **Permitir con el iPhone bloqueado** (Allow Running When Locked), **encendido**.
3. Agregá una acción **Texto** con `PEGA_TU_LLAVE`, configurada como **pregunta de importación** («Pegá
   tu llave de CARTERA+»).
4. Agregá **Formatear fecha** con la **Fecha** de la notificación: formato **ISO 8601**, con la hora
   incluida. Otro formato no se adivina: se usa la hora en que llegó.
5. Agregá **Obtener contenido de URL**: `POST https://carteraplus.aitechumbrella.com/api/ingest/wallet`,
   encabezado `Authorization` = `Bearer [Texto]` y cuerpo JSON:

   | Clave | Valor (de la variable **Notificación**) |
   |---|---|
   | `app` | App → Nombre, un espacio y App → Identificador (Bundle Identifier). El nombre suele llegar vacío |
   | `titulo` | Título (Title) |
   | `subtitulo` | Subtítulo (Subtitle) |
   | `texto` | Cuerpo (Body) |
   | `fecha` | Fecha formateada, del paso 4 |

6. Agregá **Obtener valor del diccionario** → `avisar`, y un **Si** «avisar» **es** `si`:
   - adentro, **Obtener valor del diccionario** → `mensaje` y **Mostrar notificación** con ese valor;
   - sin nada en **Si no**.
7. Compartilo por iCloud y poné el enlace en `NEXT_PUBLIC_WALLET_SHORTCUT_27_URL`. Valen las mismas
   reglas que para «Cartera + Pago»: nunca con una llave real adentro, y volver a compartirlo en cada
   cambio.

**No elijas CARTERA+ ni Atajos** en el paso 2: el atajo se dispararía con su propio aviso.

Quien lo agrega tiene que revisar en su teléfono las apps elegidas y encender la automatización: el
atajo compartido no la trae encendida.

### Si la notificación llega oculta

El atajo recibe lo que muestra la notificación. Con la **vista previa oculta** (Ajustes → Notificaciones
→ la app → Mostrar previsualizaciones → Nunca), con la app silenciada para no mostrar el texto o con la
app protegida con Face ID, llega sin el monto ni el comercio, o el atajo no corre. CARTERA+ no puede
leer el pago y no anota nada: entra con el correo del banco o a mano. «Si está desbloqueado» debería
alcanzar para pagar con el teléfono en la mano, pero **falta comprobarlo**.

### Qué ve cada persona en Configuración

Con `NEXT_PUBLIC_WALLET_SHORTCUT_27_URL` puesta:

| Teléfono | Qué ve |
|---|---|
| iPhone con iOS 27 o más | «Cartera + Avisos», y que apague «Cartera + Pago» |
| iPhone con una versión anterior | «Cartera + Pago», como siempre |
| Android | Los correos del banco |
| Computadora | El código para abrirlo en el iPhone, como siempre |

La versión de iOS se sabe en Safari (`Version/27`) y en Chrome. **En la app no**: desde iOS 26 el
navegador interno dice siempre 18, y el plugin que lo diría pide un build nuevo. Ahí se pregunta, con dos
opciones, y la respuesta queda en ese teléfono.

Si quedan los dos atajos encendidos, cada pago igual se guarda una vez. Quien ya no tiene su llave genera
una nueva: el atajo anterior deja de funcionar.

## Si no llega nada

- **Datos móviles para Wallet:** Ajustes → Datos móviles → activá **Wallet** (y **Atajos**). Sin
  eso, el atajo no sale cuando pagás fuera del Wi-Fi.
- Revisá que la automatización diga «Ejecutar inmediatamente»; si pide confirmación, el pago
  queda esperando hasta que la toques.
- **Atajos duplicados:** si en Atajos aparece «Cartera + Pago 2» (se agregó dos veces), «Probar
  conexión» corre el viejo. Dejá uno solo, llamado exactamente «Cartera + Pago».
- **Todos los pagos llegan sin monto:** en el atajo, revisá que `monto` use el Importe de la
  transacción y no la entrada como Texto (ver «Mantener el atajo compartido»).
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
  minuto del pago). Sin monto, se usa 0 y una marca fija en lugar de la moneda.
- **Conciliación:** antes de crear nada, `reconcile.buscarCandidato` compara en ±1 día contra las
  transacciones y las propuestas pendientes del hogar que entraron por **otra** puerta (correo del
  banco, recibo, a mano). Lo que vino de Wallet no se compara: dos cafés iguales el mismo día son
  dos pagos. El reintento del mismo pago lo frena `external_ref` (mismo minuto).
- **Pagos sin monto:** migración `20261226000001_wallet_sin_monto.sql` (`amount` admite null solo
  en `sin_monto` y `discarded`). El aviso del banco se guarda **antes** de reclamar el pago: si
  algo se corta, queda un pendiente de más, nunca un gasto perdido. Sin la migración, el pago sin
  monto responde `sin-monto` y lo demás sigue igual.
- **Una lectura por carga:** `leerPagosPorRevisar` trae los dos grupos y nunca lanza; si falla, la
  pantalla sale sin el aviso. El sobre sugerido sale del índice que ya trae `loadBaseView`.
- **Guardar un pago sin monto con su sobre:** `completarMontoAction` recibe las correcciones (sobre,
  comercio, fecha, nota, recordar) y las pasa a `confirmIngestProposalAction`.
- **Dudas:** la regla está en `src/lib/ingestion/dudas.ts` y la unión en
  `reconcile-service.unirAvisoConPago`, con el cliente de sesión (RLS). Primero se reclama el pago
  y al final se marca el aviso; si esa marca falla, el pago vuelve a como estaba. Al confirmar un
  pago de Apple Pay, la unión automática no junta otra tarjeta, otro pago de Apple Pay ni un
  segundo aviso.
- **«No, son dos»:** se guarda en la fila del aviso (`ingest_proposals.pagos_distintos`, migración
  `20261226000003_correo_vigilancia.sql`), con sesión y RLS, después de comprobar que el aviso y el pago
  son de la misma cuenta. Guarda la referencia del pago (`external_ref`), que es la misma cuando el
  pago se confirma y cambia de id. Se borra con el aviso, a los 30 días. Si no se puede leer, se vuelve
  a preguntar y no se une nada solo. Sin la migración, la pregunta vuelve al abrir la pantalla.
- **Pago sin su aviso:** si pasan 30 minutos y no llega ningún correo de ese banco, Transacciones avisa
  que puede no estar llegando. Ver «Cuando el correo se queda callado» en `docs/ingesta-correo.md`.
- **Rate-limit:** 20 pagos por minuto por llave y 60 intentos por minuto por IP (Upstash). Las
  notificaciones van aparte: 30 pagos por minuto por llave y 240 avisos por minuto por IP. Lo que no es
  un pago no gasta el límite de la llave.
- **Plan:** el mismo gate que la lectura de correo (`email_ingest`). `src/lib/plan.ts` dice qué planes lo traen.
