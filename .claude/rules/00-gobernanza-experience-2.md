# Gobernanza permanente · CARTERA+ Experience 2.0

Se aplica a toda sesión en este repo. El detalle está en `docs/experience-2.0/`, el estado vivo en `docs/experience-2.0/ESTADO.md` y el texto original de la directiva maestra, con su mapa a estas reglas, en `docs/experience-2.0/13-directiva-maestra.md`.

## Antes de tocar nada

1. Recuperar el contexto con la skill `exp2-recuperar-contexto`: estado, decisiones, `git log`, ramas y worktrees.
2. Inspeccionar la implementación existente antes de proponer. Reutilizar componentes, tokens y decisiones que ya están validados.
3. Si falta el contexto, se dice. No se inventa una historia que no está en el repo.

## Continuidad del producto

- CARTERA+ es un producto que existe. Experience 2.0 es evolución, no un rediseño: **conservar, refinar, elevar**.
- Toda intervención se clasifica, y se prefiere el cambio mínimo eficaz. Ningún cambio es mejor que un cambio innecesario.

  | Clase | Significado |
  |---|---|
  | PRESERVE | Ya cumple la calidad pedida. No se cambia. |
  | REFINE | Necesita mejoras menores. |
  | ELEVATE | Sigue siendo la base, pero necesita mejoras importantes. |
  | REBUILD | No llega al objetivo por mejora incremental. Requiere aprobación humana explícita. |
  | EXTEND | Agrega una capacidad complementaria sin reemplazar lo que funciona. |
- Lo que no se hace:
  - refactors sin pedido;
  - componentes duplicados;
  - un segundo sistema de diseño;
  - dependencias redundantes.
- Requieren aprobación humana explícita, de Memo o David:
  - un REBUILD;
  - un cambio de arquitectura grande o que rompe compatibilidad;
  - todo despliegue a producción;
  - toda migración;
  - instalar una dependencia o un servicio externo;
  - `git commit`, `push`, `merge`, `rebase`, `reset`, `branch -d` y `tag`.
- **Zonas protegidas.** No se cambian por una tarea de interfaz:
  - lógica y cálculos financieros (`src/modules/*/engine`, servicios de transacciones vinculadas, `src/lib/market-data`, `parse-monto`, `format`);
  - base y RLS (`supabase/`, `database.types.ts`, `src/lib/household`);
  - autenticación (`src/middleware.ts`, `src/lib/auth`, `src/lib/supabase`, `src/app/auth`);
  - planes y permisos (`src/lib/plan.ts`, `src/lib/planes`);
  - pagos (`src/lib/billing`, webhooks);
  - IA (`src/lib/ai`, con conocimiento de Memo);
  - integraciones (`src/lib/ingestion`, push, Wallet);
  - `mobile-shell/` y `.github/workflows/`.

  Una pantalla se conecta a lo que ya existe; si necesita más, se propone aparte.

## Estándar de diseño (resumen siempre cargado)

El detalle está en las reglas de diseño, movimiento y escritura, que se cargan al tocar interfaz o estilos.

- **Lujo silencioso inteligente.** Apple es la referencia de sofisticación y detalle, Linear de precisión y Things 3 de interacciones que satisfacen. El lenguaje es propio de CARTERA+.
- **Anti-AI-slop.** Nada decorativo que no cumpla una función: rayas, «·» en cadena, flechas, emojis, píldoras de más, tarjetas dentro de tarjetas, gradientes, brillos, cejas en mayúsculas innecesarias ni texto de relleno.
- **Vidrio solo donde corresponde.** Navegación, barras, popovers y controles seleccionados. Nunca sobre cifras ni formularios. En la web se dice «inspirado en», no Liquid Glass nativo.
- **Sin texto cortado.** Se verifica a 320, 390 y 1280 px.
- **Voseo costarricense** en todo lo que la persona lee.
- **Paleta y tokens de la app**, sin valores arbitrarios.

## Herramientas

El catálogo aprobado y su estado están en `docs/experience-2.0/14-auditoria-herramientas.md`.

