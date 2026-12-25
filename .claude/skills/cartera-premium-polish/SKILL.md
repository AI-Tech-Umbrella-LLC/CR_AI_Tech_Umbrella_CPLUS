---
name: cartera-premium-polish
description: Hace la pasada final de oficio sobre una pantalla o flujo de CARTERA+ (alineación, ritmo, cifras tabulares, estados, transiciones, modo oscuro, microcopy, háptica) para que se sienta premium y hecho a mano. Usala como último paso antes de pedir aprobación de un cambio visible.
---

# CARTERA+ · Pulido premium

## Propósito

Cerrar la distancia entre «funciona» y «se siente premium». En los detalles se juega la confianza.

## Cuándo usarla

- Como último paso antes de pedir aprobación de una pantalla, una hoja o un flujo.
- En la etapa M8 y en todo cierre de gate con cambios visibles.

## Entradas necesarias

1. La pantalla o el flujo implementado.
2. Las capturas de la skill `cartera-visual-qa`.
3. El mockup aprobado.

## Estándares de referencia

- `lista-de-pulido.md`, en esta carpeta.
- Las skills `cartera-design`, `cartera-motion` y `cartera-ux-writing`.
- Apple HIG como referencia de oficio.

## Principios

- La sofisticación se logra por contención.
- Cada píxel tiene un motivo.
- Lo consistente se siente confiable.
- El detalle está en los estados, no solo en el estado feliz.

## Flujo de trabajo

1. **Recorrer `lista-de-pulido.md`** sobre las capturas y la pantalla viva.
2. **Anotar cada detalle:** qué está mal, la corrección mínima y si toca código o mockup.
3. **Ordenar por impacto visible:** primero lo que se ve al abrir.
4. **Aplicar solo lo aprobado.** Lo que cambia el diseño vuelve al lienzo.
5. **Capturar el antes y el después.**
6. **Pedir la revisión del agente `disenador-principal`.**

## Patrones prohibidos

- Pulir agregando decoración: sombras, gradientes, brillos o animaciones de adorno.
- Cambiar el diseño aprobado sin pasar por el lienzo.
- Pulir un estado y dejar los otros.

## Criterios de aceptación

- La lista completa sin pendientes de alto impacto.
- El antes y después capturado.
- El agente `disenador-principal` sin objeciones.

## Validación requerida

- Las capturas de `cartera-visual-qa`.
- El agente `disenador-principal`.

## Ejemplo

> **Pantalla:** «Planes · Metas».
>
> **Hallazgos:**
> - las cifras de los anillos no usan números tabulares y bailan al cambiar;
> - el espacio entre la cabecera y las pestañas es de 16 px (el sistema dice 14);
> - en oscuro, el borde de la tarjeta vacía no llega a 3:1;
> - el botón «Aportar» no tiene estado presionado.
>
> **Correcciones:** las cuatro con tokens existentes.

## Entregable

- La lista de detalles con su corrección.
- El antes y después.
- El visto bueno del agente.
