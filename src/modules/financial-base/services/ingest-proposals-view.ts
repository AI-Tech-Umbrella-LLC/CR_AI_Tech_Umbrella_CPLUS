import "server-only";

/**
 * Lectura de la cola de propuestas de ingesta (ingest_proposals) para la bandeja
 * "Por revisar" de la app. Usa el cliente de SESIÓN → respeta RLS: el usuario solo
 * ve las propuestas de su cuenta (las policies SELECT/UPDATE son del dueño; el
 * INSERT lo hace solo el poller con service-role). Resuelve la etiqueta de tarjeta
 * por (cuenta, last4) contra account_cards.
 */
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formateadorFecha } from "@/lib/format";
import { resolveCardLabel } from "@/lib/ingestion/cards-service";
import { WALLET_SOURCE_KIND } from "@/lib/ingestion/email/une-wallet";
import { logger } from "@/lib/logger";
import { getUserTimezone } from "@/lib/time/user-time";
import {
  attachDuplicateHints,
  buscarDudas,
  type DuplicateHint,
  type PagoEnDuda,
} from "@/modules/financial-base/services/reconcile-service";
import { leerParesDistintos } from "@/modules/financial-base/services/pares-distintos-service";

/** Propuesta lista para la UI (forma plana, etiqueta de tarjeta resuelta). */
export interface PendingProposalView {
  id: string;
  kind: "gasto" | "ingreso";
  amount: number;
  currency: string;
  occurredOn: string; // YYYY-MM-DD
  merchant: string | null;
  cardLast4: string | null;
  cardLabel: string | null;
  confidence: number;
  bankCode: string | null;
  externalRef: string | null;
  /** Puerta por la que entró ('bank_notification', 'apple_wallet', …). */
  sourceKind?: string | null;
  /** Por qué caminos del teléfono llegó. */
  llegoPor?: string[] | null;
  /** Movimiento ya registrado por otra puerta que parece el mismo, o pago de Apple Pay por el que
   *  hay que preguntar (conciliador). */
  possibleDuplicate?: DuplicateHint | null;
  /** Se parece a un movimiento y, además, podría ser OTRO pago de Apple Pay: también se pregunta. */
  otraDuda?: PagoEnDuda | null;
  /** Cuándo entró (ISO): ordena lo que llegó el mismo día. */
  creado?: string;
}

const COLS =
  "id, kind, amount, currency, occurred_on, merchant, card_last4, confidence, bank_code, external_ref, source_kind, user_id, household_id, status, created_at";

type ProposalRow = {
  id: string;
  kind: "gasto" | "ingreso";
  amount: number;
  currency: string;
  occurred_on: string;
  merchant: string | null;
  card_last4: string | null;
  confidence: number;
  bank_code?: string | null;
  external_ref?: string | null;
  source_kind?: string | null;
  created_at?: string;
};

type CardRow = { last4: string; label: string; holder_name: string | null };

/** Mapea una fila + tarjetas de la cuenta a la vista (etiqueta resuelta). Puro. */
export function mapProposalRow(row: ProposalRow, cards: CardRow[]): PendingProposalView {
  const cardList = cards.map((c) => ({
    last4: c.last4,
    label: c.label,
    holderName: c.holder_name,
  }));
  return {
    id: row.id,
    kind: row.kind,
    amount: row.amount,
    currency: row.currency,
    occurredOn: row.occurred_on,
    merchant: row.merchant,
    cardLast4: row.card_last4,
    cardLabel: resolveCardLabel(cardList, row.card_last4),
    confidence: row.confidence,
    bankCode: row.bank_code ?? null,
    externalRef: row.external_ref ?? null,
    sourceKind: row.source_kind ?? null,
    ...(row.created_at ? { creado: row.created_at } : {}),
  };
}

/** Propuestas 'pending' del usuario (RLS), más antiguas primero, con etiqueta. */
export async function listMyPendingProposals(): Promise<PendingProposalView[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("ingest_proposals")
    .select(COLS)
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  // Lo de todos los días: no hay nada. Ni tarjetas ni comparaciones que ir a buscar.
  if (error || !data || data.length === 0) return [];
  // Lo pendiente siempre tiene monto (check de la base); una fila sin él no se muestra acá.
  const filas = data.flatMap((r) => (r.amount === null ? [] : [{ ...r, amount: r.amount }]));
  // Las tarjetas solo ponen su nombre: no hacen falta para comparar, así que las tres van a la par.
  const llegoPorId = data.some((r) => r.source_kind === WALLET_SOURCE_KIND)
    ? leerLlegoPor(supabase)
    : Promise.resolve(new Map<string, string[]>());
  // Conciliador: marca las que parecen un movimiento ya registrado por otra puerta.
  const respondidos = filas.length > 0 ? leerParesDistintos(supabase) : Promise.resolve(null);
  const [{ data: cardRows }, hints, dudas, llegoPor] = await Promise.all([
    supabase.from("account_cards").select("last4, label, holder_name"),
    attachDuplicateHints(
      filas.map((r) => mapProposalRow(r, [])),
      respondidos,
    ),
    llegoPorId.then((llego) =>
      buscarDudas(
        data.map((r) => ({ ...r, llego_por: llego.get(r.id) ?? null })),
        respondidos,
      ),
    ),
    llegoPorId,
  ]);
  const views = filas.map((r) => mapProposalRow(r, (cardRows ?? []) as CardRow[]));
  return views.map((v) => {
    const parecido = hints.get(v.id);
    const duda = dudas.get(v.id);
    // Si los dos hablan del mismo gasto, la pregunta sobre Apple Pay dice más. Si no, manda el que
    // ya se parece en todo.
    const elMismo = parecido && duda?.duda.pagoId === parecido.transactionId;
    return {
      ...v,
      llegoPor: llegoPor.get(v.id) ?? null,
      possibleDuplicate: (elMismo ? duda : (parecido ?? duda)) ?? null,
      ...(parecido && duda && !elMismo ? { otraDuda: duda } : {}),
    };
  });
}

