/**
 * Dudas entre un aviso del banco y un pago de Apple Pay.
 *
 * Cuando es claro que son la misma compra, `une-wallet` los une solo. Acá está lo que queda en el
 * medio: podrían ser la misma, pero el comercio no se parece o la tarjeta es otra (Apple Pay a
 * veces muestra otros dígitos). Ahí se le pregunta a la persona, y solo si hay UN candidato de cada
 * lado: con dos cafés del mismo precio la pregunta confunde más de lo que ayuda.
 *
 * PURO y sin "server-only": quien llama trae las filas.
 */
import { comercioParecido } from "@/lib/ai/duplicate-guard";
import { esOtraTarjeta } from "@/lib/ingestion/email/une-wallet";
import { parecenElMismo, type Movimiento } from "@/lib/ingestion/reconcile";

/** Aviso del banco que espera en «Por revisar». */
export interface AvisoPendiente extends Movimiento {
  /** El hogar o, si no hay, la persona: nunca se compara entre cuentas. */
  cuenta: string;
  cardLast4: string | null;
  bankCode: string | null;
  /** Cuándo entró (ISO). */
  creado: string;
}

/** Dónde está el pago: ya es un gasto, espera en «Por revisar» o le falta el monto. */
export const ESTADOS_DE_PAGO = ["registrado", "pendiente", "sin_monto"] as const;
export type EstadoDePago = (typeof ESTADOS_DE_PAGO)[number];

/** Pago de Apple Pay que todavía no recibió su aviso. */
export interface PagoDeApplePay {
  id: string;
  estado: EstadoDePago;
  cuenta: string;
  /** null solo en 'sin_monto'. */
  amount: number | null;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  cardLast4: string | null;
  creado: string;
}

/** Sin monto que comparar, tienen que haber entrado casi juntos. */
const CASI_JUNTOS_MS = 60 * 60_000;

/** Lo mínimo para que puedan ser la misma compra, sin mirar todavía comercio ni tarjeta. */
function calzan(aviso: AvisoPendiente, pago: PagoDeApplePay): boolean {
  if (aviso.kind !== "gasto" || aviso.cuenta !== pago.cuenta) return false;
  if (pago.amount === null) {
    const separados = Math.abs(Date.parse(aviso.creado) - Date.parse(pago.creado));
    return aviso.occurredOn === pago.occurredOn && separados <= CASI_JUNTOS_MS;
  }
  // Sin banco no se puede anotar que el pago ya recibió su aviso.
  if (!aviso.bankCode) return false;
  // La regla de siempre (monto, moneda y ±1 día), con el comercio aparte.
  return parecenElMismo(
    { ...aviso, merchant: null },
    { ...pago, amount: pago.amount, kind: "gasto", merchant: null },
  );
}

/** ¿Hay que preguntar por este par? */
export function hayDuda(aviso: AvisoPendiente, pago: PagoDeApplePay): boolean {
  if (!calzan(aviso, pago)) return false;
  if (pago.amount === null) return true;
  return (
    !comercioParecido(aviso.merchant ?? "", pago.merchant ?? "") ||
    esOtraTarjeta(aviso.cardLast4, pago.cardLast4)
  );
}

/** El pago por el que se pregunta en cada aviso (id del aviso → pago). */
export function dudasDeApplePay(
  avisos: AvisoPendiente[],
  pagos: PagoDeApplePay[],
): Map<string, PagoDeApplePay> {
  const out = new Map<string, PagoDeApplePay>();
  for (const aviso of avisos) {
    const candidatos = pagos.filter((p) => calzan(aviso, p));
    const pago = candidatos[0];
    if (!pago || candidatos.length > 1 || !hayDuda(aviso, pago)) continue;
    if (avisos.filter((a) => calzan(a, pago)).length > 1) continue;
    out.set(aviso.id, pago);
  }
  return out;
}
