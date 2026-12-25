---
name: exp2-gate
description: Arma la verificación de un gate de CARTERA+ Experience 2.0 (M0–M9; M1 = gobernanza de IA) o de una implementación aprobada, con evidencia por punto. Usala antes de pedir aprobación, antes de pasar de etapa y antes de llevar algo a main.
---

# Gate de calidad

No se declara cumplido un punto sin evidencia. Si un punto no se pudo validar, se dice así, con el motivo.

## 1. Lista del gate

Copiar la lista de la etapa desde `docs/experience-2.0/07-metodologia-stage-gate.md`. Para cada punto:

- estado: ✅, ⚠️ (con salvedad) o ❌;
- evidencia: comando y resultado, archivo, captura o enlace;
- quién lo validó: prueba, agente o persona.

## 2. Verificaciones comunes de cada implementación

| Área | Cómo se verifica |
|---|---|
| Pruebas | `format:check`, `lint` (0 errores), `typecheck`, `vitest`, `build` y su código de salida (nunca el texto). |
| Controles automáticos | `npm run calidad` en 0 bloqueos y los checks del PR en verde. Doc `16` |
| Peso y rendimiento | `node scripts/ci/presupuesto-peso.mjs`, sin topes subidos sin razón. `npm run perf:lighthouse` contra la línea base. Agente `revisor-rendimiento`. |
| Diseño | Agente `disenador-principal` (skills `cartera-design` y `cartera-premium-polish`). |
| Visual | Skill `cartera-visual-qa`. Capturas a 320, 390 y 1280 px, claro y oscuro. Lado a lado con el mockup si existe. Sin texto cortado. |
| Accesibilidad | Agente `revisor-accesibilidad`, axe en CI, teclado y movimiento reducido. |
| Web y móvil | Skill `cartera-cross-platform` y agente `qa-visual`. La función se puede hacer en las dos. Matriz `04` al día. |
| Integridad financiera | Agente `revisor-integridad-financiera`. No toca zonas protegidas, o lo justifica con aprobación. |
| Anti-slop y escritura | Agente `revisor-anti-slop` (skills `cartera-anti-slop` y `cartera-ux-writing`). |
| NeuroUX y retención | Agente `revisor-neuroux`, si cambia un flujo, un aviso o un evento. |
| Skills | Lista de las skills `cartera-*` usadas según la tabla de la regla de gobernanza. |
| Documentación | `CHANGELOG.md`, `ESTADO.md` y la decisión `E2-` si hubo. |

## 3. Bloqueos

Un defecto crítico de seguridad, privacidad, integridad financiera o accesibilidad **frena el gate**. Se informa y no se pide aprobación de paso.

## 4. Informe a Memo

En español, gerencial y breve:

- tabla de puntos;
- lo que falta;
- riesgos;
- la pregunta de aprobación.

Después se actualizan `ESTADO.md` y el changelog.
