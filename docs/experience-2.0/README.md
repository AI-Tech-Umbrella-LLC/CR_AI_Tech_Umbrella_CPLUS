# CARTERA+ Experience 2.0 — documentación

Programa de evolución de producto: **conservar, refinar, elevar**. No es un rediseño desde cero. Los 22 mockups aprobados (`docs/cartera-plus-redesign/mockups/`, decisión 20 del repo y 70 en los documentos del proyecto) siguen siendo la especificación visual.

| Archivo | Qué es |
|---|---|
| `00-contexto-producto.md` | Producto, historia y las cinco generaciones de diseño. |
| `01-auditoria-experiencia-actual.md` | Auditoría de la experiencia actual, por dimensión, con evidencia. |
| `02-inventario-componentes.md` | Componentes existentes: kit v2, kit móvil anterior, web anterior y marketing. |
| `03-inventario-funcionalidades.md` | Funcionalidades por núcleo y dónde viven. |
| `04-matriz-paridad-web-movil.md` | Paridad funcional y visual entre web de escritorio, iOS y Android. |
| `05-analisis-de-brechas.md` | Brechas una por una, con su clase, la mejora mínima eficaz, el riesgo y la validación. |
| `06-backlog-priorizado.md` | Backlog ordenado por valor sobre riesgo, en etapas. |
| `07-metodologia-stage-gate.md` | Etapas M0–M9 con su gate de salida. |
| `08-marco-neuroux.md` | Principios de comportamiento aplicados a CARTERA+, con sus límites éticos. |
| `09-escritura-ux.md` | Ejemplos de escritura de interfaz (la regla está en `.claude/rules/escritura-ux.md`). |
| `10-sistema-de-diseno-actual.md` | Tokens reales hoy, lo que falta tokenizar y las diferencias entre kits. |
| `11-movimiento.md` | Vocabulario de movimiento, tiempos y háptica. |
| `12-retencion-etica.md` | Métrica norte, métricas de apoyo y privacidad. |
| `13-directiva-maestra.md` | Texto original de la directiva maestra (25-dic) y dónde quedó cada sección. |
| `14-auditoria-herramientas.md` | Plugins, skills, MCP, hooks, dependencias y herramientas de prueba; qué reutilizar y qué falta. |
| `17-mapas-de-viaje-emocional.md` | Los 12 flujos principales en 16 dimensiones: intención, emoción, ansiedad, fricción, mejoras mínimas, momentos distintivos, accesibilidad, escritorio, móvil y validación. |
| `18-propuestas-evolucion-visual.md` | Tres evoluciones visuales (A, B y C) comparadas en 16 aspectos y la dirección elegida: C sin serif, con vidrio líquido. Prototipos en `prototipos/m4/`. |
| `19-sistema-de-diseno-2-0.md` | M5 · paso 14: inventario real del sistema de diseño, tokens semánticos, reglas de materiales, componentes que se refinan y que se agregan, nativo, vitrina, validación y plan por PR. |
| `21-movimiento-firma.md` | M5 · paso 15: inventario del movimiento, hallazgos, tokens `--mov-*` por interacción, háptica, medición de rendimiento, vitrina de movimiento y plan por PR. |
| `22-arquitectura-y-navegacion.md` | M6 · paso 16: modelo de navegación actual, mapa completo, inventario de derechos por plan, matriz de descubribilidad, hallazgos, clasificación y mejoras mínimas por PR. |
| `23-capa-nativa.md` | Decisión de Memo (28-dic): una sola base de pantallas y una capa nativa por teléfono. Apple Pay con «Conectar mi Wallet» (App Intent y verificación), el correo como respaldo, FinanceKit fuera de alcance en Costa Rica, el contrato único del registro y el orden de trabajo. |
| `24-portar-administrar.md` | M6, pasos siguientes (aprobado por Memo el 30-dic): inventario de lo que queda en «Administrar» por pantalla, cómo se porta sin reescribir, cinco olas con su validación y el criterio para retirar el kit anterior. |
| `20-componentes-sistema-2-0.md` | M5 · paso 14: tokens, materiales y los diez componentes nuevos con sus variantes, estados, reglas de uso y accesibilidad; la vitrina `/m/dev/sistema` y cómo se valida. |
| `16-control-de-calidad.md` | Qué hace cumplir cada control automático (hooks, scripts y CI), cómo se probó y qué no garantiza; hallazgos de la línea base. |
| `15-ecosistema-de-skills.md` | Las 12 skills `cartera-*` y los 7 revisores: para qué sirve cada uno, cuándo es obligatorio, los comandos y la prueba de invocación. |
| `ESTADO.md` | **Estado vivo del programa.** Lo primero que se lee. |
| `CHANGELOG.md` | Cambios del programa. |

**Corte:** `main` @ `21a9fb8c` (25-dic-2026), igual a producción (`dpl_4qbhaRNFz1Lp31RSoZaBwKZRPAVj`). La auditoría es de solo lectura: no se cambió la aplicación.

**Marcas:**
- **[V]** verificado (código, capturas de CI, git, mediciones).
- **[S]** supuesto o inferencia.
- **[F]** falta evidencia.

**Fuentes de evidencia:**
1. Capturas de CI de `main` (corrida 51749652941). Son 204 imágenes: 38 rutas a 390, 768 y 1280 px, en claro y oscuro, con la cuenta demo sintética sembrada en un Supabase local y el reloj congelado. **Ojo:** se compilan sin `NEXT_PUBLIC_M_SHELL_V2` ni `NEXT_PUBLIC_WEB_V2`, así que muestran el kit anterior, no la interfaz v2 que ve producción (brecha E-01).
2. Los mockups v2 y los mockups nuevos del lienzo (Configurar, asistente, perfil, plan, paywall, alta, restablecer, acceso de escritorio), revisados en un visor real con medición de texto cortado.
3. Código del worktree `experience-2.0`.
4. Línea base: formato, lint, tipos, 7.985 pruebas, build y peso por ruta.
5. Documentos del rediseño (`docs/cartera-plus-redesign/`).

## Gobernanza

- Las reglas permanentes están en `.claude/rules/`, las skills en `.claude/skills/` y los revisores en `.claude/agents/`.
- `CLAUDE.md` las enlaza y obliga a recuperar el contexto antes de implementar.
