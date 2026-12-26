import type { DuplicateHint } from "@/modules/financial-base/services/reconcile-service";

/** Por qué par se pregunta en una fila de «Por revisar». Contestar uno no calla otro que aparezca
 *  después. Aparte, para no llevar la pregunta entera a la carga inicial de /m. */
export const clavePregunta = (id: string, con: DuplicateHint | null | undefined): string =>
  `${id}:${con?.duda ? con.duda.pagoId : con?.transactionId}`;
