---
name: cartera-design
description: Diseña o refina una pantalla, vista, hoja o componente de CARTERA+ dentro de su sistema propio (lienzo de mockups, cartera.css, tokens, claro y oscuro). Usala antes de escribir código de interfaz, al refinar un mockup (E2-02) o al proponer una pantalla nueva.
---

# CARTERA+ · Diseño

## Propósito

Que cada pantalla nueva o refinada pertenezca al lenguaje de CARTERA+ («lujo silencioso inteligente») y se apruebe en el lienzo antes de tocar código.

## Cuándo usarla

- Pantalla, vista, hoja o componente nuevo.
- El refinamiento de un mockup aprobado. Por la decisión `E2-02`, se refina primero en el lienzo.
- Cambios de jerarquía, espaciado, color, materiales o estados.
- Cualquier pedido del tipo «mejorá cómo se ve…».

## Entradas necesarias

1. El objetivo de la persona y la pregunta que responde la pantalla.
2. El mockup o la pantalla actual: el lienzo `CARTERA+ móvil · rediseño` y `docs/cartera-plus-redesign/mockups/`.
3. Los datos reales que muestra. Si faltan, van como `[DATO]`, nunca inventados.

## Estándares de referencia

- `.claude/rules/diseno-y-anti-slop.md` y `.claude/rules/movimiento-e-interaccion.md`.
- `docs/cartera-plus-redesign/mockups/cartera.css`: tokens y clases.
- `docs/experience-2.0/10-sistema-de-diseno-actual.md`: lo que está tokenizado y lo que no.
- `checklist-diseno.md`, en esta carpeta.
- Apple HIG como referencia de oficio, no de identidad.

## Principios

- La jerarquía se arma con tipografía y espacio, no con contenedores.
- Una cifra principal por pantalla, con su veredicto.
- El color es semántico y no se usa solo con color.
- Materiales con vidrio únicamente en la navegación.
- Estados completos en cada control.
- Apariencia clara y oscura.

## Flujo de trabajo

1. **Inspeccionar lo existente:** el mockup, el componente v2 y los tokens. Clasificar la intervención.
2. **Escribir en una línea qué responde la pantalla** y cuál es su acción principal.
3. **Diseñar en el lienzo** (artifact Design `CARTERA+ móvil · rediseño`) con `cartera.css`:
   - a 390 px y, si aplica, a 1440 px;
   - en claro y en oscuro;
   - con su estado vacío, de carga y de error.
4. **Pasar `checklist-diseno.md`,** la skill `cartera-anti-slop` y la skill `cartera-ux-writing`.
5. **Revisar el texto cortado** con el visor del lienzo (medición) a 320, 390 y 1280 px.
6. **Pedir la revisión del agente `disenador-principal`.**
7. **Pedir la aprobación de Memo.** Con el sí, se implementa con la skill `exp2-pantalla-v2`.

## Patrones prohibidos

- Las estéticas de las skills de usuario: brutalista, gpt-taste, minimalista genérica, GSAP.
- Un segundo sistema de diseño.
- Valores escritos a mano cuando existe un token.
- Tarjetas dentro de tarjetas.
- Gradientes y brillos decorativos.
- Inventar datos o estadísticas.
- Copiar la identidad de otro producto.

## Criterios de aceptación

- Ningún texto cortado en ningún ancho.
- Solo tokens de `cartera.css`, en claro y en oscuro.
- Una acción principal clara y objetivos de 44 px o más.
- Estados vacío, de carga y de error dibujados.
- Revisión anti-slop sin hallazgos nuevos.

## Validación requerida

- La medición del lienzo, sin cortes.
- El agente `disenador-principal`.
- La aprobación de Memo.

## Ejemplo

> **Pedido:** «la hoja de crear meta».
>
> **Lo existente:** `meta-v2.tsx` (aportar, retirar) y el formulario anterior de alta.
>
> **Clase:** ELEVATE. Una hoja `HojaV2` con nombre, monto objetivo (`MoneyField`), fecha deseada y aporte sugerido calculado, más la vista previa «llegás en…».
>
> Se dibuja en el lienzo junto a `Planes-Metas`, en claro y oscuro, con estado de error («El monto tiene que ser mayor a cero»).

## Entregable

- Artboards en el lienzo, con el enlace.
- Una nota de una línea con la clase, el objetivo y las decisiones de diseño tomadas.
