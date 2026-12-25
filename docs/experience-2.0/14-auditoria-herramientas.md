# 14 · Auditoría de herramientas del entorno de desarrollo

Corte del 25-dic-2026: `experience-2.0` @ `288f7fc3` y Claude Code 2.1.358 (nativo) en el Mac de Memo. Es de solo lectura: no se instaló ni se cambió nada.

**Estado:**
- **Instalado:** está en el repo o en el Mac y en uso.
- **Disponible:** instalado o al alcance, pero apagado o sin conectar.
- **Falta:** no existe.
- **No aplica.**

**Prioridad:** P0 (antes de M2), P1 (en M2–M3), P2 (más adelante), P3 (opcional).

## 0. Inventario del entorno

**Claude Code en el Mac**
- **Plugins activos:** `superpowers`, `frontend-design`, `ui-ux-pro-max`, `playwright`, `supabase`, `vercel`, `semgrep`, `chrome-devtools-mcp`, `ralph-loop`.
- **Plugins instalados pero apagados:** `context7`, `code-review`, `pr-review-toolkit`, `feature-dev`, `serena`, `code-simplifier`, `claude-md-management`, `claude-code-setup`, `playground`, `typescript-lsp`, `security-guidance`.

**MCP en el Mac**

| Estado | Servidores |
|---|---|
| Conectados | Playwright, Chrome DevTools, Semgrep, Context7, Vercel, Supabase (claude.ai) |
| Piden autenticación | Supabase (plugin), Instagram (claude.ai) |
| No conecta | `magic` (21st.dev) |

Memo decidió dejarlos activos.

**Skills de usuario (16):**
- `impeccable`, `full-output-enforcement`, `find-skills`, `brandkit`;
- las de estética y estilo: `design-taste-frontend`, `design-taste-frontend-v1`, `gpt-taste`, `stitch-design-taste`, `industrial-brutalist-ui`, `minimalist-ui`, `high-end-visual-design`, `emil-design-eng`;
- las de rediseño y generación: `redesign-existing-projects`, `image-to-code`, `imagegen-frontend-web`, `imagegen-frontend-mobile`.

**Hooks:** no hay hooks propios del usuario ni del proyecto. Los que corren vienen de los plugins:

| Plugin | Momento | Qué hace |
|---|---|---|
| `superpowers` | Al iniciar | Inyecta su forma de trabajar |
| `semgrep` | Al iniciar y al editar | Escaneo seguro después de cada edición |
| `vercel` | Al iniciar | Inyecta su propio CLAUDE.md |
| `ralph-loop` | Al cerrar el turno (`Stop`) | Solo actúa si se invoca `/ralph-loop` |

**Proyecto (repo):**
- `.claude/` tiene 7 reglas, 3 skills y 4 agentes.
- No hay `.claude/settings.json` de proyecto ni `.mcp.json`.

**Cowork (sesión de Elsa):**
- **Diseño y lienzo:** lienzo de diseño (artifacts), visor de artifacts con medición de texto cortado, skills de Figma (sin conexión a Figma) y el plugin de diseño (`accessibility-review`, `design-critique`, `design-system`, `ux-copy`).
- **Navegador:** Claude in Chrome y Playwright en la nube.
- **Conectores:** Vercel y Supabase.

## 1. Diseño

