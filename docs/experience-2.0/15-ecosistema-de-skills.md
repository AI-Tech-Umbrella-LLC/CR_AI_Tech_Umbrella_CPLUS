# 15 · Ecosistema de skills y revisores de CARTERA+

Doce skills propias y siete revisores independientes dan a cada tarea de Experience 2.0 el mismo estándar, sin depender de la memoria de una conversación. Este documento es el índice. Cada skill trae su detalle; las reglas siguen en `.claude/rules/`.

## 1. Cómo se usan

- **Selección automática.** Claude carga una skill cuando la tarea coincide con su descripción.
- **Invocación explícita.** Se escribe `/nombre-de-la-skill` en Claude Code, seguido del pedido. Por ejemplo: `/cartera-anti-slop revisá el diff de esta rama`.
- **Obligatorias por tipo de tarea.** Están en la tabla «Skills y revisores obligatorios» de `.claude/rules/00-gobernanza-experience-2.md`, que se carga en cada sesión.
- **Revisores.** Se piden en lenguaje natural («pedile al agente `revisor-neuroux`…») o con `/agents`. Son independientes: solo leen y reportan, no editan.
- **Ver lo disponible.** `/skills` y `/agents` dentro de Claude Code, abierto en la carpeta del repo.

## 2. Skills

| Skill | Para qué | Documento de apoyo | Comando |
|---|---|---|---|
| `cartera-neuroux` | Bajar la carga cognitiva y hacer visible el avance, con ética | `principios.md` | `/cartera-neuroux` |
| `cartera-design` | Diseñar o refinar en el lienzo con `cartera.css` antes del código | `checklist-diseno.md` | `/cartera-design` |
| `cartera-motion` | Movimiento con propósito, resortes, movimiento reducido y háptica | `vocabulario.md` | `/cartera-motion` |
| `cartera-anti-slop` | Detectar y corregir patrones de IA genérica | `catalogo.md` | `/cartera-anti-slop` |
| `cartera-financial-ux` | Cifras exactas y claras: real, estimado o proyectado, y la moneda | `patrones-cifras.md` | `/cartera-financial-ux` |
| `cartera-data-entry` | Formularios y carga con el mínimo esfuerzo y cero errores | `checklist-formularios.md` | `/cartera-data-entry` |
| `cartera-cross-platform` | Paridad entre web, iOS y Android | `matriz-verificacion.md` | `/cartera-cross-platform` |
| `cartera-ux-writing` | Texto con voseo, criterio y precisión | `glosario.md` | `/cartera-ux-writing` |
| `cartera-accessibility` | WCAG 2.2 AA como piso | `wcag22-checklist.md` | `/cartera-accessibility` |
| `cartera-visual-qa` | Evidencia visual con datos sintéticos | `scripts.md` | `/cartera-visual-qa` |
| `cartera-retention` | Retención ética y métricas sin datos sensibles | `eventos-y-metricas.md` | `/cartera-retention` |
| `cartera-premium-polish` | La pasada final de oficio | `lista-de-pulido.md` | `/cartera-premium-polish` |

Cada `SKILL.md` define:
- propósito;
- cuándo usarla;
- entradas necesarias;
- estándares de referencia;
- principios basados en evidencia;
- flujo de trabajo;
- patrones prohibidos;
- criterios de aceptación;
- validación requerida;
- un ejemplo;
- el entregable.

Las tres skills de proceso que ya existían se conservaron y se conectaron:

| Skill | Rol | Cambio |
|---|---|---|
| `exp2-recuperar-contexto` | Contexto | Ahora pide identificar las skills obligatorias y listarlas en la propuesta |
| `exp2-pantalla-v2` | Implementación v2 | Sin cambios |
| `exp2-gate` | Gate | Ahora incluye diseño, rendimiento, NeuroUX y la lista de skills usadas |

## 3. Revisores (agentes)

| Rol | Agente | Origen | Skills que aplica |
|---|---|---|---|
| Diseño principal de producto | `disenador-principal` | Nuevo | `cartera-design`, `cartera-premium-polish` |
| NeuroUX | `revisor-neuroux` | Nuevo | `cartera-neuroux`, `cartera-retention` |
| Anti-AI-slop | `revisor-anti-slop` | Ampliado | `cartera-anti-slop` |
| Accesibilidad | `revisor-accesibilidad` | Ampliado, con los criterios de WCAG 2.2 | `cartera-accessibility` |
| Integridad financiera | `revisor-integridad-financiera` | Ampliado, con multimoneda y casos extremos | `cartera-financial-ux`, `cartera-data-entry` |
| QA multiplataforma | `qa-visual` | Ampliado con la paridad; se conserva el nombre para no romper referencias | `cartera-visual-qa`, `cartera-cross-platform` |
| Rendimiento | `revisor-rendimiento` | Nuevo | Peso por ruta y `npm run perf:lighthouse` |

Cada revisor cierra con un veredicto explícito. Un hallazgo crítico bloquea el gate.

## 4. Qué no hace este ecosistema

- No reemplaza las reglas (`.claude/rules/`) ni `CLAUDE.md`: los cita.
- No habilita las skills estéticas de usuario ni de plugins. Las `cartera-*` mandan sobre cualquier skill con el mismo tema.
- No toca código del producto. Todo vive en `.claude/` y en `docs/`.

## 5. Verificación (25-dic)


Resultados:
- **Formato:** un script validó las 15 skills y los 7 agentes. Revisó que:
  - el nombre coincida con la carpeta o el archivo;
  - la descripción tenga 1.024 caracteres o menos y no use `<` ni `>`;
  - estén las 11 secciones;
  - el documento de apoyo esté enlazado;
  - existan las rutas, skills y agentes citados.

  Resultado: 0 errores.
- **Descubrimiento:** una sesión nueva sin herramientas (`claude -p`, 2.1.358, en el worktree) listó las 12 skills `cartera-*` y los 7 agentes.
- **Invocación explícita:** `/cartera-anti-slop` sobre un texto de prueba.
  - Usó el catálogo y clasificó los hallazgos como nuevos, heredados o legítimos.
  - Detectó el emoji, el tuteo, los «·» encadenados y el tono motivacional.
- **Selección automática:** al pedir el rediseño de la hoja de crear meta, cargó por su cuenta 11 skills según la tabla de gobernanza:
  - `exp2-recuperar-contexto`;
  - las 7 de pantalla;
  - `cartera-financial-ux`;
  - `cartera-data-entry`;
  - `cartera-neuroux`.

  También nombró los 6 revisores que correspondían.
- **Revisor independiente:** `revisor-neuroux` revisó un push de racha a las 21:00.
  - Lo bloqueó por patrón oscuro (racha que castiga, urgencia falsa, sin dato útil).
  - Citó `12-retencion-etica.md` y el horario de silencio de `src/lib/rhythm/engine.ts`.
- **Ninguna prueba modificó archivos:** se corrieron sin Edit, Write ni Bash.
