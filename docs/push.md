# Avisos push

Android sale por **FCM** (HTTP v1) e iOS directo a **APNs** (HTTP/2, ambiente de producción). Sin
dependencias: `node:crypto`, `node:http2` y `fetch`.

Hay dos clases de aviso: los del ritmo y los gastos que llegan por el correo del banco (su sección está
[más abajo](#los-gastos-que-llegan-por-el-correo-del-banco)).

Los tres crons del ritmo (ventana, cierre y recordatorio diario) mandan push a quien tiene un teléfono
registrado y correo al resto. **La app todavía no registra teléfonos** (ver «Qué falta»): mientras la
tabla esté vacía, todo sale por correo, igual que siempre.

## Por dónde sale cada aviso del ritmo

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

## Los gastos que llegan por el correo del banco

Cuando la lectura del correo guarda un gasto, la persona dueña de ese correo recibe un aviso. Detrás de
`pushEnabled()`: con la bandera apagada no hay consultas ni envíos.

| Qué pasó | Título | Cuerpo |
|---|---|---|
| Entró solo a su sobre | «Tenés un gasto nuevo» | «Quedó en su sobre» |
| Espera a la persona | «Tenés un gasto nuevo» | «¿A qué sobre va?» |
| Le puso el monto a un pago de Apple Pay | «Tu pago ya tiene su monto» | «Quedó en su sobre» o «¿A qué sobre va?» |
| Cuatro o más en una misma lectura | «Tenés 5 gastos nuevos» | «Cada uno quedó en su sobre», «A 2 les falta el sobre» o «Falta elegir el sobre de cada uno» |
| A la mañana siguiente | «Tenés un gasto nuevo de ayer», «Tenés 3 gastos nuevos de ayer y hoy» | «¿A qué sobre va?» o «Falta elegir el sobre de cada uno» |

**Nunca lleva monto, comercio ni nombre del sobre** (decisión de David, 27-dic). Se lee con el teléfono
bloqueado, pasa por Apple o Google, y la guía 4.5.4 de Apple pide no mandar información personal sensible.
Los textos son frases cerradas en `src/lib/push/texto-de-gasto.ts`: el tipo `MensajePush` no admite otras
para `gasto_detectado`, y el gasto que llega al envío (`GastoPorAvisar`) no tiene esos datos. El detalle se
ve al tocarlo.

**No avisan:** un correo que solo se unió a un pago de Apple Pay que ya tenía monto (Atajos ya lo dijo),
los ingresos, los rechazos y las compras reversadas o anuladas.

**El camino.** `guardarAvisos` cuenta cómo quedó cada gasto, `gastoPorAvisar`
(`src/lib/push/gasto-detectado.ts`, puro) decide si corresponde y `avisarGastos`
(`src/lib/push/avisar-gastos.ts`) envía. El envío corre en `after()`: el cron y «Buscar avisos ahora»
contestan sin esperarlo, y si falla, el gasto queda igual.

**Una sola vez por gasto.** El candado es la llave única `(provider, event_id)` de `processed_events`,
con `provider = 'push_gasto'`. La clave es un hash de la persona, el correo y la posición del gasto en
ese correo, así que leer dos veces el mismo correo da la misma, aunque el banco no mande número de
referencia. Se inserta con `on conflict do nothing` **antes** de enviar y se avisan solo las que
entraron: de dos corridas a la vez, gana una. Si la base no contesta, no se envía. Si el envío falla, o
el proceso muere en el medio, se pierde ese aviso; nunca se repite. No necesita migración.

No usa `notification_log`: es uno por tipo y por día, y una fila suya le quitaría a la persona el
recordatorio de ese día. Tampoco cuenta para el tope de un push por día del ritmo.

**Los números.**

- **3 horas.** Lo que el banco mandó hace más no se avisa, y el aviso vence a esa misma hora si el teléfono
  está apagado. El correo se lee cada 5 minutos: 3 horas cubren un buzón caído o un banco lento. Además,
  la compra no puede ser de un día anterior a ese plazo: quien reenvía a mano un correo de ayer lo manda
  con la hora de ahora. El correo no trae la hora de la compra en un dato que se guarde, así que una de esta
  mañana reenviada a mano esta tarde sí avisa.
- **3 sueltos.** Con cuatro o más en una lectura sale uno solo. En 5 minutos es raro juntar más de dos o tres
  compras; cuatro ya es una tanda.

**De noche sí avisa** (21:00 a 7:00 en la zona de la persona), a diferencia de los del ritmo.

- **iPhone:** sale con `interruption-level: passive` y sin `sound`: queda en la lista sin sonar ni prender la
  pantalla. Nunca `time-sensitive` ni `critical`: en modo descanso o No molestar manda el sistema.
- **Android:** suena como de día, salvo No molestar o modo descanso. Desde Android 8 el sonido es del canal y
  no de cada aviso, y el único canal de la app («Recordatorios», importancia 3) suena. Se podría crear un
  segundo canal sin sonido desde la web (`createChannel`), sin cambiar el binario; no está hecho.

### El recordatorio de la mañana

`recordarGastosDeLaNoche` (`src/lib/push/recordar-gastos.ts`). Uno solo por persona y por mañana, por los
gastos que se avisaron de noche. Lo dispara la corrida de cada hora de `/api/rhythm/diario`, después de
contestar.

**A qué hora.** A las 8:00 de la persona. Los días en que pueden salir `ventana` o `cierre` (1 al 5 y 28 al
último) y su cron de las 14:00 UTC cae justo a esa hora, que es lo que pasa en Costa Rica, sale a las 9:00.
Puede coincidir con un gasto nuevo que entre en ese mismo minuto.

**A quién.** Hacen falta las dos cosas:

1. **El gasto sigue esperando su sobre.** Los que entraron solos no se recuerdan. Si alguien del hogar ya lo
   guardó o lo quitó, tampoco.
2. **No hay señal de que haya abierto la app después de ese aviso:** ni un evento suyo en `product_events` ni
   el teléfono que se vuelve a registrar al abrir (`push_devices.last_seen_at`).

La segunda sola no alcanza: `dia_activo` se guarda una vez por día, así que a quien ya había abierto la app
ayer y la dejó en segundo plano, volver a ella a las 21:30 no le deja rastro. En ese caso el recordatorio
puede salir igual, pero lo que dice sigue siendo cierto: ese gasto espera su sobre.

**«De ayer» o «de hoy»** sale de la fecha del gasto, la misma que se ve adentro: uno de las 2:00 es de hoy.

**Los candados**, también en `processed_events`: `push_gasto_noche` anota el id del aviso guardado y cuándo se
avisó, solo si llegó a algún teléfono; `push_gasto_manana` es un hash de la persona y el día, y se reclama
antes de enviar. Si algo no se puede leer o reclamar, no sale. Lee hasta 1000 gastos por noche, el corte de
PostgREST.

**La preferencia** es `gastoNuevo`, en `user_settings.notifications`. Ausente = encendido, como los canales;
también hace falta el canal `push`. Se ve en Configuración (web), en Cuenta → Avisos (`/m` v2) y en Perfil
(`/m` anterior), con la bandera encendida.

**El toque** lleva a `/m/transacciones` (`rutaDelAviso`). Cuando un pago puntual tenga su propio enlace, se
arma ahí. No se registran `push_enviado` ni `push_abierto` para este aviso: esas métricas son una por día.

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

- **Prender la bandera.** En la app, el permiso, el registro y la fila «En este teléfono» ya están (ver la
  sección siguiente). En la web, el interruptor de push dice «Próximamente» con la bandera apagada y
  funciona con ella prendida.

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

- La invitación, después de guardar bien un **gasto** desde la hoja de registrar: «¿Te avisamos en
  el teléfono?» con «Sí, avisame» y «Ahora no». Si se dice «Ahora no» (o se cierra la hoja), puede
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
