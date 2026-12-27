import "server-only";

/**
 * Conciliador de ingesta (nivel B: avisar y UNIR).
 *
 *  · attachDuplicateHints: para cada propuesta pendiente busca un movimiento ya
 *    registrado que parezca el mismo (recibo, manual, importado…). La bandeja
 *    «Por revisar» lo muestra ANTES de confirmar.
 *  · mergeProposalIntoTransaction: «Sí, es el mismo» → el movimiento existente
 *    gana lo que trae el banco (referencia, último-4, banco) y la propuesta queda
 *    `merged` apuntando a él. No se crea nada nuevo.
 *  · buscarDudas / unirAvisoConPago: un aviso del banco y un pago de Apple Pay que podrían ser la
 *    misma compra, pero no es claro. Se le pregunta a la persona y, si dice que sí, se unen.
 *  · autoMergePendingProposal: el camino inverso. Al registrar a mano / por
 *    recibo / por importación, si hay una propuesta pendiente que parece la misma,
 *    se une sola y se le avisa a la persona.
 *
 * Lo que la persona ya contestó con «No, son dos» (`pares-distintos-service`) no se vuelve a preguntar
 * ni se une solo.
 *
 * Sesión + RLS: solo las filas del hogar. La decisión de "parece el mismo" vive
 * en src/lib/ingestion/reconcile.ts (pura).
 */
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { householdMemberIds } from "@/lib/household/active";
import { logger } from "@/lib/logger";
import { formatMoney } from "@/lib/format";
import { fechaLegible } from "@/lib/ai/fecha-natural";
import { getPrimaryCurrency } from "@/modules/financial-base/services/base-service";
import {
  buscarCandidato,
  pareceRepetido,
  parecenElMismo,
  ventanaDeFechas,
  type Movimiento,
  type MovimientoYaRegistrado,
} from "@/lib/ingestion/reconcile";
import {
  dudasDeApplePay,
  dudasDelTelefono,
  hayDuda,
  hayDudaDelTelefono,
  type AvisoPendiente,
  type EstadoDePago,
  type PagoDeApplePay,
} from "@/lib/ingestion/dudas";
import {
  almacenDescarte,
  esOtraTarjeta,
  WALLET_SOURCE_KIND,
} from "@/lib/ingestion/email/une-wallet";
import { canalesDe } from "@/lib/ingestion/telefono/un-solo-gasto";
import {
  leerParesDistintos,
  type YaSonDos,
} from "@/modules/financial-base/services/pares-distintos-service";
import type { PendingProposalView } from "@/modules/financial-base/services/ingest-proposals-view";
import type { IngestProposalRow, TransactionRow } from "@/lib/supabase/database.types";

/** Movimiento ya registrado que una propuesta podría estar duplicando. */
export interface MovimientoParecido {
  transactionId: string;
  description: string; // comercio o descripción, para mostrar
  amount: number;
  currency: string;
  occurredOn: string;
  duda?: undefined;
}

/** Pago de Apple Pay que podría ser este aviso del banco: hay que preguntar. */
export interface PagoEnDuda {
  duda: { pagoId: string; estado: EstadoDePago };
  /** Comercio que mandó Apple Pay. */
  description: string | null;
  /** null = el pago llegó sin monto. */
  amount: number | null;
  currency: string;
  occurredOn: string;
  /** Ese pago lo avisó una notificación del teléfono y no el toque de Apple Pay. */
  porNotificacion?: true;
}

export type DuplicateHint = MovimientoParecido | PagoEnDuda;

type TxnLite = {
  id: string;
  kind: string;
  amount: number;
  currency: string;
  occurred_on: string;
  merchant_or_source: string | null;
  description: string | null;
  external_ref: string | null;
  linked_kind: string | null;
  income_source_id: string | null;
  category_id: string | null;
  origin: string | null;
  source: string | null;
};

const TXN_COLS =
  "id, kind, amount, currency, occurred_on, merchant_or_source, description, external_ref, linked_kind, income_source_id, category_id, origin, source";

