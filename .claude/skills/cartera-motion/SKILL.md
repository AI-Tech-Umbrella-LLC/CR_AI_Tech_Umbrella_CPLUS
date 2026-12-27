---
name: cartera-motion
description: Diseña o revisa animaciones, transiciones, microinteracciones y háptica de CARTERA+ con los tokens --mov-* del movimiento firma (doc 21), resortes, movimiento reducido y sin saltos de diseño. Usala al agregar o cambiar cualquier movimiento, esqueleto de carga o respuesta táctil.
---

# CARTERA+ · Movimiento

## Propósito

Que el movimiento explique qué pasó (causa y efecto), responda al instante y nunca demore ni distraiga.

## Cuándo usarla

- Cualquier animación, transición de vista u hoja, cifra que rueda o gráfico que se dibuja.
- Esqueletos y estados de carga.
- La respuesta háptica en iOS y Android.
- La revisión de un PR que toca `@keyframes`, `transition`, `motion`, `movimiento-v2.css` o `haptica.ts`.

## Entradas necesarias

1. Qué cambio de estado tiene que comunicar el movimiento.
2. El elemento afectado y su estado inicial y final.
3. La plataforma: web, iOS o Android (para la háptica).

## Estándares de referencia

- `.claude/rules/movimiento-e-interaccion.md`.
- `docs/experience-2.0/21-movimiento-firma.md`: el sistema vigente (tokens, háptica, excepciones y medición). El doc 11 queda como inventario del mockup.
- `vocabulario.md`, en esta carpeta: los tokens `--mov-*` y las animaciones con nombre.
- Las curvas `--ease`, `--push` y `--spring` y los tokens, en `tokens-semanticos.css` (generado a `tokens-semanticos-v2.css`).
- La vitrina `/m/dev/movimiento` (404 en producción): cada estado, con repetir, cámara lenta y «Reducir movimiento».

## Principios

- **Límites de respuesta:** 0,1 s se percibe instantáneo y 1 s mantiene el hilo (Card, Moran y Newell; Nielsen).
- **Continuidad:** el elemento se mueve desde donde estaba, con resorte, para que se entienda qué es.
- **Propósito:** cada animación responde a un cambio de estado. Nunca decora.
- **Movimiento reducido:** el estado final se muestra sin animar.

## Flujo de trabajo

1. **Nombrar el cambio de estado.** Si no hay ninguno, no hay animación.
2. **Elegir el token `--mov-*` de esa interacción** (`vocabulario.md`) y, si hace falta, una animación con nombre que ya exista. Nunca una duración escrita a mano. Usar `motion` solo para gestos que CSS no resuelve.
3. **Solo `transform`, `opacity`, color, `filter` o `clip-path`.** Nada que recalcule el diseño en cada cuadro (`width`, `height`, `top`, `left`, márgenes); la excepción es el contenido que se expande. Lo chico, 100–250 ms; las excepciones están en el doc 21 (§3).
4. **Asegurar el movimiento reducido** y que el estado final esté en el estilo del elemento.
5. **Verificar que no haya CLS:** el esqueleto tiene la forma final.
6. **Háptica:** con `vibrar()` de `src/lib/capacitor/haptica.ts`, solo en los tres momentos: `"seleccion"` al elegir una opción o cruzar un umbral, `"guardado"` con el «ok» del servidor y `"toque"` cuando la app responde. Un lugar nuevo se agrega a la lista de `tests/unit/haptica.test.ts`.
7. **Verlo en la vitrina** en cámara lenta y con «Reducir movimiento», y **medir** con `node scripts/qa/medir-movimiento.mjs` si el cambio es grande.
8. **Capturar la evidencia** con `QA_SIN_ANIMACION`.

## Patrones prohibidos

- Animación decorativa o en bucle.
- Rebote que distrae o esperar a que termine una animación para poder actuar.
- Contenido oculto que solo aparece si la animación corre.
- Vibrar ante un error o al presionar un botón común.
- Una entrada con `animation-fill-mode: both`: deja el elemento en su propia capa y cambia el suavizado (usar `backwards`).
- Animar la cifra de un saldo de forma que muestre valores intermedios engañosos sin el valor final accesible.

## Criterios de aceptación

- Duraciones dentro del rango o con su excepción justificada.
- Con movimiento reducido no se pierde información.
- CLS menor a 0,05 entre el esqueleto y la pantalla.
- La háptica solo en los tres momentos.
- En la medición: escritorio ≥ 58 cuadros por segundo; teléfono ≥ 50 y ningún cuadro > 100 ms; INP < 200 ms.

## Validación requerida

- Pruebas: `tests/unit/movimiento-tokens.test.ts`, `tests/unit/movimiento-interaccion.test.tsx`, `tests/unit/haptica*.test.ts` y la vitrina en el CI (`tests/a11y/vitrina-movimiento.spec.ts`: reducido sin nada a medio camino, sin propiedades de diseño, todo tocable mientras se mueve).
- Medición: `scripts/qa/medir-movimiento.mjs` contra un build local (nunca producción).

## Ejemplo

> **Cambio:** «el sobre avanza al guardar un gasto».
>
> **Animación:** la barra se corre con `--mov-progreso-cambio` (cuenta cuánto se llenó) y el ícono de la confirmación llega con `--mov-exito` (`pop`).
>
> **Respuesta:** la cifra principal rueda con `CifraQueRuedaV2` y el teléfono vibra con `vibrar("guardado")` cuando el servidor responde «ok».
>
> **Movimiento reducido:** la barra y la cifra aparecen en su valor final.

## Entregable

Una ficha de movimiento con:

- el cambio de estado;
- la animación, su duración y su curva;
- el comportamiento con movimiento reducido;
- la háptica;
- la evidencia.