| Capacidad | Estado | Implementación existente | Compatibilidad | Recomendación | Costo | Seguridad | Prioridad |
|---|---|---|---|---|---|---|---|
| Diseño de interfaz | Instalado | Lienzo de mockups (22 + 8 nuevos), `cartera.css`, plugin `frontend-design`, `ui-ux-pro-max` y 9 skills de estética de usuario | ⚠️ Las skills de estética proponen lenguajes propios (brutalista, «gpt-taste», minimalista, GSAP) que **compiten** con el de CARTERA+ | Mantener el lienzo como única fuente. En `.claude/settings.json` del proyecto, apagar `frontend-design` y `ui-ux-pro-max`. Agregar una regla: las skills de estética del usuario no se usan en CARTERA+ sin aprobación | 0 | Bajo | **P0** |
| Integración con Figma | Disponible (Cowork) | Las skills de Figma existen, pero no hay conexión ni archivo de Figma del producto | La fuente de diseño es el lienzo, no Figma | No aplica hoy. Si Memo o David quieren Figma, se conecta en Cowork; no se instala nada en el repo | 0 | Medio: daría acceso a la cuenta de Figma | P3 |
| Tokens de diseño | Instalado (parcial) | `cartera.css` → `scripts/design/portar-mockup.mjs` → `mockup-v2.css`; `tokens.css`; `mobile.css` | Propio y funciona | Extender el generador propio en M3 (escalas de tipo, espacio, radio y estados). No sumar Style Dictionary | 0 | — | P1 |
| Documentación de componentes | Instalado (parcial) | `/dev/ui` (catálogo del kit web anterior: controles, estados, gráficos, movimiento) y `docs/experience-2.0/02` | `/dev/ui` no muestra el kit v2 | EXTEND: una sección v2 en `/dev/ui`, que sirve de vitrina y de página de capturas. Sin Storybook | 0 | Ruta solo de desarrollo | P2 |
| Apple Human Interface Guidelines | Falta (como herramienta) | Las reglas citan Apple como referencia | La app es un WebView: aplica lo que el WebView respeta (áreas seguras, 44 pt, texto dinámico, movimiento reducido) | Un documento breve en `docs/experience-2.0/` con los puntos de HIG que aplican a CARTERA+. No hace falta herramienta | 0 | — | P2 |

## 2. Interacción

| Capacidad | Estado | Implementación existente | Compatibilidad | Recomendación | Costo | Seguridad | Prioridad |
|---|---|---|---|---|---|---|---|
| Animación | Instalado | Las 7 animaciones CSS del mockup, `--spring` y `@number-flow/react`. `motion` 12 está instalado sin uso | ✔ | Conservar CSS y `@number-flow` como base. **`motion` se queda** (catálogo del paso 9), solo para gestos o transiciones de diseño que CSS no resuelve | 0 | — | P2 |
| Primitivas accesibles | Instalado | `radix-ui` (3 usos), `HojaV2` (`inert`, foco), primitivas de `components/ui` | ✔ | Conservar. Lo nuevo usa `HojaV2` y Radix, no otra librería | 0 | — | — |
| Tooltips y popovers | Instalado | `@floating-ui/react` en `tooltip-layer`, `help-tip`, `fields` y gráficos; `ayuda-v2` | ✔ | Unificar en un «?» v2 accesible por toque y teclado (M8) | 0 | — | P2 |
| Formularios | Instalado | Acciones de servidor de React 19, `MoneyField`, `DateField`, `parseMonto`, `fecha-natural`; hojas v2 | ✔ | Conservar. Sin react-hook-form | 0 | — | — |
| Validación | Instalado | `zod` en servidor, guarda de duplicados, validación en las hojas | ✔ | Conservar. Validación en línea v2 en M6 | 0 | — | — |
| Interacción móvil | Instalado | Capacitor: teclado, áreas seguras, biometría, botón atrás de Android, push, login social | ✔ | Conservar | 0 | — | — |
| Háptica nativa | Instalado | `@capacitor/haptics` y el puente `src/lib/capacitor/haptica.ts` (vibra con el «ok» del servidor) | ✔ | Conservar. Sumar a cada acción que mueve dinero en las etapas M6–M7 | 0 | — | — |

## 3. Calidad

