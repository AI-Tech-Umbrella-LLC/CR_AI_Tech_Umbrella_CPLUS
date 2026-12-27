/**
 * Dudas entre un aviso del banco y un pago de Apple Pay.
 *
 * Cuando es claro que son la misma compra, `une-wallet` los une solo. Acá está lo que queda en el
 * medio: podrían ser la misma, pero el comercio no se parece o la tarjeta es otra (Apple Pay a
 * veces muestra otros dígitos). Ahí se le pregunta a la persona, y solo si hay UN candidato de cada
 * lado: con dos cafés del mismo precio la pregunta confunde más de lo que ayuda.
 *
 * Si la persona ya contestó «No, son dos», ese par deja de contar: no se pregunta otra vez ni estorba
 * para preguntar por otro.
 *
 * También se pregunta entre dos avisos del TELÉFONO (el toque de Apple Pay y una notificación) que
 * llegaron casi juntos con el mismo monto y no se unieron solos: `dudasDelTelefono`.
 *
 * PURO y sin "server-only": quien llama trae las filas.
 */
import { comercioParecido } from "@/lib/ai/duplicate-guard";
import { esOtraTarjeta } from "@/lib/ingestion/email/une-wallet";
import { parecenElMismo, type Movimiento } from "@/lib/ingestion/reconcile";
import { canalesDe, PARA_PREGUNTAR_MS } from "@/lib/ingestion/telefono/un-solo-gasto";

/** Aviso del banco que espera en «Por revisar». */
export interface AvisoPendiente extends Movimiento {
  /** El hogar o, si no hay, la persona: nunca se compara entre cuentas. */
  cuenta: string;
  cardLast4: string | null;
  bankCode: string | null;
  /** Cuándo entró (ISO). */
  creado: string;
  /** Solo si este aviso también llegó por el teléfono: por qué caminos. */
  llegoPor?: string[] | null;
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
  llegoPor?: string[] | null;
}

/** ¿La persona ya dijo que estos dos son compras distintas? Recibe el id del aviso y el del pago. */
export type SonDos = (avisoId: string, pagoId: string) => boolean;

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
  sonDos: SonDos = () => false,
): Map<string, PagoDeApplePay> {
  const posibles = (a: AvisoPendiente, p: PagoDeApplePay) => calzan(a, p) && !sonDos(a.id, p.id);
  const out = new Map<string, PagoDeApplePay>();
  for (const aviso of avisos) {
    const candidatos = pagos.filter((p) => posibles(aviso, p));
    const pago = candidatos[0];
    if (!pago || candidatos.length > 1 || !hayDuda(aviso, pago)) continue;
    if (avisos.filter((a) => posibles(a, pago)).length > 1) continue;
    out.set(aviso.id, pago);
  }
  return out;
}

/**
 * ¿Estos dos avisos del teléfono podrían ser la misma compra? Llegaron por caminos distintos, casi
 * juntos y con el mismo monto (o a uno le falta). Los que además se parecen en el comercio y la tarjeta
 * ya se unieron al llegar. Entre dos personas del hogar nunca se unen solos: el banco le puede avisar a
 * quien tiene la cuenta la compra que hizo la otra.
 */
export function hayDudaDelTelefono(aviso: AvisoPendiente, pago: PagoDeApplePay): boolean {
  if (aviso.id === pago.id || aviso.cuenta !== pago.cuenta || aviso.kind !== "gasto") return false;
  const suyos = canalesDe(aviso.llegoPor);
  if (canalesDe(pago.llegoPor).some((c) => suyos.includes(c))) return false;
  if (Math.abs(Date.parse(aviso.creado) - Date.parse(pago.creado)) > PARA_PREGUNTAR_MS)
    return false;
  return (
    pago.amount === null ||
    parecenElMismo(
      { ...aviso, merchant: null },
      { ...pago, amount: pago.amount, kind: "gasto", merchant: null },
    )
  );
}

/** El pago por el que se pregunta en cada aviso del teléfono. Si los dos esperan, pregunta el que llegó
 *  después: una sola pregunta por par. */
export function dudasDelTelefono(
  avisos: AvisoPendiente[],
  pagos: PagoDeApplePay[],
  sonDos: SonDos = () => false,
): Map<string, PagoDeApplePay> {
  const llegoAntes = (a: AvisoPendiente, p: PagoDeApplePay) =>
    p.estado !== "pendiente" || p.creado < a.creado || (p.creado === a.creado && p.id < a.id);
  const out = new Map<string, PagoDeApplePay>();
  for (const aviso of avisos) {
    const posibles = pagos.filter((p) => hayDudaDelTelefono(aviso, p) && !sonDos(aviso.id, p.id));
    const pago = posibles[0];
    if (pago && posibles.length === 1 && llegoAntes(aviso, pago)) out.set(aviso.id, pago);
  }
  return out;
}
