---
name: cartera-retention
description: Diseña y mide retención ética en CARTERA+ (métrica norte, activación, cohortes, avisos y push, celebraciones, cierre de mes) con eventos propios sin datos sensibles. Usala al tocar avisos, notificaciones, onboarding, eventos de producto o métricas.
---

# CARTERA+ · Retención ética

## Propósito

Que la persona vuelva porque CARTERA+ le sirve, y poder medirlo sin exponer su información financiera.

## Cuándo usarla

- Avisos, push, correos y recordatorios.
- Onboarding, activación y el cierre de mes.
- Eventos de producto nuevos (`product_events`), consultas de métricas y tableros.
- Cualquier propuesta para «aumentar el uso».

## Entradas necesarias

1. El comportamiento que se quiere medir o promover: una acción que mueve el plan.
2. Los eventos existentes (`docs/metricas-de-producto.md`).
3. La frecuencia y el canal, si es un aviso.

## Estándares de referencia

- `.claude/rules/neuroux-y-retencion-etica.md`.
- `docs/experience-2.0/12-retencion-etica.md`: la métrica norte y las de apoyo.
- `docs/experience-2.0/08-marco-neuroux.md`:
  - el ciclo de regreso voluntario (sección 2);
  - las cinco palancas de satisfacción (sección 1.1);
  - las barandas (sección 4);
  - la validación (sección 5).
- `eventos-y-metricas.md`, en esta carpeta.
- `src/lib/product-events/`.

## Principios

- Se mide el avance financiero con sentido, no la actividad.
- La privacidad viene por diseño: identificadores del catálogo, nunca contenido.
- Todo aviso es útil y se puede apagar.
- La persona vuelve contenta porque cada visita le deja algo: una buena noticia verdadera, un avance visible o un cierre (doc 08, sección 1.1).
- Toda métrica de interés se lee junto con su baranda: avisos apagados, bajas, deshacer, quejas y confianza.

## Flujo de trabajo

1. **Definir la acción con sentido** y cómo se reconoce en los datos que ya existen.
2. **Si falta un evento,** diseñarlo con la plantilla de `eventos-y-metricas.md`: nombre, cuándo se escribe y propiedades del catálogo. Sin montos, comercios ni textos.
3. **Escribir la consulta** de activación, embudo o cohorte, en agregados.
4. **Si es un aviso,** revisar:
   - que sea útil;
   - su frecuencia máxima;
   - que se pueda silenciar;
   - el texto (skill `cartera-ux-writing`).
5. **Revisión ética** con la skill `cartera-neuroux` y el agente `revisor-neuroux`.
6. **Si hace falta un servicio externo** (PostHog u otro), activar la alerta de herramientas: proponérselo a Memo con su revisión de privacidad.

## Patrones prohibidos

- Enviar a terceros montos, saldos, descripciones, comercios o nombres.
- Avisos para reenganchar sin un dato útil.
- Rachas que castigan.
- Urgencia falsa.
- Medir el éxito por tiempo en pantalla.

## Criterios de aceptación

- Los eventos sin contenido sensible.
- La consulta reproducible y documentada.
- El aviso, con frecuencia máxima y opción de silenciar.
- Revisión ética aprobada.

## Validación requerida

- Prueba unitaria del evento (que no lleve contenido).
- La consulta corrida sobre la cuenta demo o datos sintéticos.
- El agente `revisor-neuroux`.

## Ejemplo

> **Métrica norte:** «personas financieramente comprometidas con sentido».
>
> **Evento nuevo:** `accion_de_plan` (registrar o confirmar, aportar, pagar, ajustar un sobre), con `props: {tipo}` del catálogo y nada más.
>
> **Consulta:** personas con al menos una `accion_de_plan` por semana, por cohorte de alta.

## Entregable

- La definición del evento.
- La consulta SQL.
- La nota ética.
- La línea base con datos sintéticos.
