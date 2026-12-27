# Prioridades — CARTERA+ (Cartera Plus)

> Uno de los **3 proyectos prioritarios** de Memo (TheOffice, Cartera Plus, AuraCare).
> Objetivo: dejarlo listo lo antes posible. Este archivo lo leen Claude Code y Duet para saber dónde estamos.
> Los entregables están en orden; los marcados _(propuesta)_ esperan confirmación de Memo.
> La guía técnica (arquitectura, comandos, reglas de marca) está en `CLAUDE.md`; este archivo no la repite.

## Estado (23-dic-2026)

- Repositorio en la organización **AI-Tech-Umbrella-LLC** desde el 9-dic (#1055). Apple aprobó la app iOS el 14-dic.
- Build 2 de las tiendas en `main`: números de versión (#1082), RevenueCat 14.2.0 en el shell (#1081; la 15.x exige
  Swift Package Manager en iOS) y job manual de TestFlight (#1083). Cerrados #1052 y #1053 (Dependabot, mayores).
- iOS sin Mac propia: el job «iOS shell» (#1078) compila el shell para el simulador en una Mac de GitHub, y
  «iOS TestFlight» (#1083) archiva, firma y sube el build cuando el entorno `app-store` tenga sus 4 secretos.
- **Despliegues en Vercel:** la cuenta support es la dueña del equipo; un commit con autor memogrg (rol Viewer) no se
  publica. Desde el 15-dic los PR se mezclan con **rebase** y las ramas se actualizan a nombre de Claude, no con el botón
  de GitHub. Producción desplegó bien #1083 y #1081 así. El 23-dic se comprobó que «Update with rebase» hecho desde la
  cuenta de David también se despliega (#1115 y #1116): el autor sigue siendo David y la cuenta de memogrg no aparece.
- **Nuevos tiers (plan de David, 21-dic):** Essential, Essential+, Pro y Wealth (`ess`, `essplus`, `progrupo`, `wealth`)
  detrás de `NEXT_PUBLIC_TIERS_V2`, **apagada en producción**. El código del primer lanzamiento está completo en `main`:
  P0 (#1100), M2 (#1101), M4 (#1102), M5 (#1103), precios en la web (#1105), bloqueo de Crecimiento en el móvil (#1107),
  en la web y en el servidor (#1106), oferta antes de pagar (#1108), «Ver planes» en el navegador (#1109), `/suscripcion`
  con la interfaz nueva (#1110), cambio de plan sobre la suscripción que ya existe (#1111), campo de código de referido
  (#1112) y puertas de entrada a Crecimiento (#1113). El 23-dic se sumaron el panel «Mis referidos» con la fila «Invitar
  y referidos» en Cuenta (#1115) y los ajustes de la web nueva en escritorio (#1116). Stripe, App Store, Play (en
  borrador) y RevenueCat ya tienen los productos nuevos. Las migraciones `20261221000003_my_referrals.sql` y
  `20261222000001_my_referrals_sin_anulados.sql` están aplicadas en producción y registradas, con la aprobación de David.
- **Lo que falta para lanzar los tiers:** terminar las pruebas a mano en el preview `vista/planes-nuevos` (tiene las tres
  banderas y usa la base de producción; ya se revisó con una cuenta Essential a ancho de escritorio, faltan el camino sin
  plan, el ancho de teléfono y el Asesor), una compra completa en Stripe de prueba, revisión de Apple y activación de
  Play, y encender:
  `NEXT_PUBLIC_TIERS_V2` y `NEXT_PUBLIC_WEB_V2` en Vercel, quitar la regla del firewall, reabrir las altas en Supabase y
  dejar `tiers_v2` como oferta actual en RevenueCat. `NEXT_PUBLIC_TIERS_V2` también cambia el paywall de la app: no se
  enciende antes de que Apple apruebe las suscripciones nuevas. Segunda tanda: M1, M3 y tope de escaneos.
- **Restablecer contraseña (#1117, 23-dic):** el enlace del correo lleva a `/auth/confirm`, que canjea con `token_hash`
  recién al tocar «Continuar»: funciona en cualquier navegador y un lector de correo que visita el enlace no lo gasta.
  La plantilla «Reset password» de Supabase en producción ya usa ese enlace. Falta la prueba con un correo real.
- **Altas y pagos cerrados desde el 21-dic** hasta el lanzamiento de los tiers: precios viejos archivados en Stripe, altas
  nuevas apagadas en Supabase y una regla del firewall de Vercel que redirige `/empezar` y `/signup` a `/`.
- **PR abiertos:** #1095 (vista previa del sobre al registrar un gasto): va en el #1202.
- **Interfaz nueva de `/m` en producción:** la app de la tienda abre `/m` de producción, así que la interfaz que ve quien
  la descarga la decide el build de Vercel. Desde el 15-dic el build de producción enciende `NEXT_PUBLIC_M_SHELL_V2`
  solo, salvo que Vercel la fije (un `0` la apaga). La web de escritorio (`NEXT_PUBLIC_WEB_V2`) sigue apagada; David
  decidió el 22-dic que la web se lanza con ella, junto con los tiers.
- **Pendiente fuera del código:** entorno `app-store` con sus 4 secretos, acuerdos, impuestos y banca en App Store Connect,
  prueba en un iPhone real con compra y reembolso, AAB del build 2 (David), plantillas de #1060 en el Supabase de producción
  y borrar las claves legadas de Supabase y Gemini.

## Próximos entregables (en orden)

1. **Cerrar las ramas y PR abiertos** _(propuesta)_: para cada una, decidir mezclar (CI en verde, al día con `main`)
   o cerrar si ya está en `main`. Prioridad a las de seguridad: `fix/rpc-sin-anon`, `chore/deps-seguridad`,
   `fix/auth-contrasena-filtrada`.
2. **Dependabot** _(aprobado 14-dic)_: las menores van juntas en la rama `chore/deps-menores-agrupadas`
   (reemplaza #1054, #1012 y #1010). Las mayores siguen aparte, una por una: TypeScript 7 (#1051),
   Capacitor Android 9 (#1052), RevenueCat 15 (#1053), minimatch 11 con @capacitor/assets y rimraf (#993), ESLint 10 (#982).
3. **Verificar en producción la cadena de precios cripto** con `GET /api/market-data/diagnostico` y dejar el resultado en la bitácora.
4. **Riesgos abiertos de seguridad** de `docs/readiness-report.md` (corte 28-sep; el caché ya usa Upstash):
   incremento de tokens no atómico, tipos de BD escritos a mano, Yahoo no oficial en la cadena, CSP con `'unsafe-inline'`.
   Actualizar el reporte con su estado real.
5. Siguiente frente de producto: definirlo con Memo al cerrar los puntos 1–4.

## Definición de terminado _(propuesta)_

CARTERA+ está «listo» cuando:

- No quedan ramas ni PR abiertos sin decisión, y Dependabot está al día.
- Los riesgos de seguridad abiertos están cerrados o aceptados por escrito.
- La web y las apps de las tiendas muestran los mismos planes y precios, y el cobro funciona de punta a punta.
- El reporte de readiness refleja el estado real con fecha.

## Reglas para cualquier sesión (además de `CLAUDE.md`)

- **Repositorio público:** sin datos de usuarios, correos, montos reales ni secretos en código, pruebas, commits o PR.
- Un entregable = una rama + un PR con CI en verde. No mezclar a `main` sin aprobación de Memo o David, salvo que
  uno de ellos autorice auto-merge para esa corrida (como en `OVERNIGHT-NOTES.md`).
- Mezclar con **rebase** y actualizar las ramas localmente (rebase sobre `main`), nunca con «Update branch» de GitHub:
  los commits a nombre de memogrg no se despliegan en Vercel.
- Migraciones de Supabase: en la rama, **sin aplicar** a producción hasta que Memo o David aprueben.
- Al cerrar la sesión, actualizar la sección «Estado» de este archivo y la bitácora.

## Bitácora de sesiones

Cada sesión agrega una línea al cerrar: fecha · qué quedó hecho · PR · qué sigue · bloqueos.

- 12-dic-2026 · Se crea este archivo a partir del historial de `main` y de las ramas remotas.
- 14-dic-2026 · Apple aprobó la app iOS (fin de la pausa de despliegues). Mezclado #1056. Dependabot: menores agrupadas
  en `chore/deps-menores-agrupadas` (Next 16.5, React 19.3 y otras), con formato, lint, tipos y pruebas en verde en local.
  Con ellas 27 rutas pasan su tope de peso por 1–12 kB, repartido entre varias actualizaciones; topes subidos
  (medido + 3 %) con aprobación del dueño. La medición de peso ya lee el manifiesto de Next 16.5.
  `@axe-core/playwright` se queda en 4.13: la 4.14 activa la regla `label-content-name-mismatch`, que marca el
  buscador de la barra superior y los frascos de `/gastos`. El arreglo de esas etiquetas va en su propio PR.
  `@playwright/test` se queda en 1.62: la 1.66 trae Chromium 160 (antes 151), que dibuja distinto 61 capturas y
  hace reprobar el diff visual. Subir el navegador va en su propio PR, con las capturas aprobadas de nuevo.
  `recharts` se queda en 3.10: la 3.11 dibuja distinto el histórico de `/gastos` (6 capturas). Va en su propio PR.
  Sigue: revisar las mayores una por una. Bloqueo: Vercel no publica commits del usuario con rol Viewer.
- 14-dic-2026 (noche) · Mezclados en orden #1072, #1070, #1060, #1073, #1074, #973, #1076 y #1075, cada uno con CI en verde.
  El diff visual se aprobó en `qa/visual-aprobado.json` para /empezar (#973) y para las 43 capturas que cambian con Chromium 160 (#1075).
  E2E se colgó dos veces en la descarga del Supabase CLI (#1074 y #1075); un reintento lo resolvió.
  #1078: job de iOS en una Mac de GitHub, con el `Podfile.lock` regenerado para Capacitor 8.7.1.
  Sigue: #1077, las mayores #1052 y #1053, y la alerta alta de `unzipper`. Bloqueo: Vercel no publica commits del usuario con rol Viewer.
- 15-dic-2026 · Build 2: mezclados #1082 (versiones), #1083 (job de TestFlight) y #1081 (RevenueCat 14.2.0, compila con
  CocoaPods en la Mac de GitHub); cerrado #1053. Memo decidió no pasar a Vercel Pro: se mezcla con rebase para que los
  commits salgan a nombre de Claude y se desplieguen (producción en verde con #1083 y #1081). Al rehacer #1081 se perdió
  el override de css-select 7; lo devolvió #1084. Sigue: entorno `app-store` y App Store Connect, AAB de David.
- 15-dic-2026 · La app descargada mostraba la interfaz vieja: la bandera del shell móvil v2 seguía apagada en
  producción. Memo eligió encenderla desde el código (decisión 21). Sigue: abrir la app y revisar las 22 pantallas.
- 16-dic-2026 · Wallet fase 1: mezclados #1087 (atajo de iOS → `POST /api/ingest/wallet`, sección en Configuración,
  «recordar este comercio») y #1089 (el aviso del banco por correo se une al pago pendiente de Wallet, y vuelve a
  «Por revisar» si se descarta ese pago). Las migraciones `20261215000001` y `20261215000002` se aplicaron en
  producción y quedaron registradas. Aprobó David como cofundador; desde hoy Memo o David aprueban mezclas y
  migraciones. Diff visual: aprobadas las 10 capturas de /configuracion y /m/perfil. Sigue: contraste del
  interruptor apagado en web/tema claro (PR aparte).
- 21-dic-2026 · Nuevos tiers: cerradas altas y pagos (Stripe, Supabase y firewall de Vercel). Mezclados con rebase y CI en
  verde #1100 (P0, de David), #1101 (M2), #1102 (M4) y #1103 (M5); producción desplegada y verificada después de cada uno.
  Productos nuevos creados en Stripe, App Store, Play (borrador) y RevenueCat. Sigue: D1–D7 de David, M1 y M3, aplicar
  `my_referrals()` con el sí de David y las pruebas a mano (lista en el documento del plan; todavía no se hizo ninguna).
  Bloqueo: confirmar si el portal de Stripe permite cambiar de plan, porque haría perder el precio con código.
- 22-dic-2026 · Nuevos tiers, carril de David: mezclados con rebase y CI en verde #1105, #1107, #1108, #1106, #1109 y
  #1110, y desde la sesión de Memo #1111, #1112 y #1113; producción desplegada después de cada uno. David decidió que la
  web se lanza con la interfaz nueva (`NEXT_PUBLIC_WEB_V2`) y aprobó él mismo las capturas de #1106 y #1109. Preview
  `vista/planes-nuevos` con las tres banderas para las pruebas a mano. Lecciones del diff visual: una corrida cancelada de
  `main` deja sin base a todos los PR (se relanza), `light/390/m_patrimonio.png` tiene 1 píxel inestable y un PR que
  agrega una ruta a `scripts/qa/routes.json` no puede pasar. David aprobó y aplicó `my_referrals()` en producción.
  Sigue: pruebas en el preview, compra completa en Stripe de
  prueba, tiendas y encender. Bloqueo: la revisión de Apple; las cuentas que paguen en el preview quedan con un cliente
  de Stripe de prueba en la base de producción y hay que limpiarlas antes de lanzar.
- 23-dic-2026 · Mezclados con rebase y CI en verde #1114 (esta bitácora al 22-dic), #1116 (web nueva en escritorio: el
  aviso diario y las hojas anteriores respetan la barra lateral; `/configurar` y `/deudas/<id>` llevan a la interfaz
  nueva; el texto de `/configurar` cuenta los asistentes de la cuenta), #1115 (panel «Mis referidos», el contador ya no
  cuenta anulados) y #1117 (enlace de restablecer contraseña con `token_hash` y botón «Continuar»). Diff visual: 0
  capturas con diferencias en los tres. Aplicada y registrada la migración `20261222000001`. Plantilla «Reset password»
  cambiada en el Supabase de producción después del despliegue. Revisado en el preview con una cuenta Essential: los
  bloqueos, `/suscripcion`, las redirecciones y los ajustes de escritorio. Sigue: prueba real del correo de
  restablecer, camino sin plan y ancho de teléfono en el preview, compra completa en Stripe de prueba, tiendas y
  encender. Pendiente menor: «Administrar metas» conserva el aspecto anterior y la pestaña de la hoja de registrar
  tapa «Cerrar sesión» en escritorio. Aviso de Dependabot #192 (`es-toolkit`, alta) abierto, sin PR automático todavía.
- 26-dic-2026 · Las muestras de prueba pasan a datos sintéticos y la guarda de higiene revisa también los IBAN, en todo
  lo versionado. Sin cambios en la lógica de los lectores. Sigue: revisión y mezcla por David o Memo.
- 26-dic-2026 · Precios finales de los cuatro planes nuevos y Max (`wealth`) en venta, en la rama
  `feat/precios-atajo-y-sobre`; con la bandera apagada, producción no cambia. Sigue: aprobación de David, y los montos
  nuevos en Stripe, App Store, Play y RevenueCat antes de encender `NEXT_PUBLIC_TIERS_V2`.
- 27-dic-2026 · W-6: aviso en el teléfono cuando llega un gasto por el correo del banco, en la rama
  `feat/push-gasto-detectado` (PR en borrador). Detrás de `NEXT_PUBLIC_PUSH`, apagada; sin migración. David decidió que
  ningún aviso lleve monto ni comercio, que de noche sí avise y que en la mañana salga un solo recordatorio. Sigue: entra
  después de #1199, y probar en teléfonos reales antes de prender la bandera.
- 27-dic-2026 · Tren 3 (#1209): permiso antes de usar la IA (Apple 5.1.2(i)), la hora del precio (reemplaza al #1228),
  alertas de precio y la renovación del canal que cobra. La migración `20261227000003` ya está aplicada en producción y se
  registra al mezclar. Sigue: capturas aprobadas por David, mezcla, texto de `/privacidad` y prueba en teléfonos reales.
