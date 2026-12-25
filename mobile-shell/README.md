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
