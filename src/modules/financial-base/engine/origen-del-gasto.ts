/**
 * «Cómo llegó» un movimiento, en palabras de la persona. Puro.
 *
 * Sale de tres datos guardados: `origin` (la puerta por la que entró), `bank_code` (el banco que
 * lo confirmó por correo, si hubo aviso) y, en lo que llegó por el teléfono, `llego_por`. Devuelve null cuando no hay nada útil que decir: algo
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
  manual: "A mano",
  scanned: "Recibo",
};

/** Lo que llegó por el teléfono: el toque, la notificación o los dos. Sin el dato, fue el toque. */
function porElTelefono(llegoPor: readonly string[] | null | undefined): string[] {
  const canales = llegoPor?.length ? llegoPor : ["toque"];
  return [
    ...(canales.includes("toque") ? ["Apple Pay"] : []),
    ...(canales.some((c) => c.startsWith("notificacion")) ? ["Notificación del teléfono"] : []),
  ];
}

/** «Apple Pay», «Apple Pay y correo de BAC», «Apple Pay, notificación del teléfono y correo de BAC». */
function enLista(partes: string[]): string {
  const [primera = "", ...resto] = partes;
  const otras = resto.map((p) => p.charAt(0).toLowerCase() + p.slice(1));
  const ultima = otras.pop();
  return ultima ? `${[primera, ...otras].join(", ")} y ${ultima}` : primera;
}

export function origenDelGasto(
  origin: string | null | undefined,
  bankCode: string | null | undefined,
  llegoPor?: readonly string[] | null,
): string | null {
  const delTelefono = origin === "apple_wallet";
  const puerta = origin ? PUERTAS[origin] : undefined;
  const puertas = delTelefono ? porElTelefono(llegoPor) : puerta ? [puerta] : [];
  const codigo = bankCode?.trim().toUpperCase();
  if (!codigo) return delTelefono ? enLista(puertas) : null;
  return enLista([...puertas, `Correo ${deBanco(codigo)}`]);
}

/** Lo mismo para lo que espera en «Pagos por guardar»: ahí solo llegan los avisos del teléfono y los
 *  correos del banco. */
export function origenDeLoPendiente(
  sourceKind: string | null | undefined,
  bankCode: string | null | undefined,
  llegoPor?: readonly string[] | null,
): string {
  return sourceKind === "apple_wallet"
    ? (origenDelGasto("apple_wallet", bankCode, llegoPor) ?? "Apple Pay")
    : (origenDelGasto("imported", bankCode || "?") ?? "Correo de tu banco");
}
