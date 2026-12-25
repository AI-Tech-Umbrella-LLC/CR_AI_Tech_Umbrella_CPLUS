---
paths:
  - "src/app/(mobile)/m/**"
  - "src/components/**"
  - "src/styles/**"
---

# Movimiento, interacción y respuesta

Cada interacción con sentido responde enseguida: visual siempre, háptica en los dispositivos nativos compatibles, con el puente de hápticos del shell y de forma sutil.

## Tiempos y curvas (tokens de `cartera.css`)

- Interacciones chicas (presionar, seleccionar, cambiar de estado): 100–250 ms, con `--ease`. Las excepciones se justifican: una hoja que entra o la cifra que rueda.
- Resorte (`--spring`) para lo que se desplaza o aparece con intención: hojas, píldora de la vista activa.
- Las siete animaciones del mockup (`rise`, `grow`, `pop`…) son el vocabulario. No se crean nuevas sin necesidad.

## Lo que no se hace

- Movimiento decorativo o en bucle.
- Rebote que distrae.
- Esperar a que termine una animación para poder actuar.
- Diseño que salta (CLS).
- Una vibración cuando el servidor respondió con error.

## Movimiento reducido

- `prefers-reduced-motion`: cada elemento muestra su estado final sin animar.
- Las capturas de QA congelan con `QA_SIN_ANIMACION`.
- El movimiento por script respeta la misma preferencia.

## Esqueletos y carga

El esqueleto tiene la forma de la pantalla final (cabecera, cifra, tarjetas) en el lenguaje v2. Nunca el esqueleto del kit anterior sobre una pantalla v2.
