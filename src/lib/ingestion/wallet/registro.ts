import "server-only";

/**
 * Registro de un pago con service-role, compartido por las puertas que lo necesitan: la ruta
 * `/api/ingest/wallet` (el pago trae monto y hay regla) y el poller de correo (el aviso del banco
 * le puso el monto a un pago que llegó sin él, o es una compra que se registra sola).
 *
 * El service-role salta RLS: todo va atado al `userId` que recibe, que es la persona DUEÑA DEL
 * PAGO (o del correo). Las reglas y los ajustes son de cada quien, nunca los de otro miembro del hogar.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { getActiveHouseholdId, householdMemberIds } from "@/lib/household/active";
import type { Movimiento } from "@/lib/ingestion/reconcile";
import {
  movimientosComparables,
  WALLET_SOURCE_KIND,
  type Guardado,
  type PagoSinMonto,
  type PagoWallet,
  type WalletAjustes,
  type WalletRegla,
} from "@/lib/ingestion/wallet/ingest";
import { PARA_PREGUNTAR_MS, type PagoDelTelefono } from "@/lib/ingestion/telefono/un-solo-gasto";
import { logger } from "@/lib/logger";
// Rutas directas y no el barrel: el poller se importa desde Configuración, y el barrel de
// financial-base arrastra componentes con gráficos.
import { findMatchingRuleForUser } from "@/modules/financial-base/services/rules-service";
import { createTransaction } from "@/modules/financial-base/services/transaction-service";

type Db = SupabaseClient<Database>;

/** Preferencias de Apple Wallet de la persona. null = no se pudieron leer. */
export async function ajustesWallet(db: Db, userId: string): Promise<WalletAjustes | null> {
  const { data, error } = await db
    .from("user_settings")
    .select("wallet_import_enabled, wallet_auto_confirm, primary_currency, timezone")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    enabled: data.wallet_import_enabled === true,
    autoConfirm: data.wallet_auto_confirm === true,
    primaryCurrency: data.primary_currency || "CRC",
    timezone: data.timezone ?? null,
  };
}

/**
 * Gastos del hogar entre dos fechas que entraron por OTRA puerta. Lo que vino de Wallet no cuenta
 * para el dedup ±1 día (dos cafés iguales son dos pagos); se excluye en la consulta y otra vez en
 * movimientosComparables.
 */
export async function movimientosDelHogar(
  db: Db,
  userId: string,
  desde: string,
  hasta: string,
): Promise<Movimiento[]> {
  const ids = await householdMemberIds(db, userId);
  const [txns, props] = await Promise.all([
    db
      .from("transactions")
      .select("id, amount, currency, occurred_on, merchant_or_source, description, origin")
      .in("user_id", ids)
      .eq("kind", "gasto")
      .neq("origin", WALLET_SOURCE_KIND)
      .gte("occurred_on", desde)
      .lte("occurred_on", hasta),
    db
      .from("ingest_proposals")
      .select("id, amount, currency, occurred_on, merchant, source_kind")
      .in("user_id", ids)
      .eq("kind", "gasto")
      .eq("status", "pending")
      .neq("source_kind", WALLET_SOURCE_KIND)
      .gte("occurred_on", desde)
      .lte("occurred_on", hasta),
  ]);
  if (txns.error || props.error) throw new Error("no se pudieron leer los movimientos");
  // Lo pendiente siempre tiene monto (check de la base); el filtro es para el tipo.
  const conMonto = (props.data ?? []).flatMap((p) =>
    p.amount === null ? [] : [{ ...p, amount: p.amount }],
  );
  return movimientosComparables(txns.data ?? [], conMonto);
}

/** Regla del comercio con sobre, o null. */
export async function reglaPara(
  db: Db,
  userId: string,
  merchant: string,
): Promise<WalletRegla | null> {
  const regla = await findMatchingRuleForUser(userId, merchant, "expense");
  if (!regla?.suggestedCategoryId) return null;
  const { data: cat } = await db
    .from("expense_categories")
    .select("name")
    .eq("id", regla.suggestedCategoryId)
    .maybeSingle();
  return {
    categoryId: regla.suggestedCategoryId,
    categoryName: cat?.name ?? null,
    accountId: regla.suggestedAccountId,
    ...(regla.linkedKind && regla.linkedId ? { vinculada: true as const } : {}),
  };
}

/** «Registrar solo cuando ya conozco el comercio» para los correos del banco. Si no se puede leer
 *  (por ejemplo, sin la migración 20261226000002), cuenta como apagado. */