function toMovimiento(
  t: TxnLite,
): MovimientoYaRegistrado & { label: string; ref: string | null; aMano: boolean } {
  // «Pago — Préstamo del carro» y «Salario» son nombres que pone la app, no el comercio: compararlos
  // con el texto del banco daba distinto, y el aviso del mismo pago se registraba otra vez.
  const nombrePropio = (t.linked_kind ?? "none") !== "none" || t.income_source_id != null;
  return {
    id: t.id,
    kind: t.kind as "gasto" | "ingreso",
    amount: Number(t.amount),
    currency: t.currency,
    occurredOn: t.occurred_on,
    merchant: nombrePropio ? null : (t.merchant_or_source ?? t.description ?? null),
    categoryId: t.category_id,
    aMano: t.origin === "manual" && (t.source ?? "manual") === "manual",
    delBanco: t.source === "email" || t.origin === WALLET_SOURCE_KIND,
    label: t.merchant_or_source ?? t.description ?? "Movimiento",
    ref: t.external_ref,
  };
}

const POR_CONSULTA = 1000;

/** Movimientos del hogar dentro de una ventana de fechas (para comparar). */
async function movimientosEnVentana(desde: string, hasta: string) {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const memberIds = await householdMemberIds(supabase, user.id);
  // De a mil: es lo más que devuelve la base por consulta.
  const filas: TxnLite[] = [];
  for (let inicio = 0; ; inicio += POR_CONSULTA) {
    const { data, error } = await supabase
      .from("transactions")
      .select(TXN_COLS)
      .in("user_id", memberIds)
      .in("kind", ["gasto", "ingreso"])
      .gte("occurred_on", desde)
      .lte("occurred_on", hasta)
      .order("id")
      .range(inicio, inicio + POR_CONSULTA - 1);
    if (error) throw new Error(error.message);
    filas.push(...((data ?? []) as TxnLite[]));
    if ((data ?? []).length < POR_CONSULTA) return filas.map(toMovimiento);
  }
}

/** Lo que se está por registrar. Sin comercio, mandan monto, moneda y fecha. */
export interface PorRegistrar {
  kind: "gasto" | "ingreso";
  amount: number;
  currency: string;
  occurredOn: string;
  merchant?: string | null;
  categoryId?: string | null;
}

/** El movimiento del hogar que esto parece repetir, o null. Si no se puede leer, null: no poder
 *  comparar no puede impedir registrar. */
