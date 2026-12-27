/**
 * POST /api/ingest/wallet — un pago mandado por el atajo de iOS: el de Apple Wallet
 * (automatización Wallet → Transacción) o el texto de una notificación del teléfono. Sin sesión: la identidad es el token del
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
  type PagoSinMonto,
  type PagoWallet,
  type WalletDeps,
} from "@/lib/ingestion/wallet/ingest";
import { avisoDelTelefono } from "@/lib/ingestion/telefono/leer-notificacion";
import {
  ajustesWallet,
  crearTransaccion,
  guardarPago,
  movimientosDelHogar,
  pagosDelTelefono,
  registrarPagoGuardado,
  reglaPara,
} from "@/lib/ingestion/wallet/registro";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Db = ReturnType<typeof createServiceRoleClient>;

/** Deja el pago en la cola, con su hogar. "duplicado" = el mismo pago, reenviado. */
async function insertarPago(
  db: Db,
  userId: string,
  pago: PagoWallet | (PagoSinMonto & { amount: null }),
  status: "pending" | "sin_monto",
): Promise<{ id: string } | "duplicado"> {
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
      status,
      card_last4: pago.cardLast4,
      wallet_card: pago.walletCard,
      raw_text: pago.rawText,
    })
    .select("id")
    .single();
  // 23505: el único (cuenta, external_ref) ya estaba.
  if (error?.code === "23505") return "duplicado";
  // Solo el código: el detalle de Postgres puede traer la fila entera.
  if (error || !data) throw new Error(error?.code ?? "insert sin fila");
  return { id: data.id };
}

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

    async dentroDelLimite(tokenId, por) {
      const { ok } =
        por === "notificacion"
          ? await rateLimit(`wallet-aviso:${tokenId}`, RATE_LIMITS.walletAviso)
          : await rateLimit(`wallet-ingest:${tokenId}`, RATE_LIMITS.walletIngest);
      return ok;
    },

    async puedeIngerir(userId) {
      const plan = await readEffectivePlan(db, userId);
      return plan === null ? null : can(plan, "email_ingest");
    },

    ajustes: (userId) => ajustesWallet(db, userId),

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

    movimientosDelHogar: (userId, desde, hasta) => movimientosDelHogar(db, userId, desde, hasta),
    reglaPara: (userId, merchant) => reglaPara(db, userId, merchant),
    crearTransaccion: (userId, pago, regla) => crearTransaccion(db, userId, pago, regla),
    crearPropuesta: (userId, pago) => insertarPago(db, userId, pago, "pending"),
    anotarSinMonto: (userId, pago) =>
      insertarPago(db, userId, { ...pago, amount: null }, "sin_monto"),

    async comerciosSinMonto(userId, desdeISO) {
      const { data, error } = await db
        .from("ingest_proposals")
        .select("merchant")
        .eq("user_id", userId)
        .eq("source_kind", WALLET_SOURCE_KIND)
        .eq("status", "sin_monto")
        .gte("created_at", desdeISO);
      if (error) throw new Error(error.code);
      return (data ?? []).flatMap((p) => p.merchant ?? []);
    },

    async comerciosDeAvisosSueltos(userId, desdeISO, fechas) {
      const ids = await householdMemberIds(db, userId);
      const { data, error } = await db
        .from("ingest_proposals")
        .select("merchant")
        .in("user_id", ids)
        .eq("kind", "gasto")
        .neq("source_kind", WALLET_SOURCE_KIND)
        .in("status", ["pending", "confirmed"])
        .gte("created_at", desdeISO)
        .gte("occurred_on", fechas.desde)
        .lte("occurred_on", fechas.hasta);
      if (error) throw new Error(error.code);
      return (data ?? []).flatMap((p) => p.merchant ?? []);
    },

    async recibeAvisosDelBanco(userId, desdeISO) {
      const ids = await householdMemberIds(db, userId);
      const { data } = await db
        .from("ingest_proposals")
        .select("id")
        .in("user_id", ids)
        .neq("source_kind", WALLET_SOURCE_KIND)
        .gte("created_at", desdeISO)
        .limit(1);
      return (data?.length ?? 0) > 0;
    },

    pagosDelTelefono: (userId) => pagosDelTelefono(db, userId),
    guardarPago: (userId, pago, opciones) => guardarPago(db, userId, pago, opciones),
    registrarGuardado: (userId, id, pago, regla) =>
      registrarPagoGuardado(db, userId, id, pago, regla),

    log: logger,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? null,
    ahora: () => new Date(),
  };
}

export async function POST(req: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    body = null; // el núcleo responde «invalido» si hace falta (después de validar el token)
  }

  // Antes de buscar el token: corta los intentos al azar sin tocar la base. Las notificaciones van en
  // su propio límite, más alto: una app que avisa mucho no puede dejar afuera un pago con Apple Pay.
  const deAviso = avisoDelTelefono(body) !== null;
  const ip = deAviso
    ? await rateLimit(`wallet-aviso-ip:${clientIp(req)}`, RATE_LIMITS.walletAvisoIp)
    : await rateLimit(`wallet-ingest-ip:${clientIp(req)}`, RATE_LIMITS.walletIngestIp);
  if (!ip.ok) {
    return NextResponse.json(
      {
        estado: "limite",
        mensaje: "Demasiados intentos. Probá de nuevo en un minuto.",
        ...(deAviso ? { avisar: "no" } : {}),
      },
      { status: 429 },
    );
  }

  try {
    const res = await procesarPagoWallet(
      req.headers.get("authorization"),
      body,
      construirDeps(createServiceRoleClient()),
    );
    // Solo el estado (y por qué se descartó una notificación): nunca el token, el monto, el comercio
    // ni el texto.
    logger.info("wallet-ingest", {
      estado: res.body.estado,
      status: res.status,
      ...(res.motivo ? { motivo: res.motivo } : {}),
    });
    return NextResponse.json(res.body, { status: res.status });
  } catch (err) {
    logger.error("wallet-ingest: fallo", { message: err instanceof Error ? err.message : "?" });
    return NextResponse.json(
      {
        estado: "error",
        mensaje: "No pudimos registrar el pago ahora. Probá de nuevo más tarde.",
        ...(deAviso ? { avisar: "no" } : {}),
      },
      { status: 500 },
    );
  }
}