export async function correoRegistraSolo(db: Db, userId: string): Promise<boolean> {
  const { data, error } = await db
    .from("user_settings")
    .select("email_auto_confirm")
    .eq("user_id", userId)
    .maybeSingle();
  return !error && data?.email_auto_confirm === true;
}

/** Pago de Apple Pay que todavía no recibió el aviso del banco. `amount` null = llegó sin monto. */
export interface PagoSinAviso {
  amount: number | null;
  currency: string;
  occurredOn: string;
}

/** Los del hogar entre dos fechas, en la cola o ya registrados. Si no se pueden leer, lanza. */
export async function pagosDeApplePaySinAviso(
  db: Db,
  userId: string,
  desde: string,
  hasta: string,
): Promise<PagoSinAviso[]> {
  const ids = await householdMemberIds(db, userId);
  const [enCola, gastos] = await Promise.all([
    db
      .from("ingest_proposals")
      .select("amount, currency, occurred_on")
      .in("user_id", ids)
      .eq("source_kind", WALLET_SOURCE_KIND)
      .in("status", ["pending", "sin_monto"])
      .is("bank_code", null)
      .gte("occurred_on", desde)
      .lte("occurred_on", hasta),
    db
      .from("transactions")
      .select("amount, currency, occurred_on")
      .in("user_id", ids)
      .eq("origin", WALLET_SOURCE_KIND)
      .eq("kind", "gasto")
      .is("bank_code", null)
      .gte("occurred_on", desde)
      .lte("occurred_on", hasta),
  ]);
  if (enCola.error || gastos.error) throw new Error("no se pudieron leer los pagos de Apple Pay");
  return [...(enCola.data ?? []), ...(gastos.data ?? [])].map((p) => ({
    amount: p.amount === null ? null : Number(p.amount),
    currency: p.currency,
    occurredOn: p.occurred_on,
  }));
}

/** El gasto que salió de un aviso del banco, por su referencia. Si no se puede leer, lanza. */
export async function gastoDelAviso(
  db: Db,
  userId: string,
  aviso: { externalRef: string | null; bankCode: string | null },
): Promise<{ id: string } | null> {
  if (!aviso.externalRef || !aviso.bankCode) return null;
  const { data, error } = await db
    .from("transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("external_ref", aviso.externalRef)
    .eq("bank_code", aviso.bankCode)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.code);
  return data;
}

/** Lo que hace falta para registrar. `externalRef` puede faltar en una fila vieja de la cola. */
export type PagoRegistrable = Pick<
  PagoWallet,
  "amount" | "currency" | "occurredOn" | "merchant" | "cardLast4"
> & {
  externalRef: string | null;
  /** Banco que mandó el aviso, si el monto salió de ahí. */
  bankCode?: string | null;
  /** Por dónde entró. Sin decirlo, Apple Pay. */
  entroPor?: Puerta;
  confidence?: number;
};

type Puerta = "apple_wallet" | "correo";

/** `origin` y `source` de cada puerta: los mismos que pone `proposalToTxnInput` al confirmar. */
const PUERTAS = {
  apple_wallet: { origin: "apple_wallet", source: "apple_wallet" },
  correo: { origin: "imported", source: "email" },
} as const;

/** Crea el gasto confirmado en el sobre de la regla. */
export async function crearTransaccion(
  db: Db,
  userId: string,
  pago: PagoRegistrable,
  regla: WalletRegla,
): Promise<{ id: string }> {
  const created = await createTransaction(
    {
      kind: "gasto",
      amount: pago.amount,
      currency: pago.currency,
      occurredOn: pago.occurredOn,
      ...(pago.merchant ? { merchantOrSource: pago.merchant } : {}),
      description: pago.merchant ?? "Pago con Apple Wallet",
      status: "confirmed",
      ...PUERTAS[pago.entroPor ?? "apple_wallet"],
      ...(pago.confidence !== undefined ? { confidence: pago.confidence } : {}),
      categoryId: regla.categoryId,
      ...(regla.accountId ? { accountId: regla.accountId } : {}),
      ...(pago.externalRef ? { externalRef: pago.externalRef } : {}),
      ...(pago.cardLast4 ? { cardLast4: pago.cardLast4 } : {}),
      ...(pago.bankCode ? { bankCode: pago.bankCode } : {}),
    },
    { db, userId },
  );
  return { id: created.id };
}

/** PostgREST o Postgres dicen que la columna o la función no existen: falta la migración. */
const FALTA_MIGRACION = new Set(["42703", "42883", "PGRST202", "PGRST204"]);

