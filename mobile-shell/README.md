# CARTERA+ · mobile-shell (Capacitor)

Shell de [Capacitor](https://capacitorjs.com/) que empaqueta CARTERA+ como app nativa
**Android** e **iOS**. La app **carga la web real desde el servidor**; el shell solo aporta el
contenedor nativo, los plugins y los assets de marca. Está **aislado** del build de Next.js del
repo: tiene su propio `package.json` y no depende de `src/`.

- **appId:** `com.compoundascend.cartera` · **appName:** `CARTERA+` · **webDir:** `www/`

## De dónde carga la app

Se decide al correr `cap sync`/`cap copy`, que evalúan `capacitor.config.ts`:

| Variables | Carga |
|---|---|
| *(ninguna)* | `https://carteraplus.aitechumbrella.com/m` — **producción, el default** |
| `CAP_SERVER_URL=<url>` | esa URL (dev con live-reload contra tu Next.js en la LAN) |
| `CAP_BUNDLED=1` | el contenido de `www/`, solo si se pide explícitamente |

**El default es producción a propósito.** Antes el default era el modo bundled y `www/`
contenía el prototipo estático de diseño: quien olvidara exportar `CAP_SERVER_URL` compilaba
un binario que abría una cuenta ficticia con datos verosímiles, sin ningún aviso. Ahora
olvidar la variable produce el comportamiento correcto.

`www/` es hoy la pantalla **«Sin conexión»**, y su trabajo principal no es el modo bundled
sino ser el **`errorPath`** del modo servidor: lo que el WebView muestra cuando no logra
cargar la URL — sin red, DNS caído o servidor abajo. Sin `errorPath`, iOS deja la pantalla
en blanco y Android dibuja la página de error de Chrome; las dos cosas son rechazo de App
Store (guía 2.1). Está escrita **para quien usa la app**, no para quien la compila: reintenta
sola cuando vuelve la red, tiene un botón de reintento y no menciona ni `npm run sync` ni
variables de entorno. La pista para el dev vive en un comentario HTML del archivo.

Como es lo único que viaja dentro del binario, no tiene datos ni finanzas: nada que se pueda
confundir con la app real. El prototipo de diseño se conserva en **`design-prototipo/`** como
referencia; ya no viaja dentro del binario.

## Propagar cambios a los proyectos nativos

```bash
npm run sync          # cap sync  (copia web + actualiza plugins, ambas plataformas)
npm run copy          # solo copiar la web, sin tocar dependencias nativas
npm run pods          # reinstalar Pods de iOS (fuerza locale UTF-8; ver nota en package.json)
```

Cada PR que toque `mobile-shell/` compila el APK de debug en CI (`.github/workflows/android-shell.yml`), falla si `cap sync` deja deriva, y deja el APK como artefacto descargable (14 días).

## Modo HÍBRIDO / remote URL (probar contra el Next.js real)

**DEV — live-reload contra tu Next.js local (Android, gratis):**

```bash
# 1) En el repo Next.js (otra terminal), levantá el server visible en la LAN:
npm run dev -- -H 0.0.0.0

# 2) Hallá la IP LAN de tu Mac:
ipconfig getifaddr en0        # ej. 192.168.1.23

# 3) Acá en mobile-shell/, sincronizá apuntando a esa URL y abrí Android Studio:
CAP_SERVER_URL="http://<TU-IP>:3000/m" npm run sync
npm run open:android
```

Con el teléfono y la Mac en el **mismo WiFi**, al pulsar ▶ en Android Studio la app carga `/m`
con tus datos reales y **se recarga sola** cuando guardás cambios en la web.

**PROD — contra tu deploy (Vercel):**

```bash
CAP_SERVER_URL="https://<tu-dominio-vercel>/m" npm run sync
npm run open:android   # o open:ios
```

> Volver a **bundled**: corré `npm run sync` **sin** `CAP_SERVER_URL`.

## Android

Requiere **Android Studio** (trae el SDK) y un **JDK 17–21** para Gradle — el JDK que trae
Android Studio no sirve, ver [Release para Google Play](#release-para-google-play). El proyecto
se abre desde Android Studio:

```bash
npm run sync
npm run open:android   # cap open android  → abre el proyecto en Android Studio
```

### targetSdk 36 y reglas de backup

El target es **API 36 (Android 16)**, el mínimo que Play exige para publicar. Lo que trae 36 y
ya está resuelto: el **edge-to-edge es forzado** (la app siempre dibuja bajo las barras de
sistema, sin opt-out). No hay nada que hacer del lado nativo porque los safe-areas los maneja
el CSS con `env(safe-area-inset-*)` + `viewport-fit=cover` — un solo criterio para las dos
plataformas, como explica `capacitor.config.ts`.

Ese CSS solo funciona con **Android System WebView >= 136** (mayo 2025): en uno más viejo
`env(safe-area-inset-*)` devuelve 0 y el header queda bajo la barra de estado. La
orientación queda fija en **portrait** en teléfonos; en tablets (>= 600 dp) Android 16 ignora
esa restricción para apps con target 36 y la app rota — aceptado para v1.

El `AndroidManifest.xml` declara **`allowBackup="false"`** más `data_extraction_rules.xml`
(API 31+) y `backup_rules.xml` (API < 31), que excluyen `shared_prefs`, bases de datos,
archivos y `app_webview/`. El motivo es concreto: ahí viven las **cookies de sesión de
Supabase** y el **snapshot financiero de los widgets** (`cartera_widget`). Restaurar ese backup
en otro teléfono equivale a clonar la sesión. Con `allowBackup="false"` los dos XML son
redundantes, pero documentan la intención y protegen si alguien reactiva el backup — si lo
hace, que sea una decisión, no un descuido. **Mantener los dos archivos en sincronía.**

También hay un permiso de `CAMERA`: el escáner de recibos de `/m/asistente` usa un
`<input type="file" capture="environment">` y sin el permiso Capacitor no ofrece la cámara en
`onShowFileChooser` — cae al selector de archivos, en silencio.

## Release para Google Play

### 1. JDK 17–21

Gradle 8.14.3 corre sobre JDK 17 a 21. El JBR que trae **Android Studio Quail es Java 25** y
Gradle 8.14.3 no arranca sobre él (`Unsupported class file major version 69`). Instalá Temurin 21
y apuntá `JAVA_HOME` ahí:

```powershell
winget install EclipseAdoptium.Temurin.21.JDK
# JAVA_HOME = C:\Program Files\Eclipse Adoptium\jdk-21.x.x-hotspot  (variable de entorno de usuario)
```

En Android Studio: **Settings → Build, Execution, Deployment → Build Tools → Gradle → Gradle
JDK** = ese mismo Temurin 21. Así la línea de comandos y el IDE compilan con el mismo JDK.

### 2. Upload key (una sola vez, fuera del repo)

```bash
mkdir -p ~/.android-keys && cd ~/.android-keys
keytool -genkeypair -v -keystore cartera-upload.jks -alias cartera-upload -keyalg RSA -keysize 2048 -validity 10000
```

Guardá el `.jks` y **las dos contraseñas** (keystore y key) en el gestor de contraseñas de la
empresa. Si se pierde, Play permite pedir un reset de la upload key, pero es un trámite con
soporte y días de espera.

> El `.gitignore` de `android/` ignora `*.jks`, `*.keystore`, `keystore.properties`, `*.p12` y
> `*.pem`. Aun así, el `.jks` vive fuera del repo: que el ignore sea la segunda defensa, no la primera.

### 3. `keystore.properties`

Copiá `android/keystore.properties.example` a `android/keystore.properties` y completá
`storeFile` (ruta absoluta; en Windows con barras normales, `C:/Users/<vos>/.android-keys/cartera-upload.jks`),
`storePassword`, `keyAlias` (`cartera-upload`) y `keyPassword`.

En CI no hay archivo: `app/build.gradle` lee las mismas cuatro claves de `ANDROID_KEYSTORE_PATH`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`. Sin ninguna de las
dos fuentes el release se compila **sin firma** y Gradle lo avisa con
`WARNING: release sin firma: …` — no falla, para que CI pueda compilar sin secretos.

### 4. Google Sign-In nativo — OBLIGATORIO antes del primer AAB

Google solo le entrega el `idToken` a un APK cuyo par **(paquete, SHA-1)** esté registrado como
cliente OAuth de tipo **Android** en el proyecto de Google Cloud **«CARTERA Plus»** (el mismo del
`webClientId` `127034942043-…`). Hacen falta **tres** clientes Android con paquete
`com.compoundascend.cartera`, uno por huella:

1. **Debug de cada desarrollador:**
   ```bash
   keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android | grep SHA1
   ```
2. **La upload key:**
   ```bash
   keytool -list -v -keystore ~/.android-keys/cartera-upload.jks -alias cartera-upload | grep SHA1
   ```
3. **La app signing key de Play:** se lee en Play Console → **Configuración → Integridad de la
   app → Firma de apps**, después de la primera subida. Sin esta, el login con Google falla en
   la build instalada desde la tienda con `[16] Account reauth failed`.

El campo **«Nombre del paquete»** es el `applicationId` (`com.compoundascend.cartera`), **no**
el dominio del sitio. Los cambios tardan de 5 minutos a una hora en aplicarse.

### 5. Build

```bash
cd mobile-shell && npx cap sync android && cd android && ./gradlew clean bundleRelease
# → app/build/outputs/bundle/release/app-release.aab
```

### 6. Verificar el alineamiento de 16 KB

[bundletool](https://github.com/google/bundletool/releases) es un `.jar`
(`java -jar bundletool.jar …`):

```bash
java -jar bundletool.jar dump config --bundle=app/build/outputs/bundle/release/app-release.aab | grep -i alignment
# debe decir PAGE_ALIGNMENT_16K
```

### 7. Probar el AAB como lo instala Play

```bash
java -jar bundletool.jar build-apks --bundle=app/build/outputs/bundle/release/app-release.aab \
  --output=app.apks --mode=universal \
  --ks=$HOME/.android-keys/cartera-upload.jks --ks-key-alias=cartera-upload
java -jar bundletool.jar install-apks --apks=app.apks   # con el emulador corriendo
```

Firmado con la upload key, el login con Google funciona si el cliente (2) ya está registrado.

### 8. Play App Signing

En la primera subida elegí **«Let Google manage and protect your app signing key»**. La key que
firma lo que llega a los teléfonos la genera y guarda Google; la nuestra (el `.jks`) es solo la
**upload key**. Por eso existe el cliente OAuth (3).

### 9. `versionCode` en cada subida

Play rechaza un `versionCode` igual o menor al último subido. En CI se pasa por
`ANDROID_VERSION_CODE`; a mano, editá el fallback en `app/build.gradle` antes de cada
`bundleRelease`. El `versionName` (`1.0.1` desde el build 2) es solo lo que ve el usuario.

### 10. AAB del build 2 (David, en su máquina)

El build 2 lleva Capacitor 8.7.1 y RevenueCat 14.2.0. Con `main` al día y los pasos 2 y 3 ya
hechos (upload key y `keystore.properties`):

```bash
git pull && npm ci && cd mobile-shell && npm ci
npx cap sync android
cd android
ANDROID_VERSION_CODE=<el último versionCode subido a Play + 1> ./gradlew clean bundleRelease
```

Después, los pasos 6 y 7 (alineamiento de 16 KB y prueba con `bundletool`) y la prueba en
sandbox de la prueba de 14 días y de una compra. Subirlo a Play y elegir la pista es una
decisión del dueño del proyecto.

### 11. El AAB no lleva los pagos por notificación, salvo que se pida

Leer notificaciones es un permiso que Google revisa en cada binario, prenda o no la bandera de la web.
Por eso el comando del paso 10 arma un release **sin nada** de eso: ni el servicio, ni el envío, ni las
consultas de apps, ni el plugin. La web mira si el plugin está, así que en ese binario no se ve nada.

Van en **un binario propio**, cuando lo declarado en
[Pagos por notificación](#pagos-por-notificación-android) esté listo:

```bash
ANDROID_VERSION_CODE=<el último versionCode subido a Play + 1> ./gradlew clean bundleRelease -Pavisos=true
```

Antes de subir **cualquier** AAB, mirá cuál de los dos es. Gradle lo dice al empezar («Pagos por
notificación en el release: no»), y el AAB también:

```bash
java -jar bundletool.jar dump manifest --bundle=app/build/outputs/bundle/release/app-release.aab | grep -c BIND_NOTIFICATION_LISTENER_SERVICE
# 0 = el de siempre; 1 o más = trae los pagos por notificación
```

El job «Android shell» corre las pruebas de JVM y revisa los dos release en cada PR que toca el shell
(`scripts/revisar-avisos.mjs`): falla si
el release de siempre trae algo, o si con la propiedad falta algo.

## iOS

Build 2: `MARKETING_VERSION` 1.0.1 y `CURRENT_PROJECT_VERSION` 2 en el `project.pbxproj`. La 1.0
ya está aprobada y Apple no recibe más builds de una versión aprobada, ni siquiera para
TestFlight: después de cada aprobación hay que subir `MARKETING_VERSION`. Dentro de una misma
versión, App Store Connect rechaza un número de build repetido, así que cada subida a TestFlight
sube `CURRENT_PROJECT_VERSION`.

Requiere **Xcode completo** (no solo Command Line Tools) y **CocoaPods** (ya instalado: 1.16.2).
El proyecto Xcode ya está creado en `ios/`, pero el `pod install` quedó **pendiente** porque
`xcodebuild` necesita Xcode completo. Una vez instalado Xcode:

```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer   # apuntar a Xcode
cd ios/App && pod install && cd -                                  # instala las dependencias nativas
npm run open:ios                                                    # cap open ios → abre en Xcode
```

## Build de la tienda (TestFlight)

Nadie del equipo tiene Mac, así que el build de iOS para la tienda sale del job manual
**iOS a TestFlight** (`.github/workflows/ios-testflight.yml`): Actions → «iOS a TestFlight» →
Run workflow, desde `main`. Pide el número de build (`CURRENT_PROJECT_VERSION`, mayor que el
último subido) y si se sube o no. Sin marcar «subir», solo archiva y firma: sirve para probar la
firma sin mandar nada a Apple. Subir a TestFlight no publica en la App Store; enviar el build a
revisión se hace a mano en App Store Connect.

La firma es automática con una clave de API de App Store Connect, sin `.p12`: Xcode pide el
certificado de distribución y el perfil a Apple. Antes de la primera corrida, el dueño de la
cuenta crea en GitHub (Settings → Environments) el entorno **app-store**, idealmente con revisor
obligatorio, y le carga cuatro secretos:

| Secreto | Qué es |
|---|---|
| `APPLE_TEAM_ID` | el Team ID de la cuenta de Apple Developer |
| `ASC_KEY_ID` | el Key ID de la clave de API (App Store Connect → Usuarios y acceso → Integraciones) |
| `ASC_ISSUER_ID` | el Issuer ID que muestra esa misma página |
| `ASC_KEY_P8_BASE64` | el archivo `AuthKey_<KeyID>.p8` en base64 (`base64 -i AuthKey_XXXX.p8`) |

La clave necesita rol **Admin**, o **App Manager** con acceso a los certificados de distribución
administrados en la nube. El `.p8` se descarga una sola vez: guardalo en el gestor de
contraseñas de la empresa, nunca en el repo.

## Push en iOS: qué hay y qué falta

**Hecho.** Push Notifications está encendido en el App ID, `App.entitlements` declara
`aps-environment` y `AppDelegate.swift` reenvía a Capacitor el token de APNs o el error de registro.
El permiso no se pide al abrir la app: lo pide la web cuando corresponda.

**Falta.** El plugin ya está instalado (ver «Push» más abajo), pero la web todavía no lo llama: pedir
el permiso y registrar el teléfono es D-7. Los builds 1 y 2 de iOS no traen el plugin, así que la web
tiene que comprobar que existe antes de usarlo.

**Llave APNs.** Vive en las variables de entorno de Vercel, nunca en el repo: el servidor le envía
directo a Apple, sin Firebase. No es la de «Sign in with Apple» ni la de App Store Connect.

**Ambiente.** `App.entitlements` dice `development`, que es lo que escribe Xcode; al exportar para la
tienda, la firma lo pasa a `production`. TestFlight y la App Store usan el ambiente de **producción**
de APNs, así que el servidor envía a ese.

## Requisitos de App Store

Dos cosas que Apple revisa antes de aceptar el binario y que hay que mantener a mano:

**`ios/App/App/PrivacyInfo.xcprivacy`** — el *privacy manifest*. Declara qué datos recolecta la
app (correo, nombre, información financiera, historial de compra, fotos, contenido del usuario,
ID de usuario, identificador del dispositivo (el token de push), crashes y performance con
propósito `AppFunctionality`; interacciones con el producto —días activos y respuesta a los
avisos— con propósito `Analytics`; nada con tracking) y qué *required-reason APIs* usa
(`UserDefaults`, timestamps de archivos, boot time). Está agregado al target **App** en la fase
*Resources*: si no viaja dentro del bundle, no sirve de nada.

> **Cada plugin nuevo que toque `UserDefaults`, archivos o APIs de sistema hay que reflejarlo acá.**
> Las razones se declaran por API, no por plugin, así que revisá el `PrivacyInfo.xcprivacy` del
> plugin al instalarlo y sumá al nuestro la categoría que falte. Un manifiesto incompleto es
> rechazo automático en App Store Connect.

**Usage descriptions en `Info.plist`** — iOS mata la app si pide un permiso sin su texto, y Apple
rechaza los textos genéricos: tienen que decir para qué sirve el permiso en esta app concreta.

| Clave | Por qué existe |
|---|---|
| `NSCameraUsageDescription` | el escáner de recibos de `/m/asistente` usa `<input type="file" capture="environment">`, que abre la cámara |
| `NSPhotoLibraryUsageDescription` | ese mismo input permite elegir una foto ya guardada |
| `NSFaceIDUsageDescription` | desbloqueo biométrico |

También en `Info.plist`: `ITSAppUsesNonExemptEncryption = false` (evita el cuestionario de
exportación en cada subida — solo usamos HTTPS estándar), `CFBundleDevelopmentRegion = es` +
`CFBundleLocalizations` (la app es 100 % español), `UIRequiredDeviceCapabilities = arm64`
(`armv7` es de 32 bits, muerto desde iOS 11) y **solo `UIInterfaceOrientationPortrait`**.

El target es **iPhone solamente** (`TARGETED_DEVICE_FAMILY = "1"`): la web `/m` es phone-first y
no tiene layout de landscape ni de tablet. Declarar iPad obliga a que la app se vea bien ahí, y
hoy no se ve — es causa de rechazo. Si algún día hay layout de tablet, se vuelve a `"1,2"` y se
reponen las orientaciones.

## Íconos y splash

Por ahora se usan los **placeholders** del template de Capacitor (Android `ic_launcher*.png` +
`splash.png`; iOS `AppIcon` + `splash-2732*`). Para reemplazarlos por la marca CARTERA+ más
adelante, lo más simple es [`@capacitor/assets`](https://github.com/ionic-team/capacitor-assets):
poné un `assets/icon.png` (1024×1024) y `assets/splash.png` (2732×2732) y corré
`npx @capacitor/assets generate`.

## Suscripciones (RevenueCat)

`@revenuecat/purchases-capacitor` **14.2.0** (desde el build 2; el build 1 de las tiendas trae
la 11.3.2). Su `peerDependency` es `@capacitor/core >=8.0.0` y trae `purchases-hybrid-common`
**20.14.0** (iOS 15 y `minSdk` 24 como mínimo, igual que el shell).

La web es la misma para los dos builds, así que solo usa lo que existe igual en 11.3.2 y en
14.2.0: las firmas de `configure`, `logIn`, `logOut`, `getOfferings`, `purchasePackage`,
`restorePurchases`, `getCustomerInfo` y la consulta de elegibilidad de la prueba no cambiaron,
y los campos que lee `src/lib/capacitor/native.ts` siguen en `purchases-typescript-internal-esm`
20.14.0 (solo se agregaron campos). `PRORATION_MODE` mantiene `IMMEDIATE_WITH_TIME_PRORATION = 1`
y `DEFERRED = 6`, que es lo que copia `src/lib/capacitor/purchases.ts`, y
`googleProductChangeInfo` sigue aceptado (la 20.14.0 ya trae `productChangeInfo`, que no usamos para
no romper el build 1).

No usamos la 15.x: exige Swift Package Manager en iOS y este shell usa CocoaPods (su
`purchases-hybrid-common` 21.x no está publicado en CocoaPods). Pasar el shell a Swift Package
Manager queda para después del build 2.

### El shell no conoce ninguna llave

Las dos API keys de RevenueCat son **públicas por diseño** —van dentro del binario de
cualquier app que use el SDK, y RevenueCat las trata como identificadores, no como
secretos—. Viajan desde la web como `NEXT_PUBLIC_REVENUECAT_IOS_KEY` y
`NEXT_PUBLIC_REVENUECAT_ANDROID_KEY`: la web las lee y llama a `Purchases.configure`.

El shell **no las tiene, no las necesita y no debe tenerlas**. Aquí no vive nada secreto.
La clave *secreta* de RevenueCat (la del panel, para el backend) no entra ni al shell ni al
bundle de la web.

### Para Memo: lo que falta en iOS

El `npm i` y el `cap sync android` ya están. iOS necesita una Mac:

```bash
cd ios/App && LANG=C.UTF-8 pod install
```

El `LANG` no es adorno: sin él CocoaPods revienta con `Unicode Normalization not appropriate
for ASCII-8BIT` en cuanto un path o un pod trae acentos.

Después:

1. **Commitear** `Podfile.lock` y lo que el plugin haya cambiado en el `pbxproj`.
2. **Agregar la capability In-App Purchase** en Xcode (target App → Signing & Capabilities →
   `+ Capability` → In-App Purchase). Sin eso, StoreKit no responde y el SDK falla en
   silencio al arrancar.
3. **Compilar en Xcode** antes de mergear.

En Android no hace falta nada más: el permiso `com.android.vending.BILLING` lo aporta el AAR
de `com.revenuecat.purchases:purchases-hybrid-common` al fusionar manifiestos, así que el
`AndroidManifest.xml` de la app no se toca.

## Push

`@capacitor/push-notifications` **8.1.4** (línea 8, `peerDependency` `@capacitor/core >=8.0.0`).
Android entrega por **FCM**; iOS va **directo a APNs**, sin Firebase.

- **`android/app/google-services.json` no se versiona**: trae una clave de API de Google y el
  repo es público (está en `.gitignore`). Se baja de la consola de Firebase (app Android
  `com.compoundascend.cartera`) y se deja en `android/app/`.
- **El APK del CI no tiene push**: el job compila `assembleDebug` sin ese archivo, y el plugin de
  Google no se aplica. El **AAB de tienda se compila en local con el archivo**: `bundleRelease` y
  `assembleRelease` fallan a propósito si falta, porque sin él la app se cae al registrar el
  teléfono.
- **Ícono y canal** (`AndroidManifest.xml`): `@drawable/ic_stat_cartera` (la «C+» en blanco, que
  Android tiñe con el verde de marca) y el canal por defecto **`ritmo`**, el id que manda el
  servidor.
- **Firebase no registra el teléfono al abrir la app** (`firebase_messaging_auto_init_enabled` en
  `false`): lo prende el plugin al llamar a `register()`, después de que la persona acepta.
- **iOS** usa el entitlement `aps-environment` y el `AppDelegate` que ya están en `main`. En
  producción APNs solo acepta builds firmados para distribución, así que push en iOS **se prueba
  por TestFlight**, no en el simulador.
- **Con la app abierta** el aviso se muestra igual en las dos plataformas (banner, lista y
  sonido: `presentationOptions` en `capacitor.config.ts`); cambiar eso pide otro binario.
- El plugin no trae `PrivacyInfo.xcprivacy` propio; el token del teléfono queda declarado en el
  nuestro como identificador del dispositivo.
- **Falta D-7**: pedir el permiso, crear el canal `ritmo` y registrar el teléfono desde la web.
  Hasta entonces el shell está listo, pero nadie llama al plugin.

## Pagos por notificación (Android)

La app puede leer las notificaciones de las apps que la persona elige (Google Wallet, su banco) y
mandar a CARTERA+ solo las que parecen un pago. Sin servicios de Google: usa
`NotificationListenerService` y `JobScheduler`, que son del sistema, así que anda en un Huawei.

**No viene en el release.** El código vive en `android/app/src/avisos/` (manifiesto, Java y textos) y
`app/build.gradle` lo suma en debug siempre, y en release solo con `-Pavisos=true` (ver
[paso 11](#11-el-aab-no-lleva-los-pagos-por-notificación-salvo-que-se-pida)). Sin la propiedad entra
`src/sinavisos/`, que no registra ningún plugin.

**Y además, apagado:** la pantalla de `/m/perfil/avisos-de-pago` y su fila en Cuenta solo
existen con `NEXT_PUBLIC_ANDROID_AVISOS=1`, dentro de la app de Android y con un binario que traiga
el plugin. En un binario viejo, en el iPhone o en un navegador no se ve nada.

### Qué hay

| Pieza | Qué hace |
|---|---|
| `avisos/AvisosListener.java` | Recibe las notificaciones. De una app que no está en la lista no lee el texto |
| `avisos/FiltroAvisos.java` | Función pura: descarta claves, códigos y contraseñas (también un número suelto que podría ser un código), y exige un monto con moneda y que parezca un pago. De una conversación solo pasa lo que escribe un banco |
| `avisos/NucleoAvisos.java` | La lista, la cola, las repetidas, el vencimiento y el borrado. Sin Android, para probarlo en la JVM |
| `avisos/AlmacenCifrado.java` | Un solo bloque cifrado con AES-GCM; la clave vive en Android Keystore y no entra en un respaldo |
| `avisos/EnvioHttp.java`, `AvisosJob.java` | `POST /api/ingest/wallet` cuando hay red. No sigue redirecciones |
| `avisos/AvisosPlugin.java` | El plugin `AvisosDePago`: `estado`, `aceptar`, `abrirAcceso`, `apps`, `guardarApps`, `encender`, `apagar`, `cuidar`. Nunca devuelve la llave ni un texto leído |

Reglas que conviene saber:

- **Lo que se manda:** `app` (el nombre y el paquete: el nombre cambia con el idioma), `titulo`,
  `subtitulo`, `texto` (500 letras) y `fecha`. Lo descartado no se guarda ni se escribe en Logcat.
- **Ante la duda, no sale.** Un aviso que diga «código de autorización», «verifique» o «no comparta» se
  descarta aunque sea una compra. Es a propósito: se prefiere perder un pago a mandar una clave.
- **Repetidas:** no salen dos veces el mismo texto con la misma hora, ni el mismo texto en el mismo lugar
  de la barra en menos de 2 minutos. El renglón con que Android agrupa se ignora. Dos compras iguales que
  Android muestra como dos notificaciones son dos.
- **Con el servicio caído** (reinicio, o el sistema cerró la app) se recuperan las que siguen en la barra,
  hasta 2 días atrás y nunca de antes de encenderlo.
- **Google Wallet y el banco avisan la misma compra:** salen los dos. Unirlos es tarea del servidor.
- **Cola:** 50 avisos como máximo, y cada uno vence a los 3 días; si se pierde alguno, la pantalla lo
  dice. Sin red, el sistema reintenta cada vez más espaciado. Sin el permiso, no sale nada.
- **La llave** es una `cpw_…` como la del atajo de iPhone, pero propia de este teléfono. Encender el
  Android **no** revoca la del iPhone, y apagarlo revoca solo la suya. Al revés no: apagar «Pagos con
  Apple Wallet» o generar una llave nueva ahí revoca **todas**, también la del Android.
- **Llave revocada:** el Android la da por perdida después de 3 respuestas 401 en más de una hora, porque
  una sola puede ser un tropiezo de la base. Ahí borra la llave y la cola, y la pantalla ofrece «Volver a
  conectar». Lo mismo, y enseguida, si la cuenta ya no tiene el plan o apagó la importación.
- **Se borra todo** (llave, cola, lista y aceptación) al apagarlo, al cerrar sesión, al borrar la
  cuenta y, si entra otra cuenta, al abrir la app.
- **Freno de emergencia:** al quitar la bandera, cada teléfono borra su llave la próxima vez que abre
  la app. Para cortar ya mismo, se revocan las llaves en el servidor.

### Mensajes de texto: fuera del build de Google Play

El debug deja elegir la app de mensajes de texto. El release con `-Pavisos=true` **no la ofrece**, salvo
que se le sume `-Pavisos.mensajes=true`. La política de Google dice: «You may not use alternative methods (including
other permissions, APIs, or third-party sources) to derive data attributed to Call Log or SMS related
permissions» ([Permisos y API sensibles](https://support.google.com/googleplay/android-developer/answer/9888170)).
No nombra las notificaciones, pero leer un SMS desde su notificación encaja en la frase. Existe una
excepción para apps de presupuesto («SMS-based money management»), que se pide con el
[formulario de SMS](https://support.google.com/googleplay/android-developer/answer/10208820). Sin esa
aprobación, el AAB de Play va sin mensajes. WhatsApp y parecidas sí se pueden elegir: no son SMS.

### Probarlo en el emulador, con adb

Las pruebas de la lógica no necesitan teléfono:

```bash
cd mobile-shell/android && ./gradlew :app:testDebugUnitTest
```

Para verlo entero, con la web local (`NEXT_PUBLIC_ANDROID_AVISOS=1 NEXT_PUBLIC_M_SHELL_V2=1 npm run dev`)
y un APK de debug que mande a esa misma web. La dirección solo se cambia en debug:

```bash
cd mobile-shell && CAP_SERVER_URL="http://10.0.2.2:3000/m" npx cap sync android
```

```bash
cd mobile-shell/android && ./gradlew :app:installDebug -Pavisos.url=http://10.0.2.2:3000/api/ingest/wallet
```

Entrá a Cuenta, «Pagos por notificación», aceptá, dale el acceso y elegí las apps. También se puede dar y quitar
el acceso por adb:

```bash
adb shell cmd notification allow_listener com.compoundascend.cartera/com.compoundascend.cartera.avisos.AvisosListener
```

```bash
adb shell cmd notification disallow_listener com.compoundascend.cartera/com.compoundascend.cartera.avisos.AvisosListener
```

`cmd notification post` publica como la app «Shell» (`com.android.shell`), que no sale en la lista porque
no se puede abrir. En debug se la agrega desde `chrome://inspect`, en la consola del WebView:

```js
Capacitor.Plugins.AvisosDePago.guardarApps({ apps: ["com.android.shell"] })
```

```bash
adb shell "cmd notification post -t 'Banco Ejemplo' prueba1 'Compra aprobada por CRC 3,500.00 en SODA EJEMPLO'"
```

Si el emulador no tiene Internet validado, el envío espera. Para forzarlo:

```bash
adb shell cmd jobscheduler run -f com.compoundascend.cartera 7107
```

Antes de volver a compilar para la tienda, corré `npx cap sync android` sin variables.
`CAP_LOGS=1` vuelve a mostrar los registros de Capacitor en debug; con eso la llave sale en Logcat, así
que solo con una cuenta de prueba.

**Falta ver en un teléfono real:** con qué app avisa Google Wallet al pagar (si lo hace Google Play
Services, no se puede elegir desde la lista) y con qué texto: hoy el servidor (W-8) lee «₡2,500.00» solo,
pero descarta «₡2,500.00 con Visa •••• 0000». También cómo escribe cada banco sus avisos, y si Huawei u otra
marca frena la app para ahorrar batería.

### Cómo se apaga

- En la app: Cuenta, «Pagos por notificación», «Dejar de leer notificaciones».
- En el teléfono: Ajustes, acceso a notificaciones, CARTERA+. La pantalla pasa a decir «Falta el permiso».
- Para todos: quitar `NEXT_PUBLIC_ANDROID_AVISOS`.

### Por qué Play Protect puede advertir en un APK instalado a mano

- **Play Protect** trata como de alto riesgo el acceso a notificaciones en apps que no vienen de una
  tienda, y en algunos países bloquea la instalación: «When a user attempts to install an application
  from these sources and any of these sensitive permissions are declared, Google Play Protect will
  automatically block the installation»
  ([guía de advertencias](https://developers.google.com/android/play-protect/warning-dev-guidance)). La
  página no dice cuáles países. Le va a pasar al APK del CI, con o sin la bandera, porque es de debug y
  lleva el servicio en el manifiesto.
- **Ajustes restringidos** (Android 13 o posterior): el interruptor sale en gris. Se destraba en Ajustes,
  Aplicaciones, CARTERA+, los tres puntos, «Permitir configuración restringida»
  ([ayuda de Android](https://support.google.com/android/answer/12623953)).
- **Android 15** ya le oculta a la app los códigos de un solo uso que detecta
  ([cambios de Android 15](https://developer.android.com/about/versions/15/behavior-changes-all)). El
  filtro propio sigue haciendo falta en los anteriores.

### Antes de publicarlo: qué hay que declarar

Reglas leídas en sus páginas oficiales el 27-dic-2026. Esto se hace antes de subir el primer AAB armado
con `-Pavisos=true`, no antes de prender la bandera: Google revisa el binario. Los AAB sin la propiedad no
necesitan nada de esta lista.

**Google Play**

- [ ] **Explicación destacada** ([Datos del usuario](https://support.google.com/googleplay/android-developer/answer/10144311)).
      Pide que esté dentro de la app y en el uso normal («not require the user to navigate into a menu or
      settings»), que no vaya solo en la política, que pida una acción clara y que salir no cuente como
      aceptar («Must not interpret navigation away from the disclosure … as consent»). Es la primera
      pantalla de «Pagos por notificación», justo antes del permiso; el texto está en
      `src/app/(mobile)/m/lib/avisos-de-pago.ts`. Si cambia lo que se lee o se manda, cambia ahí.
- [ ] **Data safety** ([ayuda](https://support.google.com/googleplay/android-developer/answer/10787469)).
      Mandar algo fuera del teléfono es recolectar. Declarar «Purchase history» («purchases or
      transactions a user has made») y revisar «Other financial info». Si alguien elige una app de chat,
      lo que se mande cae en «Other in-app messages». Todo opcional, cifrado en tránsito, con borrado a
      pedido, para funciones de la app y sin compartir. «Installed apps»: la lista se usa en el teléfono y
      no sale, pero sí viaja el nombre de la app que avisó; decidirlo con quien llena el formulario. Con
      mensajes de texto habría que sumar «SMS or MMS».
- [ ] **Política de privacidad y `LEGAL_VERSION`:** no se tocaron acá. La política tiene que decir qué
      notificaciones se leen, qué se manda, para qué, cuánto se guarda y cómo se apaga. La aprueba el dueño.
- [ ] **Formulario de permisos:** en las páginas leídas no hay uno específico para el acceso a
      notificaciones. Si Play Console lo pide igual, el
      [formulario de permisos](https://support.google.com/googleplay/android-developer/answer/9214102)
      exige un **video** (YouTube o mp4): Cuenta, la explicación completa, aceptar, el permiso, elegir una
      app, una notificación de prueba, el pago en «Por revisar» y apagarlo.
- [ ] **Lista de apps:** no se pide `QUERY_ALL_PACKAGES`
      ([política](https://support.google.com/googleplay/android-developer/answer/10158779)). El `<queries>`
      del manifiesto ve las apps que se pueden abrir. Google también restringe los métodos alternativos para
      ver casi todas las apps a «user-facing core app functionality»: hay que explicarlo en la revisión.
- [ ] **Acceso para quien revisa:** una cuenta de prueba con un plan que lo incluya. La bandera tiene que
      estar prendida cuando revisen; si no, van a ver un permiso que la app no explica.

Texto para la revisión (inglés, sin datos reales):

> CARTERA+ is a budgeting app. "Pagos por notificación" is an optional feature, off by default, that lets the user
> record purchases from the notifications of apps they pick (for example Google Wallet or their bank).
> Where: Cuenta > Pagos por notificación. An in-app disclosure is shown before the system permission; the user must
> tap "Aceptar y continuar", and "Ahora no" has the same prominence. Notifications from apps the user did
> not pick are discarded without reading their text. On the device, anything mentioning passwords, codes or
> verification is discarded, and only notifications with an amount that look like a completed payment are
> sent over HTTPS to the user's own account. The app picker lists launchable apps so the user can choose;
> that list never leaves the device. The SMS app is not offered and no SMS permission is requested. The
> user can turn it off in the same screen, which deletes the stored data from the device.

**Huawei AppGallery** ([guía de revisión, privacidad](https://developer.huawei.com/consumer/en/doc/app/50104-07), actualizada el 14-ene-2026)

- [ ] No nombra el acceso a notificaciones. Aplican: 7.1 (enlace a la política en la app y en AppGallery
      Connect), 7.5 y 7.8 (consentimiento explícito antes de tratar datos sensibles), 7.6 (retirarlo
      cuando quiera), 7.9 y 7.16 (lo mínimo, y no negar la app a quien no acepta) y 7.18 («Your app must
      provide clear description about the functions and scenarios that request permissions»).
- [ ] 7.15 prohíbe usar SMS para «non-core service functions». Prohíbe menos que Google, pero no autoriza
      a leer SMS: con mensajes, preguntar antes a Huawei.
- [ ] No encontramos en la guía si pide papeles extra a una app de finanzas en Costa Rica. Este shell tampoco está
      publicado ahí, y el push de Android depende de Firebase: es otro trabajo.

## Háptica

`@capacitor/haptics` **8.0.3**: vibraciones cortas de respuesta al tocar. Viaja en el binario
para no gastar otro build después; la web todavía no lo llama.

## Notas de versión

- **Capacitor 8.7.1**. El CLI de Capacitor 8 exige **Node ≥ 22** (el job `android-shell.yml` usa
  Node 22). Trae `tar` 8, que cierra las alertas de `tar` 7 del CLI 7. Migración según la guía
  oficial 7 → 8: Gradle 8.14.3, `google-services` 4.4.4, las versiones de AndroidX de
  `variables.gradle`, la sintaxis `=` en `app/build.gradle` y `platform :ios, '15.0'` en el
  `Podfile`. AGP se queda en 8.13.2 (la guía pide ≥ 8.13.0) y el manifest ya tenía `density` en
  `configChanges`.
- **iOS 15 como mínimo** (Capacitor 8). El `Podfile` y el `IPHONEOS_DEPLOYMENT_TARGET` del
  `project.pbxproj` (proyecto y target App, Debug y Release) ya dicen 15.0; en el `pbxproj` no
  cambió nada más (firma intacta). El `pod install` lo corre el job **iOS shell**
  (`.github/workflows/ios-shell.yml`) en una Mac de GitHub: compila para el simulador sin firma
  y, si el `Podfile.lock` commiteado quedó viejo, imprime el nuevo en su log para commitearlo.
  La prueba en un iPhone sigue siendo manual.
- **UIScene (Capacitor 8.5+)**: no está adoptado. Hace falta para compilar con Xcode 27, no con
  Xcode 26. Al adoptarlo, el `SceneDelegate` tiene que instanciar `CarteraBridgeViewController`
  (no `CAPBridgeViewController`) y el retorno OAuth (`auth-callback`) tiene que pasar por la
  escena. Guía: https://capacitorjs.com/docs/updating/8-5
- `@capgo/capacitor-social-login` sigue en 7.20.0 (`peerDependency` `>=7.0.0`); su línea 8 es
  un cambio aparte. El parche de `patch-package` para `@aparajita/capacitor-biometric-auth`
  se borró: la 10.0.0 ya usa `proguard-android-optimize.txt`.
- Tema: el `backgroundColor` de `capacitor.config.ts` usa el canvas claro (`#F1EFE8`), que es
  el fondo detrás del WebView. El tema de la app lo decide la web servida, no el shell.
