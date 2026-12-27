/**
 * Los eventos con los que se piden cosas entre piezas del shell v2 que no se conocen (doc 22, PR 1).
 * Viven aparte para que pedir algo no arrastre el código de quien lo atiende.
 */

/** Abre la paleta «Buscar o ir a…» (la escucha `BuscarV2`). */
export const EVENTO_PALETA = "cartera:abrir-paleta";

/** Abre la hoja de registrar (la escucha el «+», `BotonRegistrarV2`). */
export const EVENTO_REGISTRAR = "cartera:abrir-registrar";
