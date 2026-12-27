import "server-only";

/**
 * QUÉ GASTO DEL CORREO DEL BANCO SE AVISA, y cuándo ya es tarde. Puro: el reloj entra por parámetro.
 * Quien envía es `avisar-gastos.ts`; lo que dice, `texto-de-gasto.ts`.
 *
 * No tiene nada que ver con los avisos del ritmo: ni su candado diario, ni su tope de uno por día,
 * ni la caída a correo (el correo ya le llegó).
 */
import { createHash } from "node:crypto";
import { compraSeCayo } from "@/lib/ingestion/email/registra-solo";
import type { ComoQuedo } from "@/lib/ingestion/email/une-wallet";
import { isDeclinedNotification } from "@/lib/ingestion/sources/common";
import type { RawMovement } from "@/lib/ingestion/types";
import { todayISOInTz } from "@/lib/time/user-time-core";

/**
 * Pasadas estas horas desde que el banco mandó el correo, no se avisa. El correo se lee cada 5
 * minutos: en un día normal sobran. Tres horas cubren una caída del buzón o un banco lento, y dejan
 * afuera lo que alguien reenvía de ayer.
 */
export const VIGENCIA_MS = 3 * 60 * 60 * 1000;

/** Hasta tres gastos en una lectura salen uno por uno; con cuatro o más sale un solo aviso que los
 *  resume. En 5 minutos es raro juntar más de dos o tres compras: cuatro ya es una tanda. */
export const MAX_SUELTOS = 3;

/** Los bancos que se leen son de Costa Rica: la fecha del correo es la de allá. Es también la zona de
 *  quien no tiene la suya guardada. */
export const ZONA_POR_DEFECTO = "America/Costa_Rica";

/** Lo que hace falta para avisar. A propósito, sin monto, comercio ni sobre: no llegan al envío. */
export interface GastoPorAvisar {
  /** La persona dueña del correo. En un hogar, solo ella recibe el aviso. */
  userId: string;
  timezone: string | null;
  /** Una por gasto: el mismo correo leído dos veces da la misma. No dice de quién ni qué es. */
  clave: string;
  /** El aviso del banco guardado, para saber en la mañana si todavía espera su sobre. */
  avisoId: string;
  recibidoMs: number;
  ocurrioEl: string;
  guardado: boolean;
  /** El correo le puso el monto a un pago de Apple Pay. */
  completoPago: boolean;
}

export function hashDe(...partes: (string | number)[]): string {
  return createHash("sha256").update(JSON.stringify(partes)).digest("hex");
}

/** El gasto a avisar, o null si no corresponde: un ingreso, una compra que no quedó en pie o un
 *  correo sin hora de llegada. */
export function gastoPorAvisar(
  m: RawMovement,
  posicion: number,
  como: ComoQuedo,
  dueno: { userId: string; timezone: string | null },
  correo: { id: string; receivedAt: string | null },
): GastoPorAvisar | null {
  if (m.kind !== "gasto") return null;
  if (m.rawText && (isDeclinedNotification(m.rawText) || compraSeCayo(m.rawText))) return null;
  const recibidoMs = Date.parse(correo.receivedAt ?? "");
  if (Number.isNaN(recibidoMs)) return null;
  return {
    ...como,
    userId: dueno.userId,
    timezone: dueno.timezone,
    clave: hashDe(dueno.userId, correo.id, posicion),
    recibidoMs,
    ocurrioEl: m.occurredOn,
  };
}

/**
 * Cuánto le queda para avisarse, o 0 si ya es tarde. Cuenta desde que el banco mandó el correo, y
 * además la fecha de la compra no puede ser de un día anterior a ese plazo: un correo viejo que
 * alguien reenvía a mano llega con hora de ahora.
 */
export function restanteMs(g: GastoPorAvisar, ahora: Date): number {
  const limite = new Date(ahora.getTime() - VIGENCIA_MS);
  if (g.ocurrioEl < todayISOInTz(ZONA_POR_DEFECTO, limite)) return 0;
  // La hora la pone quien manda el correo: una del futuro cuenta como recién llegado.
  const edad = Math.max(0, ahora.getTime() - g.recibidoMs);
  return Math.max(0, VIGENCIA_MS - edad);
}

/** Adónde lleva el toque: donde se ven los pagos. Cuando un pago puntual tenga su propio enlace, se
 *  arma acá con `avisoId`. */
export function rutaDelAviso(): string {
  return "/m/transacciones";
}
