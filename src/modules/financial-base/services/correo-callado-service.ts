import "server-only";

/**
 * «Puede que el correo de tu banco no esté llegando»: junta lo que hace falta para
 * `lib/ingestion/correo-callado` y guarda cuándo lo cierra la persona. Sesión + RLS.
 *
 * Los pagos son los de la persona; los correos, los de su cuenta, porque el hogar comparte la
 * dirección a la que llegan. Por eso, si el hogar es de más de una persona, el nombre de la tarjeta no
 * alcanza para saber que ese correo es de quien pagó: hace falta que un aviso haya nombrado sus dígitos.
 * Se calcula al leer: no hay cron ni aviso al teléfono.
 */
import { requireUser } from "@/lib/auth/session";
import { householdMemberIds } from "@/lib/household/active";
import { bancosCallados, PAGO_VIEJO_MS } from "@/lib/ingestion/correo-callado";
import { WALLET_SOURCE_KIND } from "@/lib/ingestion/email/une-wallet";
import { ingestRetentionCutoffISO } from "@/lib/ingestion/retention";
import { detectBank } from "@/lib/ingestion/sources/common";
import { logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deBanco } from "@/modules/financial-base/engine/origen-del-gasto";

export interface BancoCallado {
  codigo: string;
  /** Con su preposición: «de BAC», «del Banco Nacional». */
  de: string;
}

/** Los bancos por los que avisar. Best-effort: si algo falla, o la migración 20261226000003 no está
 *  aplicada (no se podría cerrar), lista vacía. */
export async function listBancosCallados(ahoraMs: number = Date.now()): Promise<BancoCallado[]> {
  try {
    const user = await requireUser();
    const supabase = await createSupabaseServerClient();
    const desde = new Date(ahoraMs - PAGO_VIEJO_MS).toISOString();
    const [enCola, gastos, ajustes] = await Promise.all([
      supabase
        .from("ingest_proposals")
        .select("card_last4, wallet_card, created_at")
        .eq("user_id", user.id)
        .eq("source_kind", WALLET_SOURCE_KIND)
        .in("status", ["pending", "sin_monto"])
        .is("bank_code", null)
        .gte("created_at", desde),
      supabase
        .from("transactions")
        .select("external_ref, card_last4, created_at")
        .eq("user_id", user.id)
        .eq("origin", WALLET_SOURCE_KIND)
        .eq("kind", "gasto")
        .is("bank_code", null)
        // Las partes de un gasto dividido no la llevan: no son un pago nuevo.
        .not("external_ref", "is", null)
        .gte("created_at", desde),
      supabase
        .from("user_settings")
        .select("correo_callado_cerrado")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    if (enCola.error || gastos.error || ajustes.error || !ajustes.data) {
      throw new Error("lectura incompleta");
    }
    const refs = (gastos.data ?? []).flatMap((g) => g.external_ref ?? []);
    if (refs.length + (enCola.data ?? []).length === 0) return [];

    const [origenes, avisos, sinLeer] = await Promise.all([
      // Un gasto confirmado a mano nace al confirmarlo: cuándo se pagó lo dice su fila en la cola.
      supabase
        .from("ingest_proposals")
        .select("external_ref, wallet_card, created_at")
        .eq("source_kind", WALLET_SOURCE_KIND)
        .in("external_ref", refs),
      supabase
        .from("ingest_proposals")
        .select("bank_code, card_last4, created_at")
        .neq("source_kind", WALLET_SOURCE_KIND)
        .not("bank_code", "is", null)
        .gte("created_at", ingestRetentionCutoffISO(ahoraMs))
        .order("created_at", { ascending: false })
        .limit(1000),
      // Un correo del banco que no supimos leer también llegó.
      supabase
        .from("ingest_notices")
        .select("from_address, created_at")
        .eq("kind", "unparsed")
        .gte("created_at", desde),
    ]);
    if (origenes.error || avisos.error || sinLeer.error) throw new Error("lectura incompleta");

    const origen = new Map((origenes.data ?? []).map((o) => [o.external_ref, o]));
    const pagos = [
      ...(enCola.data ?? []).map((p) => ({
        creado: p.created_at,
        cardLast4: p.card_last4,
        walletCard: p.wallet_card,
      })),
      ...(gastos.data ?? []).map((g) => {
        const o = origen.get(g.external_ref);
        return {
          creado: o?.created_at ?? g.created_at,
          cardLast4: g.card_last4,
          walletCard: o?.wallet_card ?? null,
        };
      }),
    ];

    // Las tarjetas que ya nombró un aviso: los de este mes y los gastos que alguno confirmó.
    const digitos = [...new Set(pagos.flatMap((p) => p.cardLast4 ?? []))];
    const [conBanco, hogar] = await Promise.all([
      supabase
        .from("transactions")
        .select("bank_code, card_last4")
        .in("card_last4", digitos)
        .not("bank_code", "is", null)
        .limit(1000),
      householdMemberIds(supabase, user.id),
    ]);
    if (conBanco.error) throw new Error(conBanco.error.code);

    return bancosCallados({
      pagos: hogar.length > 1 ? pagos.map((p) => ({ ...p, walletCard: null })) : pagos,
      correos: [
        ...(avisos.data ?? []).flatMap((a) =>
          a.bank_code ? [{ bankCode: a.bank_code, llego: a.created_at }] : [],
        ),
        ...(sinLeer.data ?? []).flatMap((n) => {
          const banco = detectBank("", { from: n.from_address });
          return banco ? [{ bankCode: banco.code, llego: n.created_at }] : [];
        }),
      ],
      conocidas: [...(avisos.data ?? []), ...(conBanco.data ?? [])].flatMap((t) =>
        t.bank_code && t.card_last4 ? [{ last4: t.card_last4, bankCode: t.bank_code }] : [],
      ),
      cerrados: ajustes.data.correo_callado_cerrado ?? {},
      ahoraMs,
    }).map((codigo) => ({ codigo, de: deBanco(codigo) }));
  } catch (err) {
    logger.warn("transacciones: no se pudo revisar si llega el correo del banco", {
      message: err instanceof Error ? err.message : "?",
    });
    return [];
  }
}

/** La persona cerró el aviso de este banco. Calla los pagos hechos hasta ahora. */
export async function cerrarBancoCallado(codigo: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: actual, error } = await supabase
    .from("user_settings")
    .select("correo_callado_cerrado")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !actual) throw new Error(error?.code ?? "sin ajustes que actualizar");
  const { data: guardado, error: errGuardar } = await supabase
    .from("user_settings")
    .update({
      correo_callado_cerrado: {
        ...actual.correo_callado_cerrado,
        [codigo]: new Date().toISOString(),
      },
    })
    .eq("user_id", user.id)
    .select("user_id")
    .maybeSingle();
  if (errGuardar || !guardado) throw new Error(errGuardar?.code ?? "no se guardó");
}
