import "server-only";

/**
 * EL AVISO DE UN GASTO QUE LLEGÓ POR EL CORREO DEL BANCO: qué se avisa, cuándo ya es tarde y qué
 * dice. Puro: el reloj entra por parámetro. Quien envía es `avisar-gastos.ts`.
 *
 * No tiene nada que ver con los avisos del ritmo: ni su candado diario, ni su tope de uno por día,
 * ni la caída a correo (el correo ya le llegó).
 */
import { createHash } from "node:crypto";
import { formatMoney } from "@/lib/format";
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

/** Los bancos que se leen son de Costa Rica: la fecha del correo es la de allá. */
const ZONA_DEL_BANCO = "America/Costa_Rica";

/** Lo que muestra en un renglón la pantalla bloqueada de un iPhone o un Android. */
export const TITULO_MAX = 40;
export const CUERPO_MAX = 45;

export interface GastoPorAvisar {
  /** La persona dueña del correo. En un hogar, solo ella recibe el aviso. */
  userId: string;
  timezone: string | null;
  /** Una por gasto: el mismo correo leído dos veces da la misma. No dice de quién ni qué es. */
  clave: string;
  recibidoMs: number;
  ocurrioEl: string;
  monto: number;
  moneda: string;
  comercio: string | null;
  /** Si ya quedó en su sobre, el nombre (null si no se pudo leer). null = falta elegirlo. */
  guardado: { sobre: string | null } | null;
  /** El correo le puso el monto a un pago de Apple Pay. */
  completoPago: boolean;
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
    userId: dueno.userId,
    timezone: dueno.timezone,
    clave: createHash("sha256")
      .update(JSON.stringify([dueno.userId, correo.id, posicion]))
      .digest("hex"),
    recibidoMs,
    ocurrioEl: m.occurredOn,
    monto: m.amount,
    moneda: m.currency,
    comercio: como.completo?.merchant ?? m.merchant,
    guardado: como.regla ? { sobre: como.regla.categoryName } : null,
    completoPago: como.completo !== null,
  };
}

/**
 * Cuánto le queda para avisarse, o 0 si ya es tarde. Cuenta desde que el banco mandó el correo, y
 * además la fecha de la compra no puede ser de un día anterior a ese plazo: un correo viejo que
 * alguien reenvía a mano llega con hora de ahora.
 */
export function restanteMs(g: GastoPorAvisar, ahora: Date): number {
  const limite = new Date(ahora.getTime() - VIGENCIA_MS);
  if (g.ocurrioEl < todayISOInTz(ZONA_DEL_BANCO, limite)) return 0;
  // La hora la pone quien manda el correo: una del futuro cuenta como recién llegado.
  const edad = Math.max(0, ahora.getTime() - g.recibidoMs);
  return Math.max(0, VIGENCIA_MS - edad);
}

/** Adónde lleva el toque: donde se ven los pagos. Cuando un pago puntual tenga su propio enlace, se
 *  arma acá (y `GastoPorAvisar` pasa a llevar qué pago es). */
export function rutaDelAviso(): string {
  return "/m/transacciones";
}

function recortar(texto: string, max: number): string {
  const letras = Array.from(texto.replace(/\s+/g, " ").trim());
  if (letras.length <= max) return letras.join("");
  return `${letras
    .slice(0, max - 1)
    .join("")
    .trimEnd()}…`;
}

type Texto = { titulo: string; cuerpo: string };

/** «₡5.600 en Comercio». El monto va siempre entero: si no cabe, se recorta el comercio. */
function tituloConDetalle(g: GastoPorAvisar): string {
  const monto = formatMoney(g.monto, g.moneda, Number.isInteger(g.monto) ? undefined : 2);
  const comercio = g.comercio?.trim();
  if (!comercio) return `Gasto de ${monto}`;
  const antes = `${monto} en `;
  return antes + recortar(comercio, Math.max(8, TITULO_MAX - antes.length));
}

/** El aviso de un gasto. Sin `conDetalle` no lleva monto, comercio ni sobre. */
export function textoDelGasto(g: GastoPorAvisar, conDetalle: boolean): Texto {
  const antes = g.completoPago && conDetalle ? "Ya tiene su monto. " : "";
  // De un pago de Apple Pay la persona ya sabía: sin detalle, lo nuevo es que llegó su monto.
  const titulo = conDetalle
    ? tituloConDetalle(g)
    : g.completoPago
      ? "Tu pago ya tiene su monto"
      : "Tenés un gasto nuevo";
  if (!g.guardado) return { titulo, cuerpo: `${antes}¿A qué sobre va?` };
  const quedo = `${antes}Quedó en `;
  const sobre = conDetalle ? g.guardado.sobre?.trim() : null;
  return {
    titulo,
    cuerpo: quedo + (sobre ? recortar(sobre, CUERPO_MAX - quedo.length) : "su sobre"),
  };
}

/** Un solo aviso para una tanda. Dice cuántos son y cuántos esperan, nunca cuánto suman. */
export function textoDelResumen(gastos: GastoPorAvisar[]): Texto {
  const faltan = gastos.filter((g) => !g.guardado).length;
  return {
    titulo: `Tenés ${gastos.length} gastos nuevos`,
    cuerpo:
      faltan === 0
        ? "Cada uno quedó en su sobre"
        : faltan === gastos.length
          ? "Falta elegir el sobre de cada uno"
          : `A ${faltan} ${faltan === 1 ? "le" : "les"} falta el sobre`,
  };
}