| Capacidad | Estado | Implementación existente | Compatibilidad | Recomendación | Costo | Seguridad | Prioridad |
|---|---|---|---|---|---|---|---|
| Automatización de navegador | Instalado | Playwright (repo, plugin y nube), Chrome DevTools MCP, Claude in Chrome | ✔ | Conservar. Playwright es el estándar del repo | 0 | Nunca contra producción | — |
| Playwright | Instalado | `@playwright/test` 1.66: `playwright.config.ts`, `playwright.a11y.config.ts`, E2E smoke, nav-v2 y a11y | ✔ | Agregar el escritorio v2 (`WEB_V2`) a nav-v2 | 0 | — | P1 |
| Regresión visual | Instalado (sin cubrir v2) | `scripts/qa/` (snap, diff, aprobado, píxeles), 4 shards en CI, `qa/visual-aprobado.json` | ⚠️ Compila sin las banderas v2 (E-01) | Un carril v2 con las mismas herramientas (B-02) | Minutos de CI | — | **P0** |
| Pruebas de accesibilidad | Instalado (sin cubrir v2) | `@axe-core/playwright` 4.14 en 27 specs; skill `a11y-debugging`; `design:accessibility-review` en Cowork | ⚠️ Audita el kit anterior. Las etiquetas WCAG 2.2 no están activadas | Pasar axe a v2 con las etiquetas `wcag22aa` (B-02) | 0 | — | **P0** |
| Lighthouse y Core Web Vitals | Disponible (parcial) | Chrome DevTools MCP (trazas de rendimiento, skill `debug-optimize-lcp`); Sentry con `tracesSampleRate: 0.1` mide vitals reales si hay DSN | Falta Lighthouse CI y no está verificado si hay DSN en producción | Primero, mediciones de laboratorio con DevTools MCP. En M8, `@lhci/cli` (gratis, dependencia de desarrollo, con aprobación) | 0 | Sentry es externo: hoy `sendDefaultPii: false`, sin montos | P1 |
| Vitrina de componentes | Instalado (parcial) | `/dev/ui` | Ver «Documentación de componentes» | Extender con v2 | 0 | — | P2 |
| Pruebas unitarias | Instalado | Vitest 4 (530 archivos, 7.985 pruebas), cobertura v8, guardas de clases y de cableado | ✔ | Conservar | 0 | — | — |
| Pruebas de integración | Instalado | `tests/rls` (Supabase local en CI), job de migraciones en base nueva, evals del Asesor | ✔ | Conservar | 0 | — | — |
| Pruebas móviles | Instalado (parcial) | Job «iOS shell» (simulador en una Mac de GitHub), TestFlight, Android shell; capturas de 390 px | Falta automatizar en dispositivo y un guion manual | Primero un guion manual con VoiceOver, TalkBack y fuente al 130 % (E-19). Maestro queda opcional | 0 | — | P2 |

## 4. Inteligencia de producto

| Capacidad | Estado | Implementación existente | Compatibilidad | Recomendación | Costo | Seguridad | Prioridad |
|---|---|---|---|---|---|---|---|
| Analítica que cuida la privacidad | Instalado | `product_events` propio, **sin contenido**: `dia_activo`, `aviso_*`, `push_*`; `src/lib/product-events`; guía `docs/metricas-de-producto.md` | ✔ Cumple la directiva: nada sale a terceros | Conservar. Sumar los eventos mínimos para la métrica norte (acciones que mueven el plan) en M2. Sin PostHog ni similares | 0 | Sin datos sensibles | P1 |
| Análisis de embudo | Disponible | Las consultas SQL de `metricas-de-producto.md`, más `transactions.origin` y `budget_items` | ✔ | Vistas SQL internas y un tablero privado (artifact) en M2 | 0 | Solo lectura y agregados | P1 |
| Retención por cohorte | Disponible | Las mismas fuentes (`dia_activo` por `local_day`) | ✔ | Igual que el embudo | 0 | Agregados | P1 |
| Pruebas de usabilidad | Falta | — | — | Sesiones moderadas con 5 personas y tareas guionadas (registrar, ajustar sobre, meta) en M5. Sin herramienta | Tiempo | Consentimiento; no grabar datos reales | P2 |

## 5. Riesgos y conflictos encontrados

1. **Estéticas que compiten (P0).** Las skills de usuario y `ui-ux-pro-max` / `frontend-design` empujan otros lenguajes visuales. Alguien que pida «mejorá esta pantalla» puede activarlas y salir del sistema de CARTERA+. Es justo lo que la directiva prohíbe («sistemas de diseño en competencia»).
2. **`superpowers` y `vercel` inyectan instrucciones al iniciar.** Las reglas del repo mandan, pero conviene dejarlo escrito en la gobernanza.
3. **Supabase de claude.ai conectado con «auto mode».** Memo decidió que queda activo. Riesgo registrado en `ESTADO.md`.
4. **La clave de Context7** está en texto plano en la configuración de usuario (`~/.claude.json`). No está en el repo y no hay que copiarla nunca a él.
5. **`magic` no conecta y el Instagram de claude.ai pide autenticación.** Son avisos de `/doctor` sin impacto en CARTERA+.