export async function buscarRepetido(nuevo: PorRegistrar): Promise<MovimientoParecido | null> {
  const ventana = ventanaDeFechas([nuevo]);
  if (!ventana) return null;
  try {
    const existentes = await movimientosEnVentana(ventana.desde, ventana.hasta);
    const cand = { ...nuevo, id: "", merchant: nuevo.merchant ?? null };
    const m = existentes.find((e) => pareceRepetido(cand, e));
    return m
      ? {
          transactionId: m.id,
          description: m.label,
          amount: m.amount,
          currency: m.currency,
          occurredOn: m.occurredOn,
        }
      : null;
  } catch (err) {
    logger.warn("conciliador: no se pudo revisar si ya estaba", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
}

export type AvisoDeRepetido = { ok: false; repetido: true; message: string };

/**
 * La guarda de todos los formularios que registran plata: si ya parece estar, devuelve la pregunta y
 * no se escribe nada. La persona responde guardando otra vez, que llega con `allowDuplicate` (lo pone
 * `sinRepetir` en el cliente). `carga` es lo que mandó el formulario, sin validar.
 */
export async function avisoDeRepetido(
  carga: unknown,
  nuevo: Omit<PorRegistrar, "currency"> & { currency?: string },
): Promise<AvisoDeRepetido | null> {
  if ((carga as { allowDuplicate?: unknown } | null)?.allowDuplicate === true) return null;
  const currency = nuevo.currency ?? (await getPrimaryCurrency());
  const ya = await buscarRepetido({ ...nuevo, currency });
  if (!ya) return null;
  return {
    ok: false,
    repetido: true,
    message:
      `Ya tenés un ${nuevo.kind} de ${formatMoney(ya.amount, ya.currency)} el ` +
      `${fechaLegible(ya.occurredOn)}: «${ya.description}». Si es otro, guardá de nuevo.`,
  };
}

/** Pista de duplicado por propuesta (id → hint). Best-effort: si falla, vacío. `respondidos` es lo que
 *  la persona ya dijo que son dos; sin pasarlo, se lee acá. */
export async function attachDuplicateHints(
  proposals: PendingProposalView[],
  respondidos?: Promise<YaSonDos | null>,
): Promise<Map<string, MovimientoParecido>> {
  const out = new Map<string, MovimientoParecido>();
  const ventana = ventanaDeFechas(proposals);
  if (!ventana) return out;
  try {
    const [existentes, sonDos] = await Promise.all([
      movimientosEnVentana(ventana.desde, ventana.hasta),
      respondidos ?? createSupabaseServerClient().then(leerParesDistintos),
    ]);
    // Lo anotado a mano no se llama como lo llama el banco: ahí el nombre distinto no dice nada.
    const comparables = existentes.map((e) => (e.aMano ? { ...e, merchant: null } : e));
    for (const p of proposals) {
      const cand: Movimiento = {
        id: p.id,
        kind: p.kind,
        amount: p.amount,
        currency: p.currency,
        occurredOn: p.occurredOn,
        merchant: p.merchant,
      };
      const m = buscarCandidato(
        cand,
        sonDos
          ? comparables.filter((e) => !sonDos({ id: p.id, ref: p.externalRef }, e))
          : comparables,
      );
      if (m) {
        out.set(p.id, {
          transactionId: m.id,
          description: m.label,
          amount: m.amount,
          currency: m.currency,
          occurredOn: m.occurredOn,
        });
      }
    }
  } catch (err) {
    logger.warn("conciliador: no se pudieron buscar duplicados", {
      message: err instanceof Error ? err.message : "?",
    });
  }
  return out;
}

/**
 * «Sí, es el mismo»: la propuesta se funde con el movimiento. Claim atómico sobre
 * la propuesta (solo pending → merged); el movimiento se enriquece con lo que no
 * tenía. RLS garantiza que ambos son del hogar.
 */
export async function mergeProposalIntoTransaction(
  proposalId: string,
  transactionId: string,
): Promise<{ ok: boolean; message?: string }> {
  await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: txn } = await supabase
    .from("transactions")
    .select(`${TXN_COLS}, card_last4, bank_code`)
    .eq("id", transactionId)
    .maybeSingle();
  if (!txn) return { ok: false, message: "Ese movimiento ya no existe." };

  const { data: claimed } = await supabase
    .from("ingest_proposals")
    .update({ status: "merged", merged_into: transactionId })
    .eq("id", proposalId)
    .eq("status", "pending")
    .select("id, external_ref, card_last4, bank_code, merchant")
    .maybeSingle();
  if (!claimed) return { ok: false, message: "Ese pago ya no está disponible." };

  const t = txn as TxnLite & { card_last4: string | null; bank_code: string | null };
  const patch: Partial<TransactionRow> = {};
  if (!t.external_ref && claimed.external_ref) patch.external_ref = claimed.external_ref;
  if (!t.card_last4 && claimed.card_last4) patch.card_last4 = claimed.card_last4;
  if (!t.bank_code && claimed.bank_code) patch.bank_code = claimed.bank_code;
  if (!t.merchant_or_source && claimed.merchant) patch.merchant_or_source = claimed.merchant;
  if (Object.keys(patch).length > 0) {
    const { error } = await supabase.from("transactions").update(patch).eq("id", transactionId);
    if (error) {
      logger.warn("conciliador: no se pudo enriquecer el movimiento", { message: error.message });
    }
  }
  return { ok: true };
}

// ── Dudas: un aviso del banco y un pago de Apple Pay que podrían ser la misma compra ────────────

/** Lo que hace falta de la cola para comparar. */
export const COLS_PARA_DUDAS =
  "id, user_id, household_id, kind, amount, currency, occurred_on, merchant, card_last4, confidence, bank_code, external_ref, source_kind, status, created_at";
export type FilaParaDudas = Pick<
  IngestProposalRow,
  | "id"
  | "user_id"
  | "household_id"
  | "kind"
  | "amount"
  | "currency"
  | "occurred_on"
  | "merchant"
  | "card_last4"
  | "confidence"
  | "bank_code"
  | "external_ref"
  | "source_kind"
  | "status"
  | "created_at"
> & { llego_por?: string[] | null };

/** ¿La fila es un aviso del teléfono (el toque de Apple Pay o una notificación)? */
const esDelTelefono = (f: Pick<FilaParaDudas, "source_kind">) =>
  f.source_kind === WALLET_SOURCE_KIND;

/** Un aviso que espera en «Pagos por guardar», del correo o del teléfono. */
function comoAviso(f: FilaParaDudas): AvisoPendiente | null {
  if (f.status !== "pending" || f.amount === null) return null;
  return {
    id: f.id,
    cuenta: f.household_id ?? f.user_id,
    kind: f.kind,
    amount: Number(f.amount),
    currency: f.currency,
    occurredOn: f.occurred_on,
    merchant: f.merchant,
    cardLast4: f.card_last4,
    bankCode: f.bank_code,
    creado: f.created_at,
    ...(esDelTelefono(f) ? { llegoPor: f.llego_por ?? null } : {}),
  };
}

/** null si no es un pago de Apple Pay que siga esperando su aviso. */
function comoPagoPendiente(f: FilaParaDudas): PagoDeApplePay | null {
  return f.bank_code ? null : comoPagoDelTelefono(f);
}

/** Lo mismo, aunque el correo del banco ya lo haya confirmado. */
function comoPagoDelTelefono(f: FilaParaDudas): PagoDeApplePay | null {
  if (!esDelTelefono(f) || f.kind !== "gasto") return null;
  const estado =
    f.status === "sin_monto" ? "sin_monto" : f.status === "pending" ? "pendiente" : null;
  if (!estado || (estado === "pendiente" && f.amount === null)) return null;
  return {
    id: f.id,
    estado,
    cuenta: f.household_id ?? f.user_id,
    amount: estado === "sin_monto" ? null : Number(f.amount),
    currency: f.currency,
    occurredOn: f.occurred_on,
    merchant: f.merchant,
    cardLast4: f.card_last4,
    creado: f.created_at,
    llegoPor: f.llego_por ?? null,
  };
}

const COLS_GASTO =
  "id, user_id, household_id, amount, currency, occurred_on, merchant_or_source, description, card_last4, external_ref, created_at";

function comoPagoRegistrado(
  t: Pick<
    TransactionRow,
    | "id"
    | "user_id"
    | "household_id"
    | "amount"
    | "currency"
    | "occurred_on"
    | "merchant_or_source"
    | "description"
    | "card_last4"
    | "created_at"
  > & { llego_por?: string[] | null },
): PagoDeApplePay {
  return {
    id: t.id,
    estado: "registrado",
    cuenta: t.household_id ?? t.user_id,
    amount: Number(t.amount),
    currency: t.currency,
    occurredOn: t.occurred_on,
    merchant: t.merchant_or_source ?? t.description,
    cardLast4: t.card_last4,
    creado: t.created_at,
    llegoPor: t.llego_por ?? null,
  };
}

/**
 * Por qué pago de Apple Pay hay que preguntar en cada aviso (id del aviso → pago). `pendientes` es
 * lo que ya leyó la bandeja y `respondidos`, lo que la persona ya dijo que son dos. Best-effort: si
 * algo falla, no se pregunta.
 */
export async function buscarDudas(
  pendientes: FilaParaDudas[],
  respondidos: Promise<YaSonDos | null>,
): Promise<Map<string, PagoEnDuda>> {
  const out = new Map<string, PagoEnDuda>();
  const delCorreo = pendientes.filter((f) => !esDelTelefono(f)).flatMap((f) => comoAviso(f) ?? []);
  // Con un solo camino (el toque) no hay con qué confundirlo: no se busca nada de más.
  const delTelefono = pendientes.some((f) => f.llego_por?.some((c) => c !== "toque"))
    ? pendientes.filter(esDelTelefono).flatMap((f) => comoAviso(f) ?? [])
    : [];
  const ventana = ventanaDeFechas([...delCorreo, ...delTelefono].filter((a) => a.kind === "gasto"));
  if (!ventana) return out;
  try {
    const user = await requireUser();
    const supabase = await createSupabaseServerClient();
    const [sinMonto, gastos] = await Promise.all([
      supabase
        .from("ingest_proposals")
        .select(COLS_PARA_DUDAS)
        .eq("status", "sin_monto")
        .eq("source_kind", WALLET_SOURCE_KIND)
        .gte("occurred_on", ventana.desde)
        .lte("occurred_on", ventana.hasta),
      supabase
        .from("transactions")
        // «*» trae `llego_por` si la migración 20261227000001 está aplicada, y no falla si no.
        .select("*")
        .in("user_id", await householdMemberIds(supabase, user.id))
        .eq("origin", WALLET_SOURCE_KIND)
        .eq("kind", "gasto")
        .gte("occurred_on", ventana.desde)
        .lte("occurred_on", ventana.hasta),
    ]);
    // A medias no se sabe si hay un solo candidato: mejor no preguntar.
    if (sinMonto.error || gastos.error) throw new Error("lectura incompleta");
    const enCola = [...pendientes, ...(sinMonto.data ?? [])].flatMap(
      (f) => comoPagoPendiente(f) ?? [],
    );
    const unidos = await conAvisoUnido(
      supabase,
      enCola.map((p) => p.id),
    );
    const pagos = [
      ...enCola.filter((p) => !unidos.has(p.id)),
      ...(gastos.data ?? []).filter((t) => !t.bank_code).map(comoPagoRegistrado),
    ];
    const yaSonDos = await respondidos;
    const refs = new Map(
      [...pendientes, ...(sinMonto.data ?? []), ...(gastos.data ?? [])].map((f) => [
        f.id,
        f.external_ref,
      ]),
    );
    const conRef = (id: string) => ({ id, ref: refs.get(id) });
    const sonDos = (avisoId: string, pagoId: string) =>
      Boolean(yaSonDos?.(conRef(avisoId), conRef(pagoId)));
    const dudas = [
      ...dudasDeApplePay(delCorreo, pagos, sonDos),
      ...(delTelefono.length > 0
        ? dudasDelTelefono(
            delTelefono,
            [
              ...[...pendientes, ...(sinMonto.data ?? [])].flatMap(
                (f) => comoPagoDelTelefono(f) ?? [],
              ),
              ...(gastos.data ?? []).map(comoPagoRegistrado),
            ],
            sonDos,
          )
        : []),
    ];
    for (const [avisoId, p] of dudas) {
      out.set(avisoId, {
        duda: { pagoId: p.id, estado: p.estado },
        description: p.merchant,
        amount: p.amount,
        currency: p.currency,
        occurredOn: p.occurredOn,
        ...(canalesDe(p.llegoPor).includes("toque") ? {} : { porNotificacion: true as const }),
      });
    }
  } catch (err) {
    logger.warn("conciliador: no se pudieron buscar dudas", {
      message: err instanceof Error ? err.message : "?",
    });
  }
  return out;
}

const YA_NO_ESTA = "Ese movimiento ya no está disponible.";
const EL_PAGO_CAMBIO = "Ese pago ya cambió. Revisá la lista para ver cómo quedó.";
const NO_SE_PUDO = "No pudimos unir el pago. Revisá la lista y probá de nuevo.";

type Cliente = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** De estos pagos en la cola, los que ya tienen un aviso unido aunque no se les haya anotado el
 *  banco (el poller une primero y completa después). */
async function conAvisoUnido(supabase: Cliente, pagoIds: string[]): Promise<Set<string>> {
  if (pagoIds.length === 0) return new Set();
  const { data, error } = await supabase
    .from("ingest_proposals")
    .select("merged_into_proposal")
    .eq("status", "merged")
    .in("merged_into_proposal", pagoIds);
  if (error) throw new Error(error.code);
  return new Set((data ?? []).flatMap((f) => f.merged_into_proposal ?? []));
}

/** ¿El aviso quedó unido a este pago? Para cuando la marca se guardó pero la respuesta se cortó. */
async function quedoUnido(supabase: Cliente, avisoId: string, pagoId: string): Promise<boolean> {
  const { data } = await supabase
    .from("ingest_proposals")
    .select("merged_into, merged_into_proposal")
    .eq("id", avisoId)
    .maybeSingle();
  return data?.merged_into === pagoId || data?.merged_into_proposal === pagoId;
}

/**
 * «Sí, es el mismo»: el aviso del banco se une al pago de Apple Pay. No crea ningún gasto.
 *
 * Primero se reclama el pago (atómico: solo si sigue esperando su aviso) y el aviso se marca al
 * final. Si esa marca falla, el pago vuelve a como estaba y el aviso sigue pendiente: queda la
 * pregunta, no un gasto de menos. El par se vuelve a comprobar con lo que hay en la base; lo que
 * manda la pantalla solo dice cuál es.
 */
export async function unirAvisoConPago(
  avisoId: string,
  pagoId: string,
  estado: EstadoDePago,
): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: filaAviso } = await supabase
    .from("ingest_proposals")
    .select("*")
    .eq("id", avisoId)
    .maybeSingle();
  const aviso = filaAviso ? comoAviso(filaAviso) : null;
  if (!filaAviso || !aviso) return { ok: false, message: YA_NO_ESTA };
  if (esDelTelefono(filaAviso)) {
    return unirDosDelTelefono(supabase, aviso, pagoId, estado, user.id);
  }

  if (estado === "registrado") {
    const { data: gasto } = await supabase
      .from("transactions")
      .select(COLS_GASTO)
      .eq("id", pagoId)
      .in("user_id", await householdMemberIds(supabase, user.id))
      .eq("origin", WALLET_SOURCE_KIND)
      .eq("kind", "gasto")
      .is("bank_code", null)
      .maybeSingle();
    if (!gasto || !aviso.bankCode || !hayDuda(aviso, comoPagoRegistrado(gasto))) {
      return { ok: false, message: EL_PAGO_CAMBIO };
    }
    const { data: reclamado } = await supabase
      .from("transactions")
      .update({ bank_code: aviso.bankCode })
      .eq("id", pagoId)
      .is("bank_code", null)
      .select("id")
      .maybeSingle();
    if (!reclamado) return { ok: false, message: EL_PAGO_CAMBIO };
    const unido = await mergeProposalIntoTransaction(avisoId, pagoId).catch(() => null);
    if (unido?.ok || (await quedoUnido(supabase, avisoId, pagoId))) return { ok: true };
    await avisarSiFalla(
      supabase
        .from("transactions")
        .update({ bank_code: null })
        .eq("id", pagoId)
        .eq("bank_code", aviso.bankCode),
    );
    return { ok: false, message: NO_SE_PUDO };
  }

  const { data: filaPago } = await supabase
    .from("ingest_proposals")
    .select(COLS_PARA_DUDAS)
    .eq("id", pagoId)
    .maybeSingle();
  const pago = filaPago ? comoPagoPendiente(filaPago) : null;
  if (
    !filaPago ||
    !pago ||
    pago.estado !== estado ||
    !hayDuda(aviso, pago) ||
    (await conAvisoUnido(supabase, [pagoId])).has(pagoId)
  ) {
    return { ok: false, message: EL_PAGO_CAMBIO };
  }

  // Lo que el pago recibe del aviso. La tarjeta, solo si le faltaba; el monto, solo si no tenía.
  const { data: reclamado } = await supabase
    .from("ingest_proposals")
    .update({
      ...(aviso.bankCode ? { bank_code: aviso.bankCode } : {}),
      ...(!pago.cardLast4 && aviso.cardLast4 ? { card_last4: aviso.cardLast4 } : {}),
      ...(estado === "sin_monto"
        ? {
            amount: aviso.amount,
            currency: aviso.currency,
            confidence: filaAviso.confidence,
            status: "pending" as const,
          }
        : {}),
    })
    .eq("id", pagoId)
    .eq("status", filaPago.status)
    .is("bank_code", null)
    .select("id")
    .maybeSingle();
  if (!reclamado) return { ok: false, message: EL_PAGO_CAMBIO };

  const { data: unido } = await supabase
    .from("ingest_proposals")
    .update({ status: "merged", merged_into_proposal: pagoId })
    .eq("id", avisoId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (unido || (await quedoUnido(supabase, avisoId, pagoId))) {
    // Si en el medio alguien descartó el pago, el aviso vuelve a «Por revisar»: es el mismo
    // cuidado que tiene el descarte, que en ese momento todavía no veía este aviso.
    const { data: ahora } = await supabase
      .from("ingest_proposals")
      .select("status")
      .eq("id", pagoId)
      .maybeSingle();
    if (ahora?.status !== "discarded") return { ok: true };
    await almacenDescarte(supabase, logger).liberarAvisos(pagoId);
    return { ok: false, message: EL_PAGO_CAMBIO };
  }

  await avisarSiFalla(
    supabase
      .from("ingest_proposals")
      .update({
        bank_code: null,
        card_last4: filaPago.card_last4,
        amount: filaPago.amount,
        currency: filaPago.currency,
        confidence: filaPago.confidence,
        status: filaPago.status,
      })
      .eq("id", pagoId)
      .eq("status", "pending"),
  );
  return { ok: false, message: NO_SE_PUDO };
}

