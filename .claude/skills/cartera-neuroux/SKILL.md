---
name: cartera-neuroux
description: Aplica psicología cognitiva y diseño del comportamiento, con ética, a un flujo de CARTERA+ (registrar, onboarding, avisos, celebraciones, metas, decisiones). Usala al diseñar o revisar cualquier flujo, pantalla con decisiones o momento de regreso de la persona.
---

# CARTERA+ · NeuroUX

## Propósito

Que cada flujo cueste menos esfuerzo mental, deje a la persona con sensación de avance real y la haga volver por voluntad, nunca por presión.

## Cuándo usarla

- Diseñar o rediseñar un flujo con decisiones (registrar, balancear, aportar, configurar, pagar).
- Cualquier aviso, recordatorio, celebración, racha o mensaje de progreso.
- Una pantalla con más de una acción posible, o con cifras que comparar.
- La revisión de un PR que cambia la secuencia de pasos de un flujo.

## Entradas necesarias

1. El objetivo de la persona, en una frase («saber si puede salir a cenar el sábado»).
2. El flujo actual: pantallas, pasos, toques y decisiones. Sirven las capturas o el mockup.
3. La métrica que debería mejorar (ver `12-retencion-etica.md`).

## Estándares de referencia

- `.claude/rules/neuroux-y-retencion-etica.md`: las reglas obligatorias.
- `docs/experience-2.0/08-marco-neuroux.md`: la aplicación en CARTERA+.
- `principios.md`, en esta carpeta: cada principio con su evidencia, su aplicación y su antipatrón.

## Principios basados en evidencia

- Carga cognitiva (Sweller).
- Ley de Hick.
- Ley de Fitts.
- Ley de Jakob.
- Reconocer antes que recordar (Nielsen).
- Gradiente de meta (Hull, Kivetz).
- Autoeficacia (Bandura).
- Autodeterminación: autonomía y competencia (Deci y Ryan).
- Respuesta inmediata: 0,1 s se percibe instantáneo (Card, Moran y Newell).
- Regla pico-final (Kahneman).
- Gestalt.

Se citan como guía de diseño, no como promesas sobre el cerebro de la persona.

## Flujo de trabajo

1. **Ubicar el momento en el ciclo.** El ciclo es: anticipación → acción sin esfuerzo → resultado con sentido → respuesta inmediata → recuerdo positivo → regreso voluntario.
2. **Contar el costo.** Cantidad de pasos, decisiones, campos, lecturas y esperas. Anotar el número base.
3. **Aplicar los principios** de `principios.md` que correspondan, uno por fricción encontrada.
4. **Proponer el cambio mínimo** que baje el costo o haga visible el avance, y clasificarlo (PRESERVE, REFINE, ELEVATE, REBUILD o EXTEND).
5. **Revisar la ética** contra la lista de patrones prohibidos.
6. **Definir cómo se mide:** toques, tiempo, errores o retorno, sin datos sensibles.
7. **Pasar la propuesta al agente `revisor-neuroux`** antes de pedir aprobación.

## Patrones prohibidos

- Urgencia falsa, conteos regresivos o «solo hoy».
- Rachas que castigan, culpa o vergüenza.
- Valores por defecto que favorecen al negocio sobre la persona.
- Avisos para reenganchar sin un dato útil.
- Recompensas variables al estilo tragamonedas, insignias por abrir la app.
- Celebrar actividad en lugar de avance financiero real.
- Afirmar efectos sobre la dopamina o cualquier otro efecto neurológico.

## Criterios de aceptación

- El costo del flujo (pasos, decisiones o campos) baja, o el avance real se vuelve visible.
- Hay una sola acción principal por pantalla.
- Toda celebración nombra un logro financiero concreto.
- Ningún patrón prohibido.

## Validación requerida

- Revisión del agente `revisor-neuroux`.
- Medición antes y después: toques y tiempo, en el arnés o en el E2E.
- Si el cambio toca avisos, una revisión de privacidad y de frecuencia.

## Ejemplo

> **Objetivo:** «registrar un gasto rápido».
>
> **Costo base:** 5 toques y 2 decisiones (sobre y medio de pago).
>
> **Cambio mínimo:** sugerir el sobre según el comercio y la hora, como valor por defecto visible y editable (Hick y reconocer antes que recordar). Al guardar, la cifra de «Libre para gastar» rueda y el teléfono vibra con el «ok» del servidor (respuesta inmediata y regla pico-final).
>
> **Métrica:** toques por registro, de 5 a 3.

## Entregable

Una nota NeuroUX, con la plantilla de `principios.md`, adjunta a la propuesta: objetivo, costo base, principios aplicados, cambio mínimo, ética revisada y métrica.
