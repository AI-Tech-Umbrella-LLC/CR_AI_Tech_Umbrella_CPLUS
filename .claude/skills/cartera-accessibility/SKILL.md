---
name: cartera-accessibility
description: Audita y corrige la accesibilidad de pantallas, componentes y flujos de CARTERA+ contra WCAG 2.2 AA y las reglas de la casa (semántica, teclado, foco, contraste, objetivos, movimiento reducido, texto grande, lector de pantalla). Usala en cualquier cambio de interfaz y antes de cada gate.
---

# CARTERA+ · Accesibilidad

## Propósito

Que cualquier persona pueda usar CARTERA+ con teclado, lector de pantalla, texto grande o sin movimiento, en web y en móvil, con WCAG 2.2 AA como piso.

## Cuándo usarla

- Cualquier componente, pantalla u hoja nueva o cambiada.
- Gráficos explorables y gestos (arrastrar).
- Antes de cerrar un gate.

## Entradas necesarias

1. Los archivos tocados y la ruta en la que se ven.
2. Las capturas en claro y en oscuro.
3. Los spec de `tests/a11y/` que cubren esa ruta.

## Estándares de referencia

- `.claude/rules/accesibilidad-rendimiento-paridad.md`.
- `wcag22-checklist.md`, en esta carpeta.
- Los tokens con su contraste medido (`src/styles/tokens.css`, `cartera.css`).

## Principios

- Semántica real antes que ARIA.
- Nada esencial solo con color, solo en hover ni solo con un gesto.
- Foco visible y no tapado.
- Medir, no suponer.

## Flujo de trabajo

1. **Revisar el código:**
   - controles reales (`button`, `a`, `label`);
   - un solo `<main>` por pantalla;
   - nombres accesibles;
   - `inert` y `aria-hidden` en las hojas cerradas;
   - ningún control dentro de otro.
2. **Revisar el teclado:**
   - Tab en orden;
   - el foco no queda tapado por la barra ni por las hojas (2.4.11);
   - Escape cierra.
3. **Medir el contraste** de cada color nuevo: 4,5:1 en texto, 3:1 en texto grande y en elementos gráficos (1.4.11).
4. **Objetivos de 44 px o más** (la casa) y alternativa a arrastrar en los gráficos (2.5.7).
5. **Movimiento y texto:**
   - movimiento reducido;
   - fuente al 130 % sin cortes;
   - reflujo a 320 px (1.4.10).
6. **Correr axe** con las etiquetas `wcag2a`, `wcag2aa`, `wcag21aa` y `wcag22aa` en el spec de la ruta.
7. **Prueba manual con lector de pantalla** cuando cambia un flujo: VoiceOver en iOS y en Mac, TalkBack en Android.
8. **Pedir la revisión del agente `revisor-accesibilidad`.**

## Patrones prohibidos

- `onClick` en un `div` o un `span`.
- Íconos sin nombre accesible.
- `outline: none` sin un reemplazo.
- Placeholders en lugar de `label`.
- Bloquear el zoom sin una decisión aprobada. Hoy está bloqueado en `/m` y queda pendiente para M8.
- Información que solo existe dentro de una animación.

## Criterios de aceptación

- axe sin violaciones críticas ni serias en la ruta.
- Teclado completo.
- Contraste medido.
- Ningún hallazgo crítico del agente.

## Validación requerida

- El spec de axe de la ruta.
- Lighthouse, con la categoría de accesibilidad en 0,95 o más (`npm run perf:lighthouse`).
- El agente `revisor-accesibilidad`.

## Ejemplo

> **Hallazgo de la línea base:** `/m/login`.
>
> - **`landmark-one-main`:** falta `<main>`. Se corrige envolviendo el contenido en `<main>`.
> - **`meta-viewport`:** `userScalable: false`. Queda como decisión para M8, porque el bloqueo evita el zoom pegado del WebView de iOS.
> - **`color-contrast`:** hay un texto secundario con poco contraste. Se mide y se ajusta al token.

## Entregable

Una tabla de hallazgos con el criterio WCAG, la ubicación, la gravedad, la corrección y la evidencia (axe o captura).
