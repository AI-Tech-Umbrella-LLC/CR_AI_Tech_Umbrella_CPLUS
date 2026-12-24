# Avisos push — la base

Android sale por **FCM** (HTTP v1) e iOS directo a **APNs** (HTTP/2, ambiente de producción). Sin
dependencias: `node:crypto`, `node:http2` y `fetch`.

**Hoy no se envía ningún push.** Está la base; nadie la llama todavía (ver «Qué falta»).

## Qué hay

| Pieza | Qué hace |
|---|---|
| `push_devices` (tabla) | Un teléfono por fila. `token` es único: si entra otra cuenta en ese teléfono, la fila cambia de dueño. RLS sin políticas: solo service-role |
| `src/lib/push/mensaje.ts` | El mensaje único para los dos proveedores y la firma de los JWT |
| `src/lib/push/config.ts` | Lee y decodifica las llaves; `null` si falta algo o no sirve |
| `src/lib/push/fcm.ts`, `apns.ts` | Un emisor por proveedor. Nunca lanzan: devuelven una clasificación |
| `src/lib/push/devices.ts` | Registrar, olvidar, listar y borrar. Tope de 10 por persona: al pasarlo se borra el de `last_seen_at` más viejo |
| `src/lib/push/actions.ts` | `registrarDispositivoAction` y `olvidarDispositivoAction`, para la app |
| `src/lib/push/index.ts` | `enviarPushAPersona(userId, mensaje)`: envía a todos sus teléfonos y borra los muertos |
| `src/lib/push/diagnostico.ts` | Prueba las llaves sin enviarle nada a nadie |

## Variables

Viven **solo en Production de Vercel**, marcadas como sensibles. En local, en CI y en los previews no
existen: ahí no se envía nada y nada falla.

| Variable | Qué es |
|---|---|
| `FCM_SERVICE_ACCOUNT_BASE64` | El JSON de la cuenta de servicio de Firebase, en base64 |
| `APNS_KEY_P8_BASE64` | El archivo `.p8` de la llave de APNs, en base64 |
| `APNS_KEY_ID` | El Key ID de esa llave |
| `APNS_TEAM_ID` | El Team ID de Apple. Si falta se usa `APPLE_TEAM_ID` |

El tema de APNs no es una variable: es el bundle id, constante en `config.ts`.

## Qué se hace con cada respuesta

| Clasificación | FCM | APNs | Efecto |
|---|---|---|---|
| `entregado` | 200 | 200 | — |
| `token_muerto` | 404 `UNREGISTERED` | 410 · 400 `BadDeviceToken` · 400 `DeviceTokenNotForTopic` | Se borra el dispositivo |
| `reintentable` | 429 · 5xx · sin respuesta | 429 · 5xx · sin respuesta | Se conserva. Hoy nadie reintenta |
| `config` | todo lo demás | los otros 400 · todos los 403 · el resto | Se conserva. Hay que mirar el log |

- `INVALID_ARGUMENT` de FCM es `config` y **no** borra el token: FCM responde lo mismo por un token
  malformado que por un mensaje mal armado.
- `BadDeviceToken` de APNs también sale con un token de sandbox. Un build instalado **desde Xcode**
  recibe uno de esos: se registra y desaparece en el primer envío. Para probar en un iPhone, TestFlight.

En el log quedan la clasificación, el status y el motivo (`push_no_entregado`). Nunca el token del
dispositivo ni nada de las llaves.

## Correr el diagnóstico

Después de cargar o rotar una llave (y de volver a desplegar): GitHub → Actions → **push-diagnostico**
→ «Run workflow», con `base_url` vacío para producción. Falla si alguno de los dos no dio `ok`.

Llama a `GET /api/push/diagnostico` (protegido con `CRON_SECRET`), que le manda a cada proveedor un
dispositivo inventado. `prueba: "ok"` significa que lo rechazó por el dispositivo y no por la
credencial. **No prueba que un aviso real llegue**: FCM responde el mismo `INVALID_ARGUMENT` si lo mal
armado fuera el mensaje. Eso se comprueba con un envío a un teléfono de verdad.

| `prueba` | Qué mirar |
|---|---|
| `sin_config` | Faltan variables, o es un preview |
| `llave_ilegible` | El base64 está cortado, el JSON está incompleto o la llave no es la que corresponde |
| `<status> oauth_<código>` | Google no aceptó la cuenta de servicio |
| `403 <código>` | APNs: Key ID, Team ID o llave. FCM: permisos de la cuenta o API apagada |
| `sin_respuesta <código>` | Red o tiempo agotado (5 s por llamada) |

## Qué falta

- **Aplicar la migración** `20261224000001_push_devices.sql` en producción.
- **Elegir canal**: los crons del ritmo todavía no usan esto; siguen mandando solo correo.
- **La app**: el plugin nativo, el canal de Android con id `ritmo` y abrir la `ruta` al tocar el aviso.
- **El permiso**: pedirlo, registrar el teléfono y olvidarlo al cerrar sesión.
