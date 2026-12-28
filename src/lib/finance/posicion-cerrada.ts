/**
 * ¿La posición se vendió o se retiró entera? Sigue en la lista, pero ya no vale, no cuenta en lo
 * invertido y no paga nada. Puro y en `lib/`: lo comparten inversiones y el presupuesto derivado.
 *
 * Cantidad cero no alcanza: una posición por completar (`needs_detail`, la que nace al registrar un
 * ingreso pasivo) también tiene cero unidades y su valor es real.
 */
export function posicionCerrada(h: {
  quantity?: number | string | null;
  needsDetail?: boolean | null;
}): boolean {
  return h.quantity != null && !(Number(h.quantity) > 0) && !h.needsDetail;
}
