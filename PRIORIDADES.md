# Prioridades — CARTERA+ (Cartera Plus)

> Uno de los **3 proyectos prioritarios** de Memo (TheOffice, Cartera Plus, AuraCare).
> Objetivo: dejarlo listo lo antes posible. Este archivo lo leen Claude Code y Duet para saber dónde estamos.
> Los entregables están en orden; los marcados _(propuesta)_ esperan confirmación de Memo.
> La guía técnica (arquitectura, comandos, reglas de marca) está en `CLAUDE.md`; este archivo no la repite.

## Estado (14-dic-2026, noche)

- Repositorio en la organización **AI-Tech-Umbrella-LLC** desde el 9-dic (#1055). Apple aprobó la app iOS el 14-dic.
- Mezclados el 14-dic: seguridad (#1056 sin EXECUTE a anon, #1062 contraseña filtrada, #1047 plan validado en el servidor,
  #1057 npm audit), correos de Supabase con la marca (#1060), planes y web (#1059, #973 período mensual/anual),
  arreglos de la prueba en iPhone (#1058), alertas de precio cada 15 min (#1071) y documentación de la publishable key (#1070).
- Dependencias: menores agrupadas (#1068), @capacitor/assets 4 (#1069), axe 4.14 con las etiquetas corregidas (#1073),
  recharts 3.11 (#1074), Playwright 1.66 / Chromium 160 (#1075) y Capacitor 8.7.1 (#1076, cierra las alertas de tar).
- iOS sin Mac propia: el job «iOS shell» (#1078) corre `pod install` y compila el shell para el simulador en una Mac de GitHub.
  La prueba en un iPhone real sigue siendo manual (Xcode o TestFlight).
- **PR abiertos:** #1077 (baja de un clic en correos, de David), #1053 RevenueCat 15 y #1052 Capacitor Android 9 (Dependabot, mayores).
- **Alertas de Dependabot abiertas:** 7 (1 alta: `unzipper`; 6 medias: `glob`, `minimatch`, `uuid`, `css-what`).
- **Pendiente fuera del código:** plantillas de #1060 en el Supabase de producción, borrar las claves legadas de Supabase y Gemini,
  Vercel Pro, y lo de App Store Connect (acuerdos, impuestos y banca).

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
- Un entregable = una rama + un PR con CI en verde. No mezclar a `main` sin aprobación de Memo, salvo que él
  autorice auto-merge para esa corrida (como en `OVERNIGHT-NOTES.md`).
- Migraciones de Supabase: en la rama, **sin aplicar** a producción hasta que Memo apruebe.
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