## 6. Acciones propuestas (ninguna ejecutada)

| # | Acción | Tipo | Prioridad |
|---|---|---|---|
| H-01 | Crear `.claude/settings.json` del proyecto: apagar `frontend-design` y `ui-ux-pro-max` solo en este repo | Configuración del repo | P0 |
| H-02 | Agregar a la regla de gobernanza que las skills de estética del usuario no se usan en CARTERA+ sin aprobación, y que las reglas del repo mandan sobre lo que inyectan los plugins | Documentación | P0 |
| H-03 | Encender en el proyecto `pr-review-toolkit` (revisores de pruebas y fallas silenciosas) y `typescript-lsp`. Son plugins ya instalados | Configuración del repo | P2 |
| H-04 | Carril v2 de capturas y axe con `wcag22aa` (ya es B-02) | CI | P0, en M2 |
| H-05 | Medir los Core Web Vitals de laboratorio con DevTools MCP; Lighthouse CI en M8 | Medición | P1 |
| H-06 | Sección v2 en `/dev/ui` como vitrina y página de capturas | Código (M3) | P2 |
| H-07 | Documento breve de HIG aplicado a CARTERA+ | Documentación | P2 |
| H-08 | Eventos de la métrica norte y vistas de embudo y cohorte, internas | Código y SQL (M2) | P1 |

## 7. Catálogo del paso 9: verificación (25-dic)

El catálogo de Memo no es una orden de instalar todo. Para cada capacidad se indica con qué ya se cuenta y qué falta.

| Herramienta | ¿La tenemos? | Dónde y cómo | Qué falta | Costo | Seguridad | Propuesta |
|---|---|---|---|---|---|---|
| **Frontend Design** | ✅ Sí | Lienzo de mockups (Cowork) y plugin de diseño (crítica, sistema, accesibilidad, escritura). El plugin `frontend-design` de Claude Code está instalado y **apagado en este repo** (H-01) | — | 0 | — | Diseñar en el lienzo. El plugin se puede volver a encender con la regla de estética si Memo lo pide |
| **Figma** | ◐ Disponible | Skills de Figma en Cowork, sin conexión a una cuenta ni archivo del producto | Conectar la cuenta de Figma (Memo, en Cowork) | Plan de Figma | Acceso a la cuenta de Figma | Conectar solo si se va a usar para documentar o compartir con externos |
| **Motion** | ✅ Instalado | `motion` 12 en `package.json` (sin uso todavía); CSS y `@number-flow` en uso | — | 0 | — | Usar según la regla de herramientas |
| **Radix UI** | ✅ Instalado | `radix-ui` 1.8 | — | 0 | — | Base de las primitivas |
| **shadcn/ui** | ✅ Inicializado | `components.json` (new-york, RSC, `iconLibrary: lucide`), `tokens-shadcn.css`, `cva`, `tailwind-merge`, `clsx`, 14 primitivas en `components/ui` | — | 0 | — | Partir de shadcn, adaptado a `mk-` en `/m` |
| **Lucide** | ✅ Instalado | `lucide-react` 1.88, la librería de íconos de `components.json` (sin uso todavía; v2 usa SVG de trazo propio) | Igualar trazo y tamaño a `cartera.css` | 0 | — | Íconos nuevos desde Lucide. **Quitar `@tabler/icons-react`** (sin uso, duplica) |
| **React Hook Form** | ✖ No | Hoy: acciones de servidor de React 19, `MoneyField` y estado controlado | El paquete (~10 kB gzip) | 0 | Bajo | Evaluar en M6 para la carga por lotes y los formularios largos. No antes |
| **Zod** | ✅ Instalado | `zod` 4.6 en las acciones de servidor | — | 0 | — | Reutilizar los mismos esquemas en el cliente si entra RHF |
| **Playwright** | ✅ Instalado | `@playwright/test` 1.66, plugin y MCP | Cubrir v2 y escritorio | 0 | — | B-02 en M2 |
| **Axe** | ✅ Instalado | `@axe-core/playwright` 4.14 en 27 specs | Etiquetas `wcag22aa` y cobertura v2 | 0 | — | B-02 en M2 |
| **Storybook** | ✖ No | `/dev/ui` cumple el papel de catálogo (kit web anterior) | Una vitrina v2 | Dependencias pesadas y minutos de CI | Bajo | Primero extender `/dev/ui` con v2 (H-06). Storybook solo si `/dev/ui` no alcanza |
| **Lighthouse** | ◐ Disponible | Chrome DevTools MCP ya integra auditorías Lighthouse (laboratorio) | Lighthouse CI automatizado | 0 (`@lhci/cli` es gratis) | Bajo | Medir la línea base ahora con el MCP; `@lhci/cli` en CI en M8, con aprobación |
| **Maestro** | ✖ No | Xcode y Android Studio están en el Mac; los simuladores sirven. Falta el entorno de ejecución de Java | La CLI de Maestro y Java | 0 (CLI abierta) | Bajo; corre en local | M8, después del guion manual en dispositivo (E-19) |
| **PostHog** | ✖ No | `product_events` propio y sin contenido cubre activación, días activos, avisos y push; las consultas están en `metricas-de-producto.md` | Embudos y paneles visuales | Plan gratuito con tope de eventos; luego pago | **Alto si se usa mal:** la grabación de sesiones y el autocapture capturarían montos, en contra de la directiva | No por ahora. Si se aprueba: sin autocapture ni grabación de sesiones, con lista blanca de eventos y sin propiedades financieras, y con la política de privacidad y las etiquetas de App Store actualizadas antes |

