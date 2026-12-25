---
name: cartera-motion
description: Diseña o revisa animaciones, transiciones, microinteracciones y háptica de CARTERA+ con el vocabulario de cartera.css, resortes, movimiento reducido y sin saltos de diseño. Usala al agregar o cambiar cualquier movimiento, esqueleto de carga o respuesta táctil.
---

# CARTERA+ · Movimiento

## Propósito

Que el movimiento explique qué pasó (causa y efecto), responda al instante y nunca demore ni distraiga.

## Cuándo usarla

- Cualquier animación, transición de vista u hoja, cifra que rueda o gráfico que se dibuja.
- Esqueletos y estados de carga.
- La respuesta háptica en iOS y Android.
- La revisión de un PR que toca `@keyframes`, `transition`, `motion` o `haptica.ts`.

## Entradas necesarias

1. Qué cambio de estado tiene que comunicar el movimiento.
2. El elemento afectado y su estado inicial y final.
3. La plataforma: web, iOS o Android (para la háptica).

## Estándares de referencia

- `.claude/rules/movimiento-e-interaccion.md`.
- `docs/experience-2.0/11-movimiento.md`.
- `vocabulario.md`, en esta carpeta.
- Tokens `--ease`, `--push` y `--spring` en `cartera.css`.

## Principios

- **Límites de respuesta:** 0,1 s se percibe instantáneo y 1 s mantiene el hilo (Card, Moran y Newell; Nielsen).
- **Continuidad:** el elemento se mueve desde donde estaba, con resorte, para que se entienda qué es.
- **Propósito:** cada animación responde a un cambio de estado. Nunca decora.
- **Movimiento reducido:** el estado final se muestra sin animar.

## Flujo de trabajo

1. **Nombrar el cambio de estado.** Si no hay ninguno, no hay animación.
2. **Elegir del vocabulario existente:** `rise`, `grow`, `pop`, `inA`/`inB`, `rvA`/`rvB`, `.pg` con `--push` o `@number-flow`. Usar `motion` solo para gestos o transiciones que CSS no resuelve.
3. **Definir duración y curva:** 100–250 ms en lo chico, con `--ease`; `--spring` para lo que se desplaza. Justificar cualquier excepción.
4. **Asegurar el movimiento reducido** y que el estado final esté en el estilo del elemento.
5. **Verificar que no haya CLS:** el esqueleto tiene la forma final.
6. **Háptica:** con `vibrar()` de `src/lib/capacitor/haptica.ts`, solo después del «ok» del servidor.
7. **Capturar la evidencia** con `QA_SIN_ANIMACION`, más una prueba manual con movimiento reducido activado.

## Patrones prohibidos

- Animación decorativa o en bucle.
- Rebote que distrae o esperar a que termine una animación para poder actuar.
- Contenido oculto que solo aparece si la animación corre.
- Vibrar ante un error.
- Animar la cifra de un saldo de forma que muestre valores intermedios engañosos sin el valor final accesible.

## Criterios de aceptación

- Duraciones dentro del rango o con su excepción justificada.
- Con movimiento reducido no se pierde información.
- CLS menor a 0,05 entre el esqueleto y la pantalla.
- La háptica solo con éxito confirmado.

## Validación requerida

- Pruebas: la guarda de movimiento reducido en el CSS y la prueba del puente háptico (`tests/unit/haptica*.test.ts`).
- Medición de CLS con Lighthouse (`npm run perf:lighthouse`) o con Playwright.

## Ejemplo

> **Cambio:** «el sobre avanza al guardar un gasto».
>
> **Animación:** `grow` de la barra (0,9 s, porque el trazo cuenta cuánto se llenó) y `pop` en el monto, con 0,5 s de `--spring`.
>
> **Respuesta:** la cifra principal rueda con `@number-flow` y el teléfono vibra con un toque ligero cuando el servidor responde «ok».
>
> **Movimiento reducido:** la barra y la cifra aparecen en su valor final.

## Entregable

Una ficha de movimiento con:
- el cambio de estado;
- la animación, su duración y su curva;
- el comportamiento con movimiento reducido;
- la háptica;
- la evidencia.
