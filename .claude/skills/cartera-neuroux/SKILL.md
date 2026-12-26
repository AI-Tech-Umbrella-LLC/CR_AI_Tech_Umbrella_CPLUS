---
name: cartera-neuroux
description: Aplica el Marco NeuroUX de CARTERA+ (16 principios con evidencia, ciclo de regreso voluntario y barandas éticas) a un flujo, pantalla, aviso, celebración, meta o decisión. Usala al diseñar o revisar cualquier flujo, pantalla con decisiones o momento de regreso de la persona.
---

# CARTERA+ · NeuroUX

## Propósito

Que cada flujo cueste menos esfuerzo mental, haga visible un avance financiero real y deje confianza, logro y comprensión. La persona vuelve porque le sirve, nunca por presión.

## Cuándo usarla

- Diseñar o rediseñar un flujo con decisiones (registrar, repartir, aportar, pagar, configurar).
- Cualquier aviso, recordatorio, celebración, cierre de mes o mensaje de progreso.
- Una pantalla con más de una acción posible, o con cifras que hay que entender o comparar.
- La revisión de un PR que cambia la secuencia de un flujo o el texto de un estado negativo.

## Entradas necesarias

1. El objetivo de la persona, en una frase («saber si puede salir a cenar el sábado»).
2. El flujo actual: pantallas, pasos, toques y decisiones. Sirven las capturas o el mockup.
3. El paso del ciclo que toca y la métrica que debería mejorar, con su métrica de baranda.

## Estándares de referencia

- `docs/experience-2.0/08-marco-neuroux.md`: las **16 fichas**, cada una con fundamento, evidencia (A–D), web, móvil, ejemplo, lo prohibido, la hipótesis y la validación. Además, el ciclo, las barandas y las referencias.
- `.claude/rules/neuroux-y-retencion-etica.md`: lo obligatorio.
- `principios.md`, en esta carpeta: el índice rápido y la plantilla de la nota.

## Principios basados en evidencia

| Grupo | Principios |
|---|---|
| Fluidez | Fluidez cognitiva, menos carga, reconocer antes que recordar, divulgación progresiva |
| Interacción | Hick, Fitts, Jakob, Gestalt, modelos mentales consistentes |
| Avance | Progreso hacia la meta, autoeficacia, autonomía |
| Respuesta | Respuesta inmediata, prevención de errores |
| Recuerdo | Pico-final, asociaciones emocionales positivas |
| Satisfacción (doc 08, 1.1) | Sorpresa positiva verdadera, anticipación de la ganancia, logro y dominio, cierre que se siente, respuesta sensorial inmediata; celebraciones proporcionales |

Se citan con su nivel de evidencia y sus límites. Son hipótesis que se miden, no promesas sobre el cerebro de la persona.

## Flujo de trabajo

1. **Ubicar el paso del ciclo:** anticipación → fluidez → acción sin esfuerzo → resultado con sentido → respuesta inmediata → recuerdo positivo → regreso voluntario.
2. **Contar el costo base:** pasos, decisiones, campos, lecturas y esperas.
3. **Por cada fricción, elegir el principio de la ficha** que corresponde. Anotar su nivel de evidencia; si es C o D, decirlo.
4. **Diseñar el momento de satisfacción:** ¿qué palanca de la sección 1.1 aplica? ¿Qué buena noticia verdadera, avance visible o cierre le deja este flujo a la persona? ¿La celebración es proporcional al logro?
5. **Proponer el cambio mínimo** en web y en móvil, con el ejemplo de la ficha como guía. Clasificarlo: PRESERVE, REFINE, ELEVATE, REBUILD o EXTEND.
6. **Revisar lo prohibido:** el de la ficha y las barandas de la sección 4 del doc 08.
7. **Escribir la hipótesis medible:** cambio → métrica → dirección esperada, con una métrica de baranda y el método de validación (sección 5 del doc 08).
8. **Pasar la propuesta al agente `revisor-neuroux`** antes de pedir aprobación.

## Patrones prohibidos

- Prometer un efecto cerebral concreto o una retención garantizada. La recompensa se diseña según la sección 1.1, no se promete.
- Patrones oscuros: insistencia, obstrucción, acción a escondidas, interferencia en la interfaz, acción forzada, urgencia o escasez falsa, prueba social falsa.
- Rachas que castigan, recompensas variables, insignias sin correlato financiero, celebrar abrir la app.
- Progreso regalado o barras que avanzan sin avance real.
- Valores por defecto que favorecen al negocio; la baja o los costos escondidos en lo «avanzado».
- Culpa, vergüenza o comparación social en los estados negativos.
- Mezclar proyección con hecho.

## Criterios de aceptación

- Baja el costo del flujo, o el avance real se vuelve visible.
- Si el flujo tiene un logro, hay un momento de satisfacción con su palanca nombrada, proporcional y verdadero.
- Hay una acción principal por pantalla, con su alternativa al mismo nivel («Ahora no»).
- Cada principio citado lleva su nivel de evidencia.
- Hay una hipótesis medible con su baranda y su método de validación.
- No aparece ningún patrón prohibido.

## Validación requerida

- Revisión del agente `revisor-neuroux`.
- Medición antes y después: toques y tiempo en el arnés o el E2E; eventos del catálogo, sin datos sensibles.
- Si el cambio toca comprensión o un flujo nuevo, una prueba moderada con 5 personas y SEQ.

## Ejemplo

> **Objetivo:** «registrar un gasto rápido».
>
> **Paso del ciclo:** 3, acción sin esfuerzo.
>
> **Costo base:** 5 toques y 2 decisiones.
>
> **Principios:** reconocer antes que recordar (A en memoria, D en el tamaño del efecto) y Hick (B).
>
> **Cambio:** los sobres más probables aparecen primero y destacados, y se eligen con un toque; nada queda elegido solo. Al guardar, la cifra rueda, el teléfono vibra con el «ok» y el aviso dice «Gasto guardado en Súper · Deshacer» (respuesta inmediata y pico-final).
>
> **Hipótesis:** los toques bajan de 5 a 3 y las ediciones del sobre en los 5 minutos siguientes no suben (baranda).
>
> **Validación:** E2E con conteo de toques y el evento `registro_guardado` con `{con_sugerencia, editado_despues}`.

## Entregable

La nota NeuroUX, con la plantilla de `principios.md`, adjunta a la propuesta.
