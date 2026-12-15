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

## Armar el atajo (una sola vez)

1. En CARTERA+ → **Configuración → Pagos con Apple Wallet**, encendé «Importar mis pagos de Apple
   Wallet» y copiá la llave (`cpw_…`). Solo se muestra una vez; si la perdés, «Revocar y generar
   nueva».
2. En el iPhone, abrí **Atajos → Automatización → Nueva automatización → Wallet**.
3. Elegí **cualquier tarjeta** (o las que quieras) y marcá **Ejecutar inmediatamente** (sin
   preguntar). Siguiente → **Nuevo atajo en blanco**.
4. Agregá la acción **Obtener contenido de URL**:
   - URL: `https://carteraplus.aitechumbrella.com/api/ingest/wallet`
   - Método: **POST**
   - Encabezados: `Authorization` = `Bearer cpw_…` (tu llave)
   - Cuerpo de la solicitud: **JSON**, con estos campos tomados de la *Entrada del atajo*
     (Transacción):

     | Clave | Valor |
     |---|---|
     | `comercio` | Comercio |
     | `monto` | Importe |
     | `tarjeta` | Tarjeta o pase |
     | `nombre` | Nombre |
     | `fecha` | Fecha actual |

5. Agregá **Obtener valor del diccionario** → clave `mensaje`, y después **Mostrar notificación**
   con ese valor.
6. Listo. Probalo con un pago chico.

### Compartir el atajo por iCloud

Si armás el atajo una vez y lo compartís por iCloud (el botón «Agregar atajo» de Configuración
abre ese enlace, definido en `NEXT_PUBLIC_WALLET_SHORTCUT_URL`), **nunca** dejes tu llave adentro:
configurá el encabezado `Authorization` como **pregunta de importación** («Al importar, preguntar»)
con el texto «Pegá tu llave de CARTERA+ (Bearer cpw_…)». Así cada persona pega la suya al
instalarlo.

## Si no llega nada

- **Datos móviles para Wallet:** Ajustes → Datos móviles → activá **Wallet** (y **Atajos**). Sin
  eso, el atajo no sale cuando pagás fuera del Wi-Fi.
- Revisá que la automatización diga «Ejecutar inmediatamente»; si pide confirmación, el pago
  queda esperando hasta que la toques.
- Si la notificación dice que la llave no es válida, generá una nueva en Configuración y pegala en
  el atajo.

## Detalles técnicos

- **Llave:** `cpw_` + 32 bytes aleatorios. Solo se guarda su sha256 en
  `wallet_ingest_tokens`; nunca se loguea. Apagar la importación o regenerar revoca las vivas.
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
