import "server-only";

/**
 * Cuándo llegó el último aviso de cada banco, para «Correos del banco». Sale de lo que ya se guarda:
 * los avisos (30 días) y, para lo más viejo, los gastos que un aviso confirmó. De esos se sabe que
 * hubo un correo, pero no cuándo llegó. Sesión + RLS: lo de la cuenta, que es la que tiene la
 * dirección.
 */
import { formatDayMonthTiny, formateadorFecha } from "@/lib/format";
import { WALLET_SOURCE_KIND } from "@/lib/ingestion/email/une-wallet";
import { INGEST_RETENTION_DAYS } from "@/lib/ingestion/retention";
import { CR_BANKS } from "@/lib/ingestion/sources/common";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUserTimezone } from "@/lib/time/user-time";
import { todayISOInTz } from "@/lib/time/user-time-core";

export interface UltimoAviso {
  codigo: string;
  banco: string;
  /** «Hoy, 3:37 p. m.», «Ayer, 3:37 p. m.», «10 dic» o «Hace más de 30 días». */
  cuando: string;
}

const TZ_POR_DEFECTO = "America/Costa_Rica";
/** Lo que se lee de una vez. */
const TOPE = 1000;

/** El día y la hora de un instante, dichos en la zona de la persona. */
export function cuandoLlego(iso: string, tz: string, ahora: Date): string {
  const llego = new Date(iso);
  const dia = todayISOInTz(tz, llego);
  const hoy = todayISOInTz(tz, ahora);
  const ayer = new Date(Date.parse(`${hoy}T00:00:00Z`) - 24 * 60 * 60_000)
    .toISOString()
    .slice(0, 10);
  if (dia !== hoy && dia !== ayer) return formatDayMonthTiny(dia);
  const hora = formateadorFecha({
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: tz,
  }).format(llego);
  return `${dia === hoy ? "Hoy" : "Ayer"}, ${hora}`;
}

/** Los bancos de los que llegó algún aviso, del más reciente al más viejo. Lanza si no se pudo leer. */
export async function listUltimosAvisos(ahora: Date = new Date()): Promise<UltimoAviso[]> {
  const supabase = await createSupabaseServerClient();
  const [avisos, gastos] = await Promise.all([
    supabase
      .from("ingest_proposals")
      .select("bank_code, created_at")
      .neq("source_kind", WALLET_SOURCE_KIND)
      .not("bank_code", "is", null)
      .order("created_at", { ascending: false })
      .limit(TOPE),
    supabase
      .from("transactions")
      .select("bank_code")
      .not("bank_code", "is", null)
      .order("created_at", { ascending: false })
      .limit(TOPE),
  ]);
  if (avisos.error || gastos.error) {
    throw new Error(avisos.error?.code ?? gastos.error?.code ?? "sin lectura");
  }
  const tz = (await getUserTimezone()) ?? TZ_POR_DEFECTO;
  const cuando = new Map<string, string>();
  for (const a of avisos.data ?? []) {
    if (a.bank_code && !cuando.has(a.bank_code)) {
      cuando.set(a.bank_code, cuandoLlego(a.created_at, tz, ahora));
    }
  }
  // Con la lectura cortada en el tope no se sabe si un banco quedó afuera: mejor no decir nada de él.
  if ((avisos.data ?? []).length < TOPE) {
    for (const g of gastos.data ?? []) {
      if (g.bank_code && !cuando.has(g.bank_code)) {
        cuando.set(g.bank_code, `Hace más de ${INGEST_RETENTION_DAYS} días`);
      }
    }
  }
  return [...cuando].flatMap(([codigo, texto]) => {
    const banco = CR_BANKS.find((b) => b.code === codigo);
    return banco ? [{ codigo, banco: banco.name, cuando: texto }] : [];
  });
}
