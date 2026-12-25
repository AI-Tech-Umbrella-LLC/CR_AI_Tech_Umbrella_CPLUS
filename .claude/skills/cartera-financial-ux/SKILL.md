---
name: cartera-financial-ux
description: Diseña o revisa cómo CARTERA+ muestra dinero (cifras, saldos, proyecciones, estimados, multimoneda, gráficos, comparaciones, negativos) para que sea exacto y claro. Usala en cualquier pantalla, gráfico, aviso o texto que muestre o calcule montos.
---

# CARTERA+ · Experiencia financiera

## Propósito

Que la persona entienda su plata de un vistazo y pueda confiar en cada cifra: qué es real, qué es estimado y qué es proyectado, en qué moneda está y qué significa para su decisión.

## Cuándo usarla

- Cualquier pantalla, tarjeta, gráfico o aviso con montos.
- Proyecciones (Libertad, metas, deudas), estimados (precios de mercado, tipo de cambio) y comparaciones (contra el mes anterior o contra el plan).
- Multimoneda: colones y dólares, y la moneda nativa de cada entidad.

## Entradas necesarias

1. De dónde sale cada cifra: el servicio o motor y el campo.
2. La moneda nativa de cada entidad y la moneda de visualización.
3. Si cada valor es real, estimado o proyectado.

## Estándares de referencia

- `.claude/rules/datos-e-integridad-financiera.md`.
- `patrones-cifras.md`, en esta carpeta.
- `formatMoney` y las cifras cortas de la casa (`src/lib/format.ts`).
- El territorio de marca: no se insinúa ignorancia y la proyección se dice proyección.

## Principios

- La exactitud está por encima de la estética.
- Una cifra principal con su veredicto en palabras.
- Comparar contra algo que tenga sentido (el plan o el ritmo ideal), no solo contra cero.
- Nunca comunicar un estado solo con color.

## Flujo de trabajo

1. **Listar las cifras** de la pantalla y marcar cada una como real, estimado o proyectado, con su fuente y su moneda.
2. **Elegir la cifra principal y su veredicto,** con texto y color semántico.
3. **Aplicar la notación** de `patrones-cifras.md`:
   - la abreviación se usa solo donde no se pierde la decisión;
   - el valor completo queda accesible.
4. **Etiquetar en texto** lo estimado y lo proyectado («estimado», «con tu aporte actual»).
5. **Multimoneda:**
   - se muestra en la moneda nativa;
   - la conversión, solo donde el servicio ya la hace y con su fuente.
6. **Probar los valores extremos:** nueve dígitos, cero, negativos, decimales y una moneda sin tipo de cambio disponible.
7. **Pedir la revisión del agente `revisor-integridad-financiera`.**

## Patrones prohibidos

- Redondear, convertir o reemplazar una cifra sin avisar.
- Precisión falsa (₡1.234.567,89 en una proyección a 30 años).
- Comunicar un estado solo con rojo o verde.
- Mezclar fuentes de datos que no son comparables (por ejemplo, `net_worth_snapshots` con `portfolio_snapshots`).
- Mostrar un estimado como si fuera un saldo real.
- Montos escritos a mano.

## Criterios de aceptación

- Cada cifra tiene fuente, moneda y tipo (real, estimado o proyectado), y se ve.
- Los valores extremos no rompen el diseño ni cortan texto.
- `formatMoney` y `parseMonto` en todas las cifras.

## Validación requerida

- Prueba del motor o de la lógica `m/lib` con casos extremos.
- El agente `revisor-integridad-financiera`.
- La captura con nueve dígitos.

## Ejemplo

> **Pantalla:** «Libertad».
>
> **Cifra principal:** «5,2 %» de avance (real, calculado), con el veredicto «Llegás en 2057 con tu aporte actual» (proyectado, se dice en el texto).
>
> **Gráfico:** separa «dato real» y «proyección» con trazo y leyenda, no solo con color.

## Entregable

- Una tabla de cifras con fuente, moneda, tipo, notación y veredicto.
- Las capturas con los valores extremos.
