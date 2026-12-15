/**
 * POST /api/ingest/wallet — un pago de Apple Wallet mandado por el atajo de iOS
 * (automatización Wallet → Transacción). Sin sesión: la identidad es el token del
 * atajo (`Authorization: Bearer <token>`), del que solo se guarda el sha256.
 *
 * La lógica vive en `src/lib/ingestion/wallet/ingest.ts` (pura); aquí solo se
 * arman las dependencias con service-role. Como el service-role salta RLS, TODA
 * consulta filtra por el usuario del token o por los miembros de su hogar.
 */
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getActiveHouseholdId, householdMemberIds } from "@/lib/household/active";
import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { can } from "@/lib/plan";
import { rateLimit, RATE_LIMITS, clientIp } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import {
  procesarPagoWallet,
  WALLET_SOURCE_KIND,
  type WalletDeps,
} from "@/lib/ingestion/wallet/ingest";
import type { Movimiento } from "@/lib/ingestion/reconcile";
import { createTransaction, findMatchingRuleForUser } from "@/modules/financial-base";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Db = ReturnType<typeof createServiceRoleClient>;

function construirDeps(db: Db): WalletDeps {
  return {
    async buscarToken(tokenHash) {
      const { data } = await db
        .from("wallet_ingest_tokens")
        .select("id, user_id")
        .eq("token_hash", tokenHash)
        .is("revoked_at", null)
        .maybeSingle();
      return data ? { id: data.id, userId: data.user_id } : null;
    },

    async tocarToken(tokenId) {
      await db
        .from("wallet_ingest_tokens")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", tokenId);
    },

    async dentroDelLimite(tokenId) {
      return (await rateLimit(`wallet-ingest:${tokenId}`, RATE_LIMITS.walletIngest)).ok;
    },

    async puedeIngerir(userId) {
      const plan = await readEffectivePlan(db, userId);
      return plan === null ? null : can(plan, "email_ingest");
    },

    async ajustes(userId) {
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
    },

    async existeReferencia(userId, externalRef) {
      const ids = await householdMemberIds(db, userId);
      const [txn, prop] = await Promise.all([
        db
          .from("transactions")
          .select("id")
          .in("user_id", ids)
          .eq("external_ref", externalRef)
          .limit(1),
        db
          .from("ingest_proposals")
          .select("id")
          .in("user_id", ids)
          .eq("external_ref", externalRef)
          .limit(1),
      ]);
      return (txn.data?.length ?? 0) > 0 || (prop.data?.length ?? 0) > 0;
    },

    async movimientosDelHogar(userId, desde, hasta) {
      const ids = await householdMemberIds(db, userId);
      const [txns, props] = await Promise.all([
        db
          .from("transactions")
          .select("id, amount, currency, occurred_on, merchant_or_source, description")
          .in("user_id", ids)
          .eq("kind", "gasto")
          .gte("occurred_on", desde)
          .lte("occurred_on", hasta),
        db
          .from("ingest_proposals")
          .select("id, amount, currency, occurred_on, merchant")
          .in("user_id", ids)
          .eq("kind", "gasto")
          .eq("status", "pending")
          .gte("occurred_on", desde)
          .lte("occurred_on", hasta),
      ]);
      if (txns.error || props.error) throw new Error("no se pudieron leer los movimientos");
      const out: Movimiento[] = [];
      for (const t of txns.data ?? []) {
        out.push({
          id: t.id,
          kind: "gasto",
          amount: Number(t.amount),
          currency: t.currency,
          occurredOn: t.occurred_on,
          merchant: t.merchant_or_source ?? t.description ?? null,
        });
      }
      for (const p of props.data ?? []) {
        out.push({
          id: p.id,
          kind: "gasto",
          amount: Number(p.amount),
          currency: p.currency,
          occurredOn: p.occurred_on,
          merchant: p.merchant ?? null,
        });
      }
      return out;
    },

    async reglaPara(userId, merchant) {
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
      };
    },

    async crearTransaccion(userId, pago, regla) {
      const created = await createTransaction(
        {
          kind: "gasto",
          amount: pago.amount,
          currency: pago.currency,
          occurredOn: pago.occurredOn,
          ...(pago.merchant ? { merchantOrSource: pago.merchant } : {}),
          description: pago.merchant ?? "Pago con Apple Wallet",
          status: "confirmed",
          origin: "apple_wallet",
          source: "apple_wallet",
          categoryId: regla.categoryId,
          ...(regla.accountId ? { accountId: regla.accountId } : {}),
          externalRef: pago.externalRef,
          ...(pago.cardLast4 ? { cardLast4: pago.cardLast4 } : {}),
        },
        { db, userId },
      );
      return { id: created.id };
    },

    async crearPropuesta(userId, pago) {
      const householdId = await getActiveHouseholdId(db, userId);
      const { data, error } = await db
        .from("ingest_proposals")
        .insert({
          user_id: userId,
          household_id: householdId,
          kind: "gasto",
          amount: pago.amount,
          currency: pago.currency,
          occurred_on: pago.occurredOn,
          merchant: pago.merchant,
          description: pago.merchant ?? "Pago con Apple Wallet",
          bank_code: null,
          external_ref: pago.externalRef,
          source_kind: WALLET_SOURCE_KIND,
          confidence: 0.9,
          status: "pending" as const,
          card_last4: pago.cardLast4,
          wallet_card: pago.walletCard,
          raw_text: pago.rawText,
        })
        .select("id")
        .single();
      // 23505: el único (cuenta, external_ref) ya estaba → el mismo pago, reenviado.
      if (error?.code === "23505") return "duplicado";
      if (error || !data) throw new Error(error?.message ?? "insert sin fila");
      return { id: data.id };
    },

    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? null,
    ahora: () => new Date(),
  };
}

export async function POST(req: Request): Promise<Response> {
  // Antes de buscar el token: corta los intentos al azar sin tocar la base.
  const ip = await rateLimit(`wallet-ingest-ip:${clientIp(req)}`, RATE_LIMITS.walletIngestIp);
  if (!ip.ok) {
    return NextResponse.json(
      { estado: "limite", mensaje: "Demasiados intentos. Probá de nuevo en un minuto." },
      { status: 429 },
    );
  }

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    body = null; // el núcleo responde «invalido» si hace falta (después de validar el token)
  }

  try {
    const res = await procesarPagoWallet(
      req.headers.get("authorization"),
      body,
      construirDeps(createServiceRoleClient()),
    );
    // Solo el estado: nunca el token, el monto ni el comercio.
    logger.info("wallet-ingest", { estado: res.body.estado, status: res.status });
    return NextResponse.json(res.body, { status: res.status });
  } catch (err) {
    logger.error("wallet-ingest: fallo", { message: err instanceof Error ? err.message : "?" });
    return NextResponse.json(
      { estado: "error", mensaje: "No pudimos registrar el pago ahora. Probá de nuevo más tarde." },
      { status: 500 },
    );
  }
}