- **Precedencia.** Las reglas de este repo mandan sobre lo que inyectan los plugins al iniciar (`superpowers`, `vercel`, `semgrep` u otros) y sobre cualquier skill de usuario.
- **Skills de estética de usuario.** Estas no se usan en CARTERA+ sin aprobación de Memo: `gpt-taste`, `industrial-brutalist-ui`, `minimalist-ui`, `high-end-visual-design`, `stitch-design-taste`, `design-taste-frontend*`, `emil-design-eng`, `redesign-existing-projects`, `impeccable`, `image-to-code` e `imagegen-*`. Proponen lenguajes visuales que compiten con el de la app.
- **Plugins de diseño.** `frontend-design` y `ui-ux-pro-max` están apagados en este repo (`.claude/settings.json`). El diseño se hace en el lienzo de mockups.
- **Catálogo de la app:**
  - **Radix UI.** Es la base de las primitivas accesibles.
  - **shadcn/ui** (`components.json`, estilo new-york). Sirve de punto de partida para una primitiva nueva. En `/m` no se pega un componente con clases Tailwind: se adapta a `mk-`/`mkv-` y a los tokens.
  - **Lucide.** Es la librería de íconos configurada, para todo ícono nuevo que el mockup no defina. Trazo y tamaño se igualan a los de `cartera.css`. Tabler no se usa.
  - **Motion.** Solo para gestos o transiciones de diseño que CSS no resuelve, con movimiento reducido respetado.
  - **Zod.** Valida en el servidor.
  - **Playwright y axe.** Pruebas de punta a punta y de accesibilidad.
- **Nada nuevo sin aprobación:** dependencias, plugins y servicios.
- **Lighthouse CI.** `@lhci/cli`, instalado el 25-dic: `npm run perf:lighthouse` con `lighthouserc.json`. Los informes quedan solo en local (`.lighthouseci/`), nunca en almacenamiento público.
- **Alerta de herramientas opcionales** (decisión de Memo del 25-dic). Cuando una tarea cumpla uno de estos disparadores, se le propone a Memo la herramienta, con costo y riesgo, antes de seguir:

  | Herramienta | Disparador |
  |---|---|
  | React Hook Form | Carga por lotes o un formulario de más de 6 campos con validación cruzada |
  | Storybook | `/dev/ui` no alcanza para documentar o probar estados del kit v2 |
  | Maestro | Hay que automatizar un flujo en el simulador (permisos nativos, push, compra, biometría) |
  | PostHog | Un embudo o una retención que los SQL de `product_events` no pueden contestar. Requiere revisión de privacidad |
  | Figma | Hay que compartir diseño con terceros fuera del lienzo |

## Decisiones vigentes que esta gobernanza no anula

- Los 22 mockups y `cartera.css` (`docs/cartera-plus-redesign/mockups/`) son la especificación visual: decisión 20 del repo, la «decisión 70» en los documentos del proyecto. La 2.0 los refina con aprobación; no los reinterpreta por su cuenta.
- Arquitectura de 5 núcleos, «Libre para gastar» como número principal y Acciones como único lugar de las recomendaciones (decisiones 1–4).
- Las decisiones de `docs/cartera-plus-redesign/10-decisions.md` no se reabren. Si cambian, se agrega una fila con fecha y razón. Las del programa 2.0 van con el prefijo `E2-` en ese mismo archivo.

## Metodología stage-gate M0–M9

Definida en `docs/experience-2.0/07-metodologia-stage-gate.md`.

- No se empieza una etapa sin el gate de la anterior cerrado y aprobado.
- Cada gate tiene su lista de verificación con evidencia.
- No se declara terminado lo que no se validó.

## Cumplimiento de calidad (cada implementación aprobada)

