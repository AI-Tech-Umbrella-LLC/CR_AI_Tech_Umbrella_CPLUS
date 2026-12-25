# Checklist de formularios CARTERA+

## Campos
- [ ] Cada campo es necesario. Lo que se puede inferir viene precargado y es editable.
- [ ] Cada campo tiene su `label` asociado y visible.
- [ ] Los montos van con `MoneyField`, la moneda nativa y `inputMode="decimal"`.
- [ ] La fecha viene precargada con hoy. Si se escribe en palabras, va por `fecha-natural.ts` con la zona del perfil.
- [ ] Se muestran sugerencias de recientes (comercio, sobre, medio).

## Validación
- [ ] Se valida en línea, con un mensaje que dice qué hacer, conectado al campo con `aria-describedby`.
- [ ] La validación del servidor usa los mismos esquemas Zod.
- [ ] Ante un error, se conserva lo escrito (`defaultValue` con los valores que devuelve la acción).

## Envío
- [ ] Hay estado `pending` y el botón se deshabilita mientras envía.
- [ ] Se pasa por la guarda de duplicados.
- [ ] Hay confirmación o deshacer en lo que mueve dinero.
- [ ] Al terminar se ve el resultado (pico-final) y el teléfono vibra con el «ok».

## Plataformas
- [ ] En web: Tab en orden lógico, Enter envía y Escape cierra la hoja.
- [ ] En móvil: el teclado no tapa el campo, se respetan las áreas seguras y los objetivos miden 44 px o más.
- [ ] Con texto al 130 % no se corta nada.

## Medición
- [ ] Toques y campos, antes y después.
- [ ] Errores de validación por envío, cuando haya datos.