/** Por qué caminos llegó cada pago del teléfono que espera. Va aparte y best-effort: sin la migración
 *  20261227000001 la columna no existe, y la bandeja sale igual (todo cuenta como Apple Pay). */
async function leerLlegoPor(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<Map<string, string[]>> {
  const { data } = await supabase
    .from("ingest_proposals")
    .select("id, llego_por")
    .eq("status", "pending")
    .not("llego_por", "is", null);
  return new Map((data ?? []).flatMap((f) => (f.llego_por ? [[f.id, f.llego_por]] : [])));
}

/** Pago de Apple Wallet que llegó sin importe: la persona lo escribe o lo completa el banco. */
export interface PagoSinMontoView {
  id: string;
  merchant: string | null;
  occurredOn: string; // YYYY-MM-DD
  /** Hora en que llegó, en la zona del perfil («3:37 p. m.»). */
  hora: string;
  /** La que se propone en el campo; se puede cambiar. */
  currency: string;
  /** Cuándo entró (ISO): ordena lo que llegó el mismo día. */
  creado?: string;
}

/** La misma zona con la que la ingesta fecha el pago cuando el perfil no tiene una. */
const TZ_POR_DEFECTO = "America/Costa_Rica";

/**
 * Pagos sin monto que ve la persona (RLS), más recientes primero. Best-effort: si algo falla
 * (o la migración 20261226000001 no está aplicada), lista vacía y la pantalla sigue igual.
 */
export async function listMisPagosSinMonto(): Promise<PagoSinMontoView[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("ingest_proposals")
      .select("id, merchant, occurred_on, currency, created_at")
      .eq("status", "sin_monto")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return [];
    const hora = formateadorFecha({
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: (await getUserTimezone()) ?? TZ_POR_DEFECTO,
    });
    return data.map((p) => ({
      id: p.id,
      merchant: p.merchant,
      occurredOn: p.occurred_on,
      hora: hora.format(new Date(p.created_at)),
      currency: p.currency,
      creado: p.created_at,
    }));
  } catch (err) {
    logger.warn("transacciones: no se pudieron leer los pagos sin monto", {
      message: err instanceof Error ? err.message : "?",
    });
    return [];
  }
}

/** Todo lo que llegó solo y espera a la persona: lo que ya tiene monto y lo que no. */
export interface PagosPorRevisar {
  proposals: PendingProposalView[];
  sinMonto: PagoSinMontoView[];
}

/**
 * La lectura de pagos de una pantalla, una sola vez por carga. Nunca falla: si algo se cae, la
 * pantalla sigue igual y solo no avisa de lo que espera.
 */
export async function leerPagosPorRevisar(): Promise<PagosPorRevisar> {
  const [proposals, sinMonto] = await Promise.all([
    listMyPendingProposals().catch((err: unknown) => {
      logger.warn("transacciones: no se pudieron leer los pagos por revisar", {
        message: err instanceof Error ? err.message : "?",
      });
      return [];
    }),
    listMisPagosSinMonto(),
  ]);
  return { proposals, sinMonto };
}

/**
 * Mapea una propuesta a la entrada de `addTransactionAction` (txnInputSchema). Puro
 * y testeable: kind tal cual (gasto/ingreso), merchantOrSource = comercio,
 * description = comercio + (· etiqueta de tarjeta si hay).
 */
export function proposalToTxnInput(p: PendingProposalView) {
  const description = `${p.merchant ?? ""}${p.cardLabel ? ` · ${p.cardLabel}` : ""}`.trim();
  return {
    kind: p.kind,
    amount: p.amount,
    currency: p.currency,
    occurredOn: p.occurredOn,
    merchantOrSource: p.merchant ?? undefined,
    description: description || (p.kind === "ingreso" ? "Ingreso" : "Gasto"),
    // Un pago de Apple Wallet conserva su puerta; el resto entró por el correo del banco.
    ...(p.sourceKind === "apple_wallet"
      ? { origin: "apple_wallet" as const, source: "apple_wallet" as const }
      : { origin: "imported" as const, source: "email" as const }),
    status: "confirmed" as const,
    confidence: p.confidence,
    ...(p.externalRef ? { externalRef: p.externalRef } : {}),
    ...(p.cardLast4 ? { cardLast4: p.cardLast4 } : {}),
    ...(p.bankCode ? { bankCode: p.bankCode } : {}),
  };
}
