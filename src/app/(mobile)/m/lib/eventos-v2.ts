/**
 * Los eventos con los que se piden cosas entre piezas del shell v2 que no se conocen (doc 22, PR 1).
 * Viven aparte para que pedir algo no arrastre el código de quien lo atiende.
 */

/** Abre la paleta «Buscar o ir a…» (la escucha `BuscarV2`). */
export const EVENTO_PALETA = "cartera:abrir-paleta";

/** Abre la hoja de registrar (la escucha el «+», `BotonRegistrarV2`). */
export const EVENTO_REGISTRAR = "cartera:abrir-registrar";

/** Abre la lista de atajos de teclado (la escucha `BuscarV2`; doc 22, PR 4). */
export const EVENTO_ATAJOS = "cartera:abrir-atajos";

/**
 * Pide la hoja de registrar. Si en la pantalla hay un «+» que la abra, la abre él; si no (Cuenta,
 * por ejemplo), se va a Transacciones, que lo tiene, y la abre ahí (`?registrar=1`).
 */
export function pedirRegistrar(irA: (ruta: string) => void): void {
  const evento = new Event(EVENTO_REGISTRAR, { cancelable: true });
  const atendido = !window.dispatchEvent(evento);
  if (!atendido) irA("/m/transacciones?registrar=1");
}
