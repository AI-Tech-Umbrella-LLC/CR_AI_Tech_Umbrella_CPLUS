/**
 * Una compra, un gasto: cuándo dos avisos del teléfono son la misma compra.
 *
 * El mismo pago puede llegar por varios canales casi a la vez: el toque de Apple Pay, la notificación
 * de Wallet, la de la app del banco y un SMS. Es la misma compra si:
 *  · llegó por OTRO canal. Dos avisos del mismo canal son dos compras: dos cafés iguales dan dos toques
 *    y dos notificaciones;
 *  · entraron con 10 minutos o menos de diferencia;
 *  · tienen el mismo monto y la misma moneda (o al otro le falta el monto);
 *  · el comercio se parece y no hay dos tarjetas distintas.
 * Cada compra recibe un solo aviso de cada canal.
 *
 * Si calza el monto pero no el comercio o la tarjeta, no se decide acá: queda la pregunta «¿Es el mismo
 * pago?» (`dudas.ts`) y nada se registra solo.
 *
 * PURO. La escritura la hace `guardar_pago_del_telefono` en la base, de a uno por persona.
 */
import { comercioParecido } from "@/lib/ai/duplicate-guard";
import { parecenElMismo } from "@/lib/ingestion/reconcile";

export type Canal = "toque" | "notificacion:wallet" | "notificacion:app" | "notificacion:sms";

/** Es también el plazo de `guardar_pago_del_telefono` (migración 20261227000001). */
export const MINUTOS_ENTRE_CANALES = 10;
export const ENTRE_CANALES_MS = MINUTOS_ENTRE_CANALES * 60_000;

/** null = de antes de que hubiera otros canales: solo existía el toque. */
export const canalesDe = (llegoPor: string[] | null | undefined): string[] => llegoPor ?? ["toque"];

/** Un pago que ya está en la cola. */
export interface PagoDelTelefono {
  id: string;
  amount: number | null;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  cardLast4: string | null;
  externalRef: string | null;
  llegoPor: string[] | null;
  /** Cuándo entró (ISO). */
  creado: string;
}

/** El que está llegando. */
export interface PagoQueLlega {
  canal: Canal;
  amount: number | null;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  cardLast4: string | null;
}

export type Pareja =
  /** Es esta compra. */
  | { tipo: "misma"; pago: PagoDelTelefono }
  /** Podría ser otra que ya está: que no se registre sola. */
  | { tipo: "duda" }
  | { tipo: "nueva" };

const otraTarjeta = (a: string | null, b: string | null) => Boolean(a && b && a !== b);

export function buscarPareja(
  llega: PagoQueLlega,
  recientes: PagoDelTelefono[],
  ahoraMs: number,
): Pareja {
  const libres = recientes
    .filter(
      (p) =>
        !canalesDe(p.llegoPor).includes(llega.canal) &&
        Math.abs(ahoraMs - Date.parse(p.creado)) <= ENTRE_CANALES_MS,
    )
    .sort((a, b) => Date.parse(a.creado) - Date.parse(b.creado));
  const mismoMonto = (p: PagoDelTelefono, conComercio: boolean) =>
    p.amount !== null &&
    llega.amount !== null &&
    parecenElMismo(
      {
        ...llega,
        id: "",
        kind: "gasto",
        amount: llega.amount,
        ...(conComercio ? {} : { merchant: null }),
      },
      { ...p, kind: "gasto", amount: p.amount },
    );
  const faltaUnMonto = (p: PagoDelTelefono) => p.amount === null || llega.amount === null;

  const misma =
    libres.find((p) => mismoMonto(p, true) && !otraTarjeta(p.cardLast4, llega.cardLast4)) ??
    libres.find(
      (p) =>
        faltaUnMonto(p) &&
        comercioParecido(p.merchant ?? "", llega.merchant ?? "") &&
        !otraTarjeta(p.cardLast4, llega.cardLast4),
    );
  if (misma) return { tipo: "misma", pago: misma };
  return { tipo: libres.some((p) => faltaUnMonto(p) || mismoMonto(p, false)) ? "duda" : "nueva" };
}
