# 23 · Capa nativa: una sola base de pantallas y lo propio de cada teléfono

**Estado:** aprobado por Memo el 28-dic-2026. Etapa: M6 (sale del paso 16) y abre un paso nuevo al cerrar M6.
**Alcance:** iPhone (iOS), Android y la web. No cambia el diseño de M4 a M6 ni la navegación del doc 22.

## 1. Decisión

1. **Las pantallas son una sola base** para la web, el iPhone y Android: el rediseño de M4 a M6 sigue valiendo entero. No se reescriben en Swift ni en Kotlin.
2. **Cada teléfono suma una capa nativa** con lo que solo él puede hacer: en el iPhone, App Intents, widgets, vibración, letra del sistema y, el día que Apple lo abra, FinanceKit; en Android, la lectura de avisos de pago y sus widgets.
3. **Apple Pay entra por el Plan B** (sección 3): un botón «Conectar mi Wallet» que guía en unos cinco toques y confirma solo que quedó conectado. **El correo es el respaldo universal** (Plan C): primero con el reenvío de hoy y después con «Conectar mi correo» en un toque.
4. Reescribir la app entera en SwiftUI queda descartado antes de lanzar. Si algún día se decide, es una reconstrucción y necesita una decisión aparte de Memo.

Por qué así: una sola base de pantallas evita hacer dos veces el trabajo con Android; la capa nativa da lo que se nota en cada ecosistema y deja la puerta abierta a lo que Apple o Google abran después.

## 2. Cómo está hoy

