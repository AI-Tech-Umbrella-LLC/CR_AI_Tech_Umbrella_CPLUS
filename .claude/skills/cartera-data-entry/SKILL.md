---
name: cartera-data-entry
description: Diseña o revisa formularios, hojas de edición y flujos de carga de datos de CARTERA+ para el mínimo esfuerzo y cero errores (montos por moneda, teclado correcto, valores sugeridos, validación en línea, duplicados, deshacer, borradores). Usala en cualquier alta, edición, registro, importación o carga por lotes.
---

# CARTERA+ · Carga de datos sin fricción

## Propósito

Que registrar o corregir un dato cueste lo menos posible en web y en móvil, sin que un valor financiero cambie nunca sin avisar.

## Cuándo usarla

- Registrar (gasto, ingreso, traslado) y las altas o ediciones de entidades (meta, deuda, inversión, póliza, sobre, fuente).
- Importar (estado de cuenta, CSV) y la carga por lotes.
- Cualquier campo nuevo o cambio de validación.

## Entradas necesarias

1. Los campos, cuáles son obligatorios y de dónde salen sus valores por defecto.
2. La acción de servidor que guarda. Tiene que existir: no se crea una nueva desde la interfaz.
3. La moneda nativa de la entidad.

## Estándares de referencia

- `.claude/rules/datos-e-integridad-financiera.md`.
- `checklist-formularios.md`, en esta carpeta.
- WCAG 2.2, criterios 3.3.7 (no volver a pedir lo ya ingresado) y 3.3.8 (autenticación accesible).
- Lo que ya existe en el código: `MoneyField`, `DateField`, `parseMonto`, `fecha-natural.ts`, `duplicate-guard.ts`, `HojaV2` y `useAvisoV2`.

## Principios

- No pedir lo que el sistema sabe.
- Valores por defecto visibles y editables.
- Reconocer antes que recordar (los recientes).
- Prevenir el error antes que mostrarlo.
- Una sola acción tiene un solo efecto.

## Flujo de trabajo

1. **Contar** los campos, toques y decisiones actuales. Es la línea base.
2. **Quitar o precargar** todo lo que el sistema ya sabe: moneda, fecha de hoy, sobre sugerido, último medio de pago.
3. **Elegir el control y el teclado:**
   - `inputMode="decimal"` para montos;
   - fecha con palabras posibles;
   - píldoras para pocas opciones;
   - buscador para muchas.
4. **Validar en línea** con un mensaje que diga qué hacer, y conservar lo escrito si el servidor falla (React 19 resetea los formularios no controlados).
5. **Bloquear el doble envío** (`pending`), pasar por la guarda de duplicados y ofrecer deshacer o confirmar en lo que mueve dinero.
6. **Revisar en web** (teclado completo, Tab, Enter) **y en móvil** (teclado virtual que no tape el campo, áreas seguras).
7. **Medir de nuevo** contra la línea base.
8. **Revisar la alerta de herramientas:** si son más de 6 campos con validación cruzada o carga por lotes, proponer React Hook Form a Memo.

## Patrones prohibidos

- Reemplazar en silencio una fecha o un monto que no se entendió.
- Perder lo escrito ante un error.
- Pedir confirmación en cada acción trivial.
- Un campo obligatorio que el sistema podía inferir.
- Una acción de guardar sin estado `pending`.

## Criterios de aceptación

- Menos toques o campos que la línea base, o igual con menos errores.
- Ningún valor cambia sin avisar.
- No se puede hacer un doble envío.
- La validación es accesible (`aria-describedby` y foco en el error).
- Funciona con teclado y en el móvil.

## Validación requerida

- Pruebas de cableado: la acción, la moneda y la guarda.
- Un E2E del flujo.
- La skill `cartera-accessibility`.
- El agente `revisor-integridad-financiera`.

## Ejemplo

> **Flujo:** «Aportar a una meta».
>
> **Línea base:** 4 campos (meta, monto, fecha, medio).
>
> **Cambio:** la meta llega desde su hoja, la fecha es hoy (editable) y el medio de pago es el último usado (editable). Queda solo el monto, con `inputMode="decimal"`.
>
> **Al guardar:** `pending`, aviso «Aporte guardado» con deshacer, y el anillo de la meta avanza.

## Entregable

- La tabla de campos (antes y después).
- La medición de toques.
- Las pruebas agregadas.