**Resumen:**
- Contamos con 9 de 14: Frontend Design, Motion, Radix, shadcn, Lucide, Zod, Playwright y Axe, más Lighthouse vía el MCP.
- Faltan 4 que requieren aprobación para instalarse: React Hook Form, Storybook, Maestro y PostHog.
- Figma está disponible, pero sin conectar.
- Ninguna de las que faltan se necesita antes de M6.

## 8. Decisiones del 25-dic (cadena mínima)

| Herramienta | Decisión |
|---|---|
| `@tabler/icons-react` | **Quitado** (D-1) |
| `@lhci/cli` 0.18.0 | **Instalado** (D-2) |
| React Hook Form, Storybook, Maestro, PostHog y Figma | No se instalan. Quedan con disparadores en la regla de gobernanza, sección «Alerta de herramientas opcionales» |

Detalle de `@lhci/cli`:
- `lighthouserc.json` mide `/`, `/m/login` y `/faqs` con 3 corridas en emulación móvil.
- Avisa si LCP pasa de 2,5 s, CLS de 0,1 o TBT de 200 ms, o si la accesibilidad baja de 0,95.
- Las pantallas con sesión se suman al carril de CI con datos sintéticos (B-02).

### Línea base de rendimiento (25-dic, local)

Condiciones de la medición:
- `npm run perf:lighthouse` sobre `next build` + `next start`, sin variables de entorno y sin datos.
- Emulación móvil de Lighthouse, mediana de 3 corridas.

| Ruta | Rendimiento | Accesibilidad | LCP | CLS | TBT | Hallazgos de accesibilidad |
|---|---|---|---|---|---|---|
| `/` (landing) | 0,74 | 0,96 | 1,36 s | 0,000 | **1.418 ms** ⚠️ | `color-contrast` |
| `/faqs` | 0,98 | 0,95 | 1,36 s | 0,002 | 149 ms | `color-contrast` |
| `/m/login` | 0,98 | **0,88** ⚠️ | 1,36 s | 0,000 | 161 ms | `color-contrast`, `landmark-one-main`, `meta-viewport` |

Lectura:
- **Landing:** el TBT de 1,4 s, muy por encima de los 200 ms, apunta a la escena 3D (`three`) y a la animación de la landing. Es un riesgo directo de INP alto.
- **`/m/login`:**
  - falta un `<main>`;
  - el viewport bloquea el zoom (`maximumScale: 1`, `userScalable: false` en `m/layout.tsx`). Es una decisión documentada para evitar el «zoom pegado» del WebView de iOS, pero choca con WCAG 1.4.4 (cambiar el tamaño del texto) y necesita una decisión de Memo en M8;
  - hay textos con contraste insuficiente.

Los tres hallazgos ya existían. Van al backlog (M8, y el de contraste a M4) y no se tocaron.
