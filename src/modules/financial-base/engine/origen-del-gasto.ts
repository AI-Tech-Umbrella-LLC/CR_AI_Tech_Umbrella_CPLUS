/**
 * «Cómo llegó» un movimiento, en palabras de la persona. Puro.
 *
 * Sale de dos datos guardados: `origin` (la puerta por la que entró) y `bank_code` (el banco que
 * lo confirmó por correo, si hubo aviso). Devuelve null cuando no hay nada útil que decir: algo
 * anotado a mano o importado de un archivo, sin aviso del banco.
 */

/** Cómo se nombra cada banco, con su preposición. Los códigos son los de `CR_BANKS` (hay un test que los compara);
 *  van acá aparte para no llevar los lectores de correos al teléfono. */
const BANCOS: Record<string, string> = {
  BAC: "de BAC",
  BNCR: "del Banco Nacional",
  BCR: "del Banco de Costa Rica",
  POPULAR: "del Banco Popular",
  SCOTIA: "de Scotiabank",
  PROMERICA: "de Promerica",
  DAVIVIENDA: "de Davivienda",
  LAFISE: "de Lafise",
  CATHAY: "del Banco Cathay",
  BCT: "del Banco BCT",
  IMPROSA: "del Banco Improsa",
  GENERAL: "del Banco General",
  COOPENAE: "de Coopenae",
  COOPESERVIDORES: "de Coopeservidores",
  COOPEALIANZA: "de Coopealianza",
  COOPEANDE: "de Coopeande",
  MUCAP: "de Mucap",
  MUTUAL: "de Grupo Mutual",
  CAJA_ANDE: "de la Caja de ANDE",
  PRIVAL: "de Prival",
};

/** El banco con su preposición: «de BAC», «del Banco Nacional». */
export const deBanco = (codigo: string): string => BANCOS[codigo] ?? "de tu banco";

/** La puerta, cuando hay algo que decir de ella. */
const PUERTAS: Record<string, string> = {
  apple_wallet: "Apple Pay",
  manual: "A mano",
  scanned: "Recibo",
};

export function origenDelGasto(
  origin: string | null | undefined,
  bankCode: string | null | undefined,
): string | null {
  const puerta = origin ? PUERTAS[origin] : undefined;
  const codigo = bankCode?.trim().toUpperCase();
  if (!codigo) return origin === "apple_wallet" ? (puerta ?? null) : null;
  const banco = deBanco(codigo);
  return puerta ? `${puerta} y correo ${banco}` : `Correo ${banco}`;
}

/** Lo mismo para lo que espera en «Por revisar»: ahí solo llegan Apple Pay y los correos del banco. */
export function origenDeLoPendiente(
  sourceKind: string | null | undefined,
  bankCode: string | null | undefined,
): string {
  return sourceKind === "apple_wallet"
    ? (origenDelGasto("apple_wallet", bankCode) ?? "Apple Pay")
    : (origenDelGasto("imported", bankCode || "?") ?? "Correo de tu banco");
}