/**
 * «Sí, es el mismo», entre dos avisos del teléfono. Al revés que con el correo, primero se reclama el
 * aviso: así no lo puede confirmar nadie en el medio. Queda 'merged' sin apuntar a la fila del pago,
 * porque no es un correo que tenga que volver si después descartan ese pago.
 */
async function unirDosDelTelefono(
  supabase: Cliente,
  aviso: AvisoPendiente,
  pagoId: string,
  estado: EstadoDePago,
  userId: string,
): Promise<{ ok: boolean; message?: string }> {
  const registrado = estado === "registrado";
  const { data: filaPago } = registrado
    ? { data: null }
    : await supabase.from("ingest_proposals").select("*").eq("id", pagoId).maybeSingle();
  const { data: gasto } = registrado
    ? await supabase
        .from("transactions")
        .select("*")
        .eq("id", pagoId)
        .in("user_id", await householdMemberIds(supabase, userId))
        .eq("origin", WALLET_SOURCE_KIND)
        .eq("kind", "gasto")
        .maybeSingle()
    : { data: null };
  const pago = gasto ? comoPagoRegistrado(gasto) : filaPago ? comoPagoDelTelefono(filaPago) : null;
  if (!pago || pago.estado !== estado || !hayDudaDelTelefono(aviso, pago)) {
    return { ok: false, message: EL_PAGO_CAMBIO };
  }

  const { data: reclamado } = await supabase
    .from("ingest_proposals")
    .update({ status: "merged", ...(gasto ? { merged_into: gasto.id } : {}) })
    .eq("id", aviso.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!reclamado) return { ok: false, message: YA_NO_ESTA };

  // Lo que el pago recibe: por dónde más llegó y solo lo que le faltaba.
  const suma = {
    llego_por: [...new Set([...canalesDe(pago.llegoPor), ...canalesDe(aviso.llegoPor)])],
    ...(!pago.cardLast4 && aviso.cardLast4 ? { card_last4: aviso.cardLast4 } : {}),
    ...(!pago.merchant && aviso.merchant
      ? gasto
        ? { merchant_or_source: aviso.merchant }
        : { merchant: aviso.merchant }
      : {}),
    ...(!(gasto ?? filaPago)?.bank_code && aviso.bankCode ? { bank_code: aviso.bankCode } : {}),
  };
  const { data: listo } = gasto
    ? await supabase.from("transactions").update(suma).eq("id", gasto.id).select("id").maybeSingle()
    : await supabase
        .from("ingest_proposals")
        .update({
          ...suma,
          ...(estado === "sin_monto"
            ? { amount: aviso.amount, currency: aviso.currency, status: "pending" as const }
            : {}),
        })
        .eq("id", pagoId)
        .eq("status", estado === "sin_monto" ? "sin_monto" : "pending")
        .select("id")
        .maybeSingle();
  if (listo) {
    // Un correo del banco que ya se había unido al aviso sigue al pago: si después lo descartan, tiene
    // que volver a «Pagos por guardar».
    if (aviso.bankCode) {
      await avisarSiFalla(
        supabase
          .from("ingest_proposals")
          .update(
            gasto
              ? { merged_into: gasto.id, merged_into_proposal: null }
              : { merged_into_proposal: pagoId },
          )
          .eq("merged_into_proposal", aviso.id)
          .eq("status", "merged"),
      );
    }
    return { ok: true };
  }

  // El pago cambió en el medio: el aviso vuelve a «Pagos por guardar».
  await avisarSiFalla(
    supabase
      .from("ingest_proposals")
      .update({ status: "pending", merged_into: null })
      .eq("id", aviso.id)
      .eq("status", "merged"),
  );
  return { ok: false, message: EL_PAGO_CAMBIO };
}

