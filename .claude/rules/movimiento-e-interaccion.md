---
paths:
  - "src/app/(mobile)/m/**"
  - "src/components/**"
  - "src/styles/**"
---

# Movimiento, interacción y respuesta

Cada interacción con sentido responde enseguida: visual siempre, háptica en los dispositivos nativos compatibles, con el puente de hápticos del shell y de forma sutil.

## Tiempos y curvas (tokens `--mov-*`, doc 21)

- Cada interacción usa su token `--mov-*` (duración y curva juntas, en `tokens-semanticos.css`). No se escriben duraciones a mano en `/m` v2.
- Interacciones chicas (presionar, seleccionar, cambiar de estado): 100–250 ms. Las excepciones están justificadas en el doc 21: la hoja, la página, la píldora de vistas, la cifra, el progreso, los trazos y el pulso del esqueleto.
- Resorte (`--spring`) para lo que se desplaza o aparece con intención: hojas, píldora de la vista activa, subir al soltar un botón.
- Solo `transform`, `opacity`, color, `filter` y `clip-path`. Nada que recalcule el diseño en cada cuadro, salvo el contenido que se expande.
- El vocabulario de animaciones con nombre está en la skill `cartera-motion` (`vocabulario.md`). No se crean nuevas sin necesidad; las entradas van con `backwards`, no con `both`.

## Lo que no se hace

- Movimiento decorativo o en bucle.
- Rebote que distrae.
- Esperar a que termine una animación para poder actuar.
- Diseño que salta (CLS).
- Una vibración cuando el servidor respondió con error, o al presionar un botón común.

## Movimiento reducido

- `prefers-reduced-motion` y el ajuste «Reducir movimiento» de la app: los tokens valen 0 y cada elemento muestra su estado final sin animar.
- Las capturas de QA congelan con `QA_SIN_ANIMACION`.
- El movimiento por script respeta la misma preferencia.

## Esqueletos y carga

El esqueleto tiene la forma de la pantalla final (cabecera, cifra, tarjetas) en el lenguaje v2. Nunca el esqueleto del kit anterior sobre una pantalla v2.

## Háptica

`vibrar()` de `src/lib/capacitor/haptica.ts`, solo en tres momentos: elegir una opción o cruzar un umbral (`"seleccion"`), el éxito confirmado por el servidor (`"guardado"`) y la respuesta de la app (`"toque"`). La lista de lugares vive en `tests/unit/haptica.test.ts`.

## Verificación

La vitrina `/m/dev/movimiento` muestra cada estado (repetir, cámara lenta, «Reducir movimiento») y su prueba corre en el CI. La medición de rendimiento es `scripts/qa/medir-movimiento.mjs`, contra un build local.