| Pieza                                     | iPhone                                                                  | Android                                         | Web                             |
| ----------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------- |
| Pantallas                                 | Las de `/m` dentro del contenedor (Capacitor)                           | Igual                                           | `/m` y el armazón de escritorio |
| Vibración                                 | Sí (plugin)                                                             | Sí (plugin)                                     | No aplica                       |
| Avisos                                    | Plugin oficial, apagado (`NEXT_PUBLIC_PUSH`)                            | Igual                                           | No aplica                       |
| Face ID / huella                          | Sí                                                                      | Sí                                              | No aplica                       |
| Compras                                   | RevenueCat                                                              | RevenueCat                                      | Stripe                          |
| «Reducir transparencia» y barra de estado | Sí (puente propio)                                                      | No aplica                                       | No aplica                       |
| Pagos del teléfono                        | Atajo armado a mano que llama a `POST /api/ingest/wallet` con una llave | Lectura de avisos de pago, apagada (#1207, W-7) | No aplica                       |
| Correo del banco                          | Reenvío a la dirección propia de cada cuenta                            | Igual                                           | Igual                           |
| Widgets                                   | No hay (H-05)                                                           | Cuatro                                          | No aplica                       |

El atajo de hoy es frágil: la persona copia una dirección y una llave y asigna los campos a mano. En la prueba del 27-dic el atajo corrió una sola vez en el día y mandó el nombre del campo en lugar de los datos; el servidor ya descarta ese texto (`233d0427`), así que no quedó ningún pago falso, pero tampoco el real.

## 3. Apple Pay en Costa Rica: las cuatro opciones

### Plan A · Conexión directa con el Wallet (no disponible)

FinanceKit es la única API de Apple que lee el Wallet sin atajos. Cubre Apple Card, Apple Cash y Savings en EE. UU. y algunos bancos conectados del Reino Unido (iOS 18.4), y exige un permiso que Apple da caso por caso. Una tarjeta de un banco de Costa Rica guardada en el Wallet no aparece en FinanceKit, publique donde publique la app: el límite es la tarjeta, no el país de la tienda. **Se deja preparado el lugar** para sumarla el día que Apple la amplíe.

### Plan B · «Conectar mi Wallet» (elegido)

Apple no deja que una app cree una automatización de Atajos: la persona la tiene que confirmar. Lo que sí se puede es quitarle todo lo que hoy hace a mano:

1. **La acción nativa «Registrar pago en CARTERA+»** (App Intent en el contenedor de iOS). Aparece sola en Atajos, sin instalar nada. Recibe comercio, monto y tarjeta, y manda el pago con la llave que la app guardó en el llavero del iPhone. La persona no ve ni copia ninguna dirección ni llave.
2. **El botón «Conectar mi Wallet»** en Cuenta › Correo y Wallet:
   1. crea la llave del atajo con la sesión de la persona y la guarda en el llavero;
   2. abre Atajos con una guía en pantalla, paso a paso: Automatización › Wallet › las tarjetas › «Ejecutar inmediatamente» › «Registrar pago en CARTERA+» y asignar Comercio, Monto y Tarjeta. Son unos cinco toques;
   3. al volver, queda en «Esperando tu primer pago» y lo confirma solo: «Wallet conectado ✓, recibimos tu pago de …»;
   4. si pasa un día sin pagos o el último llegó sin datos, avisa y ofrece revisar la automatización.
3. **El estado se ve en Cuenta:** conectado o no, la fecha del último pago recibido, y «Desconectar», que revoca la llave.

Los pagos siguen entrando «por revisar» y pasan por la guarda de repetidos (`sinRepetir`, #1205), como hoy.

### Plan C · El correo, respaldo universal (elegido)

Registra todas las compras con tarjeta, no solo las de Apple Pay, y funciona igual en el iPhone, Android y la web.

- **Hoy:** el reenvío de las alertas del banco a la dirección propia de la cuenta (ya en producción).
- **Después:** «Conectar mi correo», con la cuenta de Google o de Microsoft, en un toque. Leer el correo directamente exige pasar la verificación de seguridad de Google para permisos restringidos, que lleva tiempo y costo; se planea aparte.

### Plan D · Conectar el banco (para evaluar)

Hay al menos un agregador con cobertura en Costa Rica (Wealthreader, según Open Banking Tracker). El país no tiene una regulación de open banking, así que sería un contrato pagado. Es una decisión de producto de David y Memo, no técnica.

## 4. La capa nativa del iPhone

| Pieza                                   | Qué hace                                        | Depende de                                              |
| --------------------------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| App Intent «Registrar pago en CARTERA+» | La acción del Plan B                            | Agregar archivos Swift al proyecto de Xcode (sección 7) |
| «Conectar mi Wallet»                    | Botón, guía, llave en el llavero y verificación | El App Intent y el PR 5 del paso 16 (Cuenta)            |
| Widgets (H-05)                          | Libre para gastar, próximo pago, dólar          | Un target nuevo, un App Group y su firma (sección 7)    |
| Letra del sistema                       | Que la app siga el tamaño de texto del iPhone   | Solo CSS: tipografía en unidades que escalen            |
| FinanceKit                              | Plan A, cuando Apple lo amplíe                  | Permiso de Apple                                        |

## 5. Android

- **Pagos:** lectura de avisos de pago (#1207), apagada hasta su binario. Es el equivalente del Plan B: la persona da el permiso una vez desde el sistema.
- **Widgets:** ya hay cuatro.
- **Correo:** el Plan C igual que en el iPhone.
- Google Wallet no ofrece una API de transacciones para terceros.

## 6. El contrato del registro

Para que la pantalla, la acción del iPhone, el lector de Android y el correo registren igual, el pago tiene **un solo formato**, que ya vive en `src/lib/ingestion/wallet/ingest.ts` (`PagoWallet`): monto, moneda, fecha, comercio, tarjeta (nombre y últimos cuatro), referencia externa (la llave para no repetir), canal y confianza. La lógica es pura y la entrada HTTP es `POST /api/ingest/wallet`.

Regla desde ya: **ningún canal nuevo registra plata por su cuenta**. Todos entran por ese contrato, quedan «por revisar» cuando corresponde y pasan por la guarda de repetidos.

## 7. Límites conocidos y decisiones pendientes

**De Apple (foros de desarrolladores, 2025-2026):**

- La acción recibe los campos de la transacción uno por uno (comercio, monto, tarjeta), no el objeto entero.
- Si la acción viene en un atajo ya armado en archivo, «Permitir siempre» no se guarda y pregunta en cada pago. Funciona cuando la persona agrega la acción y asigna los campos ella misma: por eso la guía la acompaña en vez de darle un archivo.
- La automatización a veces se vence esperando la transacción, y se dispara también con pagos rechazados. Por eso los pagos entran «por revisar».

**Decisiones:**

| Decisión                                                                                                     | Quién        | Por qué importa                                                               |
| ------------------------------------------------------------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------- |
| Levantar la regla «`project.pbxproj` no se toca» para la capa nativa, o usar carpetas sincronizadas de Xcode | David y Memo | El App Intent y los widgets necesitan archivos nuevos en el proyecto de Xcode |
| Verificación de Google para «Conectar mi correo»                                                             | David y Memo | Costo y plazo del Plan C completo                                             |
| Agregador bancario (Plan D)                                                                                  | David y Memo | Contrato y costo                                                              |

## 8. Orden de trabajo

1. **Paso 16 (ahora):** PR 5, Cuenta en 8 secciones, con «Correo y Wallet» ya con el lugar de «Conectar mi Wallet» y su estado; PR 6, funciones por plan.
2. **Cerrar M5:** pruebas en teléfono (doc 21 §5.2) con el build 1.0.1 (4).
3. **Paso nuevo al cerrar M6, capa nativa de iOS:** App Intent, «Conectar mi Wallet» con verificación, widgets y letra del sistema. Lleva su propio build de TestFlight.
4. **Android:** encender #1207 con su binario, siguiendo el tablero.
5. **Los trenes de lanzamiento no esperan nada de esto.**

## Fuentes

- FinanceKit: https://cupertino.tech/tech/financekit/
- App Intents y la automatización de Wallet: https://developer.apple.com/forums/thread/773797, https://developer.apple.com/forums/thread/850369, https://developer.apple.com/forums/thread/765516
- Cómo lo resuelven otras apps de finanzas: https://support.budgetbakers.com/hc/en-us/articles/26593713953554, https://walletpalapp.github.io/apple-pay-expense-tracker-shortcuts.html
- Open banking en Costa Rica: https://www.openbankingtracker.com/api-aggregators?country=CR, https://openbankingtracker.com/country/cr