/** Devolver el pago a como estaba es lo último que se intenta: si no se puede, queda en el log. */
async function avisarSiFalla(q: PromiseLike<{ error: { code: string } | null }>): Promise<void> {
  const { error } = await q;
  if (error) {
    logger.warn("conciliador: un pago no volvió a como estaba", { code: error.code });
  }
}

/** Lo que se acaba de registrar por otra puerta (manual, recibo, chat, importación). */
export interface CreatedForReconcile {
  id: string;
  kind: "gasto" | "ingreso";
  amount: number;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  /** Lo que ya se sabe de lo creado: por dónde entró, con qué tarjeta y si el banco ya lo avisó. */
  source?: string | null;
  cardLast4?: string | null;
  bankCode?: string | null;
  externalRef?: string | null;
}

export interface AutoMerged {
  proposalId: string;
  merchant: string | null;
  amount: number;
  currency: string;
}

/**
 * Camino inverso: si hay una propuesta pendiente que parece este movimiento, se
 * une sola (merged) y el movimiento gana la referencia del banco. Best-effort y
 * silencioso ante errores: nunca hace fallar el alta que ya ocurrió.
 *
 * No une lo que serían dos gastos: otra tarjeta; dos pagos de Apple Pay entre sí (dos cafés
 * iguales); un segundo aviso a un pago de Apple Pay que ya recibió el suyo; ni el par que la persona ya
 * dijo que son dos. Si eso último no se puede leer, tampoco une: queda la pregunta.
 */
