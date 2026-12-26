/** ¿Se ofrece «Recordar este comercio» al confirmar? En un gasto con comercio (Apple Pay o correo
 *  del banco) al que ya se le eligió sobre. Puro. */
export function ofreceRecordar(
  p: { kind: "gasto" | "ingreso"; merchant: string | null },
  categoryId: string | null | undefined,
): boolean {
  return p.kind === "gasto" && Boolean(p.merchant) && Boolean(categoryId);
}