1. Recuperar el contexto.
2. Inspeccionar los componentes existentes.
3. Clasificar la intervención.
4. Nombrar el objetivo de la persona.
5. Definir el cambio mínimo eficaz.
6. Usar las skills obligatorias de la tabla de abajo.
7. Preservar lo que funciona.
8. Implementar solo el alcance aprobado.
9. Correr las pruebas.
10. Capturar evidencia visual.
11. Verificar la accesibilidad.
12. Verificar el uso en web y en móvil.
13. Verificar la integridad financiera.
14. Revisar contra la regla anti-slop.
15. Documentar en `docs/experience-2.0/CHANGELOG.md` y `ESTADO.md`.
16. Pedir aprobación.

## Skills y revisores obligatorios

Antes de proponer o implementar, se identifica el tipo de tarea y se cargan **todas** sus skills (con `/nombre` o porque Claude las elige por su descripción). Antes de pedir aprobación, se corren sus revisores. Si una tarea cae en varias filas, se suman.

| Tipo de tarea | Skills obligatorias | Revisores (agentes) |
|---|---|---|
| Pantalla, vista, hoja o componente (nuevo o refinado) | `cartera-design`, `cartera-anti-slop`, `cartera-ux-writing`, `cartera-accessibility`, `cartera-cross-platform`, `cartera-visual-qa`, `cartera-premium-polish` (más `exp2-pantalla-v2` para implementar) | `disenador-principal`, `revisor-anti-slop`, `revisor-accesibilidad`, `qa-visual` |
| Montos, saldos, proyecciones, gráficos o multimoneda | `cartera-financial-ux` | `revisor-integridad-financiera` |
| Formularios, registrar, altas, ediciones o importación | `cartera-data-entry`, `cartera-financial-ux`, `cartera-accessibility` | `revisor-integridad-financiera`, `revisor-accesibilidad` |
| Flujos, onboarding, decisiones o celebraciones | `cartera-neuroux` | `revisor-neuroux` |
| Avisos, push, correos, eventos o métricas | `cartera-retention`, `cartera-neuroux`, `cartera-ux-writing` | `revisor-neuroux` |
| Animación, transición, carga o háptica | `cartera-motion`, `cartera-accessibility` | `revisor-rendimiento`, `revisor-accesibilidad` |
| Texto visible o mensajes del Asesor | `cartera-ux-writing`, `cartera-anti-slop` | `revisor-anti-slop` |
| Dependencia nueva, gráfico pesado, pantalla nueva o consulta nueva | — | `revisor-rendimiento` |
| Cierre de gate con cambios visibles | `exp2-gate`, `cartera-visual-qa`, `cartera-premium-polish` | Todos los que apliquen a lo entregado |

- Las skills `cartera-*` son de este repo y mandan sobre cualquier skill de usuario o de plugin con el mismo tema.
- El informe del gate lista qué skills se usaron y qué dictaminó cada revisor.
- Los revisores solo leen y reportan: no editan.

## Controles automáticos (doc 16)

- **Hooks de Claude Code** (`.claude/settings.json`):
  - niegan lo que cambia producción o salta la protección de `main`, y los secretos;
  - piden confirmación para commits, pushes, merges, dependencias, líneas base visuales, archivos protegidos y escrituras por MCP en servicios externos;
  - revisan cada edición;
  - no dejan cerrar una tarea con tipos, lint o controles en rojo.
- **`npm run calidad`:** texto visible, tokens e información sensible sobre las líneas que agrega el cambio. Lo heredado no bloquea.
- **CI:** los mismos controles sobre el diff del PR, los casos dorados financieros, el simulador, axe con WCAG 2.2 AA, el chequeo responsivo y las guardas de proceso.
- Un control no se apaga, no se salta (`--no-verify`, `--admin`) ni se «actualiza para que pase». Si un control está mal, se corrige el control, con aprobación.

La skill `exp2-gate` arma el informe. Ningún defecto crítico de seguridad, privacidad, integridad financiera o accesibilidad pasa un gate.

## Memoria del proyecto

- El contexto vive en el repo, no en una conversación. Al cerrar una sesión de trabajo se actualizan `docs/experience-2.0/ESTADO.md` y el changelog.
- No se duplica documentación que sigue válida: se enlaza.