export async function autoMergePendingProposal(
  created: CreatedForReconcile,
): Promise<AutoMerged | null> {
  const esDeWallet = created.source === WALLET_SOURCE_KIND;
  if (esDeWallet && created.bankCode) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const ventana = ventanaDeFechas([created])!;
    const { data } = await supabase
      .from("ingest_proposals")
      .select(
        "id, kind, amount, currency, occurred_on, merchant, external_ref, card_last4, bank_code, source_kind",
      )
      .eq("status", "pending")
      .eq("kind", created.kind)
      .gte("occurred_on", ventana.desde)
      .lte("occurred_on", ventana.hasta);
    // Lo pendiente siempre tiene monto (check de la base); una fila sin él no se compara.
    const pendientes = (data ?? []).flatMap((p) =>
      p.amount === null
        ? []
        : [
            {
              id: p.id as string,
              kind: p.kind as "gasto" | "ingreso",
              amount: Number(p.amount),
              currency: p.currency as string,
              occurredOn: p.occurred_on as string,
              merchant: (p.merchant as string | null) ?? null,
              external_ref: (p.external_ref as string | null) ?? null,
              card_last4: (p.card_last4 as string | null) ?? null,
              bank_code: (p.bank_code as string | null) ?? null,
              source_kind: p.source_kind,
            },
          ],
    );
    const candidatos = pendientes.filter(
      (p) =>
        parecenElMismo(created, p) &&
        !esOtraTarjeta(created.cardLast4, p.card_last4) &&
        !(esDeWallet && p.source_kind === WALLET_SOURCE_KIND),
    );
    if (candidatos.length === 0) return null;
    // Solo se pregunta por pagos de Apple Pay: lo demás no tiene respuesta guardada.
    const sonDos = esDeWallet ? await leerParesDistintos(supabase) : () => false;
    if (!sonDos) return null;
    const creado = { id: created.id, ref: created.externalRef };
    const match = candidatos.find((p) => !sonDos(creado, { id: p.id, ref: p.external_ref }));
    if (!match) return null;

    const { data: claimed } = await supabase
      .from("ingest_proposals")
      .update({ status: "merged", merged_into: created.id })
      .eq("id", match.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (!claimed) return null;

    const patch: Partial<TransactionRow> = {};
    if (match.external_ref) patch.external_ref = match.external_ref;
    if (match.card_last4) patch.card_last4 = match.card_last4;
    if (match.bank_code) patch.bank_code = match.bank_code;
    if (Object.keys(patch).length > 0) {
      await supabase.from("transactions").update(patch).eq("id", created.id);
    }
    return {
      proposalId: match.id,
      merchant: match.merchant,
      amount: match.amount,
      currency: match.currency,
    };
  } catch (err) {
    logger.warn("conciliador: unión automática fallida", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
}