/**
 * Lo que le llegó a esta persona por el teléfono en la última hora, en el estado que esté: también
 * lo que ya confirmó o quitó, porque el otro aviso puede venir atrasado. null = sin la migración.
 */
export async function pagosDelTelefono(
  db: Db,
  userId: string,
  ahora: Date = new Date(),
): Promise<PagoDelTelefono[] | null> {
  // Un minuto de más que el plazo: la base compara con su propio reloj.
  const desde = new Date(ahora.getTime() - PARA_PREGUNTAR_MS - 60_000).toISOString();
  const { data, error } = await db
    .from("ingest_proposals")
    .select(
      "id, amount, currency, occurred_on, merchant, card_last4, external_ref, llego_por, created_at",
    )
    .eq("user_id", userId)
    .eq("source_kind", WALLET_SOURCE_KIND)
    .gte("created_at", desde);
  if (error && FALTA_MIGRACION.has(error.code)) return null;
  if (error) throw new Error(error.code);
  return (data ?? []).map((p) => ({
    id: p.id,
    amount: p.amount === null ? null : Number(p.amount),
    currency: p.currency,
    occurredOn: p.occurred_on,
    merchant: p.merchant,
    cardLast4: p.card_last4,
    externalRef: p.external_ref,
    llegoPor: p.llego_por,
    creado: p.created_at,
  }));
}

/** Guarda el pago con `guardar_pago_del_telefono`, que atiende de a uno por persona. */
export async function guardarPago(
  db: Db,
  userId: string,
  pago: PagoWallet | (PagoSinMonto & { amount: null }),
  { vistos, unirA }: { vistos: string[]; unirA?: string },
): Promise<Guardado> {
  const { data, error } = await db.rpc("guardar_pago_del_telefono", {
    p_pago: {
      user_id: userId,
      household_id: await getActiveHouseholdId(db, userId),
      amount: pago.amount,
      currency: pago.currency,
      occurred_on: pago.occurredOn,
      merchant: pago.merchant,
      description: pago.merchant ?? DESCRIPCION[pago.canal === "toque" ? "toque" : "aviso"],
      external_ref: pago.externalRef,
      confidence: pago.confidence,
      card_last4: pago.cardLast4,
      wallet_card: pago.walletCard,
      raw_text: pago.rawText,
    },
    p_canal: pago.canal,
    p_vistos: vistos,
    p_unir_a: unirA ?? null,
  });
  // Solo el código: el detalle de Postgres puede traer la fila entera.
  if (error || !data) throw new Error(error?.code ?? "sin respuesta");
  return data;
}

const DESCRIPCION = { toque: "Pago con Apple Wallet", aviso: "Pago con tarjeta" } as const;

/**
 * Registra como gasto un pago que ya está en la cola. Primero se reclama (pending → confirmed), así un
 * toque de la persona o el otro aviso no lo registran dos veces. Si no se pudo crear, vuelve a «Pagos
 * por guardar». Nunca lanza.
 */
export async function registrarPagoGuardado(
  db: Db,
  userId: string,
  id: string,
  pago: PagoRegistrable,
  regla: WalletRegla,
): Promise<boolean> {
  const { data: tomado } = await db
    .from("ingest_proposals")
    .update({ status: "confirmed" })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!tomado) return false;
  let gasto: { id: string } | null = null;
  try {
    gasto = await crearTransaccion(db, userId, pago, regla);
  } catch (err) {
    logger.warn("wallet-ingest: no se pudo registrar un pago", {
      message: err instanceof Error ? err.message : "?",
    });
    // Pudo guardarse y cortarse la respuesta: si el gasto está, el pago no vuelve.
    if (pago.externalRef) {
      const { data } = await db
        .from("transactions")
        .select("id")
        .eq("user_id", userId)
        .eq("external_ref", pago.externalRef)
        .limit(1)
        .maybeSingle();
      gasto = data;
    }
  }
  if (!gasto) {
    const { error } = await db
      .from("ingest_proposals")
      .update({ status: "pending" })
      .eq("id", id)
      .eq("status", "confirmed");
    if (error) {
      logger.error("wallet-ingest: un pago sin registrar no volvió a pendiente", {
        code: error.code,
      });
    }
    return false;
  }
  // Con el gasto anotado, la base le copia «Cómo llegó».
  await db.from("ingest_proposals").update({ merged_into: gasto.id }).eq("id", id);
  return true;
}
