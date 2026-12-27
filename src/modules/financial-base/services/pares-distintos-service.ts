import "server-only";

/**
 * «No, son dos»: los pares (aviso del banco, pago de Apple Pay) que la persona ya dijo que son dos
 * compras. Se guardan en la fila del aviso (`ingest_proposals.pagos_distintos`), con sesión y RLS.
 *
 * El pago se guarda por su referencia (`external_ref`), no por su id: al confirmarlo deja de ser una
 * fila de la cola y pasa a ser un gasto con otro id, pero con la misma referencia.
 */
import { requireUser } from "@/lib/auth/session";
import { householdMemberIds } from "@/lib/household/active";
import { WALLET_SOURCE_KIND } from "@/lib/ingestion/email/une-wallet";
import type { EstadoDePago } from "@/lib/ingestion/dudas";
import { logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Un movimiento, esté en la cola o ya registrado. */
export interface ConReferencia {
  id: string;
  ref?: string | null | undefined;
}

/** ¿Estos dos ya se respondieron como compras distintas? Da igual cuál es el aviso y cuál el pago. */
export type YaSonDos = (a: ConReferencia, b: ConReferencia) => boolean;

const NINGUNO: YaSonDos = () => false;
/** Postgres: la columna no existe. Es lo que contesta la base sin la migración 20261226000003. */
const SIN_COLUMNA = "42703";

/**
 * Lo que la persona ya respondió (RLS). null = no se pudo leer: quien va a preguntar pregunta igual,
 * y quien va a unir sin preguntar no une.
 */
export async function leerParesDistintos(supabase: Cliente): Promise<YaSonDos | null> {
  const { data, error } = await supabase
    .from("ingest_proposals")
    .select("id, external_ref, merged_into, pagos_distintos")
    .not("pagos_distintos", "is", null);
  if (error?.code === SIN_COLUMNA) return NINGUNO;
  if (error) {
    logger.warn("conciliador: no se pudo leer lo que ya se respondió", { code: error.code });
    return null;
  }
  const pares = new Set<string>();
  for (const aviso of data ?? []) {
    // El aviso también cambia de id al confirmarlo: `merged_into` dice cuál es su gasto.
    const elAviso = [aviso.id, aviso.external_ref, aviso.merged_into].filter(Boolean);
    for (const pago of aviso.pagos_distintos ?? []) {
      for (const clave of elAviso) pares.add(`${clave}|${pago}`);
    }
  }
  if (pares.size === 0) return NINGUNO;
  const claves = (x: ConReferencia) => (x.ref ? [x.id, x.ref] : [x.id]);
  return (a, b) =>
    claves(a).some((x) => claves(b).some((y) => pares.has(`${x}|${y}`) || pares.has(`${y}|${x}`)));
}

/**
 * Guarda «No, son dos» para un aviso y un pago. Los dos se leen con la sesión de la persona y tienen
 * que ser de la misma cuenta; lo que manda la pantalla solo dice cuáles son. Sin la migración no hay
 * dónde guardarlo: vale por esta visita, como antes.
 */
export async function recordarQueSonDos(
  avisoId: string,
  pagoId: string,
  estado: EstadoDePago,
): Promise<{ ok: boolean }> {
  if (avisoId === pagoId) return { ok: false };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const enLaCola = supabase
    .from("ingest_proposals")
    .select("id, user_id, household_id, external_ref")
    .eq("id", pagoId)
    .eq("source_kind", WALLET_SOURCE_KIND)
    .maybeSingle();
  const yaRegistrado = async () =>
    supabase
      .from("transactions")
      .select("id, user_id, household_id, external_ref")
      .eq("id", pagoId)
      .in("user_id", await householdMemberIds(supabase, user.id))
      .eq("origin", WALLET_SOURCE_KIND)
      .maybeSingle();
  const [aviso, pago] = await Promise.all([
    supabase
      .from("ingest_proposals")
      .select("user_id, household_id, pagos_distintos")
      .eq("id", avisoId)
      // Del correo o del teléfono: también se pregunta entre el toque y una notificación.
      .eq("status", "pending")
      .maybeSingle(),
    estado === "registrado" ? yaRegistrado() : enLaCola,
  ]);
  if (aviso.error?.code === SIN_COLUMNA) return { ok: true };
  if (aviso.error || pago.error) throw new Error(aviso.error?.code ?? pago.error?.code);
  if (!aviso.data || !pago.data) return { ok: false };
  const cuenta = (f: { user_id: string; household_id: string | null }) =>
    f.household_id ?? f.user_id;
  if (cuenta(aviso.data) !== cuenta(pago.data)) return { ok: false };

  const ref = pago.data.external_ref ?? pago.data.id;
  const { data, error } = await supabase
    .from("ingest_proposals")
    .update({ pagos_distintos: [...new Set([...(aviso.data.pagos_distintos ?? []), ref])] })
    .eq("id", avisoId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.code);
  return { ok: Boolean(data) };
}
