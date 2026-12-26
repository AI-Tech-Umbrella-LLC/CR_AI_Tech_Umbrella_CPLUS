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
import { householdMemberIds } from "@/lib/household/active";
import type { Movimiento } from "@/lib/ingestion/reconcile";
import {
  movimientosComparables,
  WALLET_SOURCE_KIND,
  type PagoWallet,
  type WalletAjustes,
  type WalletRegla,
} from "@/lib/ingestion/wallet/ingest";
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
