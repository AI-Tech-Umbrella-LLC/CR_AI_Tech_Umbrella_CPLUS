# Avisos push

Android sale por **FCM** (HTTP v1) e iOS directo a **APNs** (HTTP/2, ambiente de producción). Sin
dependencias: `node:crypto`, `node:http2` y `fetch`.

Los tres crons del ritmo (ventana, cierre y recordatorio diario) mandan push a quien tiene un teléfono
registrado y correo al resto. **La app todavía no registra teléfonos** (ver «Qué falta»): mientras la
tabla esté vacía, todo sale por correo, igual que siempre.

## Por dónde sale cada aviso

Las reglas son puras y viven en `src/lib/rhythm/engine.ts` (`vigenciaDePush`, `elegirCanal`,
`trasElPush`). Las aplica `enviarAviso`, en `src/lib/rhythm/cron-service.ts`, después del freno por
inactividad.

Sale por **push** si se cumple todo esto; si algo falla, por **correo** (si lo tiene encendido):

- hay llaves de FCM o de APNs;
- la persona tiene al menos un teléfono en `push_devices`;
- no apagó el push en sus preferencias;
- hoy no se le mandó otro push;
- en su zona son entre las 7:00 y las 20:59.

**Silencio de 21:00 a 7:00.** Cada push vence a las 21:00 de la persona: un teléfono apagado no lo
recibe de madrugada. El plazo se calcula por hora, así que uno que sale a las 19:40 puede entregarse
hasta las 21:40.

**Un push por día.** Es por persona, no por aviso: el segundo aviso del día va por correo. Si se repite
el mismo cron, el aviso que ya se atendió por push no vuelve a salir por ningún canal.

**Caída a correo.** Si ningún teléfono lo recibió, el aviso sale por correo en la misma corrida. Quedan
dos filas en `notification_log`, una por canal: la de `push` dice que se intentó, no que llegó.

**La voz.** El push habla de «vos», igual que el correo y con los mismos textos de
`src/lib/rhythm/nudge-copy.ts`. Al tocarlo abre la ruta de `RUTA_MOVIL`.

> Deuda aparte: el aviso in-app del móvil (`mobile-rhythm-nudge.tsx`) todavía habla de «tú».

Cada corrida de `/api/rhythm/<job>` devuelve `porPush`: cuántos de los `sent` salieron por push.

## Qué hay

| Pieza | Qué hace |
|---|---|
| `push_devices` (tabla) | Un teléfono por fila. `token` es único: si entra otra cuenta en ese teléfono, la fila cambia de dueño. RLS sin políticas: solo service-role |
| `src/lib/push/mensaje.ts` | El mensaje único para los dos proveedores y la firma de los JWT |
| `src/lib/push/config.ts` | Lee y decodifica las llaves; `null` si falta algo o no sirve |
| `src/lib/push/fcm.ts`, `apns.ts` | Un emisor por proveedor. Nunca lanzan: devuelven una clasificación |
| `src/lib/push/devices.ts` | Registrar, olvidar, listar y borrar; y quiénes tienen teléfono, en una consulta por corrida (hasta 1000 filas, el corte de PostgREST). Tope de 10 por persona: al pasarlo se borra el de `last_seen_at` más viejo |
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

- **El interruptor de push de la web** (Configuración), que sigue en «Próximamente». En la app, el
  permiso, el registro y la fila «En este teléfono» ya están, detrás de su bandera (ver la sección
  siguiente).

## La app: permiso, registro y la bandera

Todo va detrás de `NEXT_PUBLIC_PUSH` (`pushEnabled()` en `src/lib/flags.ts`), **apagada**. Apagada, en
el navegador o en un binario sin el plugin, no cambia nada: ni un botón, ni una consulta, ni una
llamada nativa. Se prende recién con el binario de tienda que trae `@capacitor/push-notifications`
instalado y con las declaraciones de privacidad de las tiendas al día (el token del teléfono es un
identificador del dispositivo). En Android, además, el binario sin `google-services.json` (el APK del
CI) se cae al registrar: otra razón para no prenderla antes.

El cliente es `src/lib/capacitor/push.ts`; usa el plugin por `window.Capacitor.Plugins`, como las
compras, sin importar su npm.

**Cuándo se pide el permiso.** Nunca al abrir la app. Dos caminos, y en los dos el diálogo del
sistema sale recién después de que la persona dijo que sí en la app:

- La invitación, después de guardar bien un **gasto** desde la hoja de registrar: «¿Te avisamos si un
  día se te pasa?» con «Sí, avisame» y «Ahora no». Si se dice «Ahora no» (o se cierra la hoja), puede
  volver a los 30 días, una sola vez más. No sale encima de otra hoja ni junto al aviso del ritmo:
  esa vez no se ofrece y no gasta el intento. La regla está en `src/app/(mobile)/m/lib/invitacion-push.ts`.
- La fila «En este teléfono» de Cuenta → Avisos. Prenderla también prende la preferencia push de la
  cuenta si estaba apagada. Apagarla olvida solo este teléfono.

Si el permiso está negado, la app pide activarlo en los ajustes del teléfono y no insiste.

**Qué guarda el teléfono.** En `localStorage` (`ca.push-telefono`), `{ userId, token }`, y solo cuando
la persona dijo que sí y el servidor guardó el token. Ese estado, y no el permiso, decide si se vuelve
a registrar: en Android 12 o anterior el plugin da el permiso por dado sin haberlo pedido. Al abrir la
app, con el estado de esta cuenta y el permiso todavía dado, se vuelve a registrar (los tokens
cambian); si la persona retiró el permiso en los ajustes del teléfono, se desactiva, para que el
servidor deje de mandar avisos que nadie ve y caiga al correo. El token no se loguea nunca.

**Al salir o al cambiar de cuenta.** «Cerrar sesión» y la salida del candado olvidan el teléfono en el
servidor y lo dan de baja **antes** de cerrar la sesión, mientras todavía la hay; las dos cosas van en
paralelo, si el servidor falla igual se da de baja, y nunca demora la salida más de 3 s. Un registro
que estaba en vuelo ya no guarda el estado, y si el servidor alcanzó a guardar el token, lo olvida. Si la app abre con el estado de otra cuenta,
se da de baja y lo borra: nadie recibe los avisos de quien usó el teléfono antes.

**Adónde lleva el toque.** A `data.ruta` del aviso, solo si pasa `safeInternalPath` y es `/m` o empieza
con `/m/`. Cualquier otra cosa no navega. El plugin guarda el toque hasta que hay quien lo escuche,
así que también abre la pantalla cuando el aviso despertó a la app cerrada.

**Qué se mide.** Al tocarlo la app registra `push_abierto` con el tipo del aviso (`data.tipo`), sin
esperar la respuesta: se navega igual si el registro falla. Cómo leerlo contra los enviados, en
`docs/metricas-de-producto.md`.
