# Prioridades — CARTERA+ (Cartera Plus)

> Uno de los **3 proyectos prioritarios** de Memo (TheOffice, Cartera Plus, AuraCare).
> Objetivo: dejarlo listo lo antes posible. Este archivo lo leen Claude Code y Duet para saber dónde estamos.
> Los entregables están en orden; los marcados _(propuesta)_ esperan confirmación de Memo.
> La guía técnica (arquitectura, comandos, reglas de marca) está en `CLAUDE.md`; este archivo no la repite.

## Estado (12-dic-2026)

- Repositorio transferido a la organización **AI-Tech-Umbrella-LLC** el 9-dic (#1055).
- `main` al 11-dic: app web (Next.js 15 + Supabase + Gemini) y app móvil (Capacitor) con planes alineados a
  las tiendas, crons sub-diarios en Vercel Pro, y la cadena de precios cripto con respaldo
  (CoinGecko → Binance → Coinbase) más el diagnóstico de proveedores desde Vercel.
- **Ramas sin borrar:** 19 ramas de trabajo (la mayoría del 3 al 10 de dic.: contraseña filtrada, correos de Supabase con
  la marca, consultas al mes en planes, aceptación de términos en el login nativo, dependencias de seguridad,
  EXECUTE a anon en funciones SECURITY DEFINER, planes anuales en la web, plan en el servidor, Home v2,
  pantallas de Ingresos y Gastos, `vista/m-shell-v2`) y 15 de Dependabot. Varias ya están mezcladas
  por squash; hay que verificarlo PR por PR.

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
