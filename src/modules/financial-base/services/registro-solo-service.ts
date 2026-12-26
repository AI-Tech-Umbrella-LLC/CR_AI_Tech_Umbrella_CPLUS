import "server-only";

/**
 * «Entraron solos»: los gastos que el correo del banco registró sin pasar por «Por revisar», y
 * cómo deshacerlos. Sesión + RLS: solo lo del hogar.
 *
 * El aviso guarda qué gasto creó (`merged_into`) y cuándo (`registrado_solo_at`). Si el gasto se
 * borra, la base pone `merged_into` en null por su cuenta: por eso esa columna es la prueba de que
 * el gasto sigue o no.
 */
import { requireUser } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCategoryNameMap } from "@/modules/financial-base/services/categories-service";
import { deleteTransaction } from "@/modules/financial-base/services/transaction-service";

/** Cuánto tiempo quedan a mano para deshacerlos. */
const DIAS_A_LA_VISTA = 7;

export interface RegistradoSolo {
  /** El del aviso: con él se deshace. */
  id: string;
  merchant: string | null;
  amount: number;
  currency: string;
  occurredOn: string; // YYYY-MM-DD
  sobre: string | null;
}

/**
 * Los de los últimos días, más recientes primero, tal como está hoy el gasto. Los que ya no tienen
 * gasto (lo borraron o lo dividieron) no aparecen. Best-effort: si algo falla, o la migración
 * 20261226000002 no está aplicada, lista vacía.
 */
export async function listRegistradosSolos(): Promise<RegistradoSolo[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const desde = new Date(Date.now() - DIAS_A_LA_VISTA * 24 * 60 * 60_000).toISOString();
    const { data: avisos, error } = await supabase
      .from("ingest_proposals")
      .select("id, merged_into")
      .eq("status", "confirmed")
      .gte("registrado_solo_at", desde)
      .order("registrado_solo_at", { ascending: false });
    if (error) throw new Error(error.code);
    const conGasto = (avisos ?? []).flatMap((a) =>
      a.merged_into ? [{ id: a.id, gastoId: a.merged_into }] : [],
    );
    if (conGasto.length === 0) return [];

    const [gastos, sobres] = await Promise.all([
      supabase
        .from("transactions")
        .select("id, amount, currency, occurred_on, merchant_or_source, category_id")
        .in(
          "id",
          conGasto.map((a) => a.gastoId),
        ),
      getCategoryNameMap(),
    ]);
    if (gastos.error) throw new Error(gastos.error.code);
    const porId = new Map((gastos.data ?? []).map((g) => [g.id, g]));
    return conGasto.flatMap(({ id, gastoId }) => {
      const g = porId.get(gastoId);
      if (!g) return [];
      return [
        {
          id,
          merchant: g.merchant_or_source,
          amount: Number(g.amount),
          currency: g.currency,
          occurredOn: g.occurred_on,
          sobre: g.category_id ? (sobres[g.category_id] ?? null) : null,
        },
      ];
    });
  } catch (err) {
    logger.warn("transacciones: no se pudieron leer los que entraron solos", {
      message: err instanceof Error ? err.message : "?",
    });
    return [];
  }
}

/**
 * Deshace un registro automático: el gasto se borra y el aviso vuelve a «Por revisar».
 *
 * Primero se reclama quitando la marca (un doble toque pierde el reclamo). El aviso vuelve solo si
 * la base confirma que el gasto ya no está, así que nunca quedan los dos; si el gasto no se pudo
 * borrar, la marca se repone y todo queda como estaba.
 */
export async function deshacerRegistroSolo(id: string): Promise<{ ok: boolean; message?: string }> {
  await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: fila, error } = await supabase
    .from("ingest_proposals")
    .select("registrado_solo_at")
    .eq("id", id)
    .eq("status", "confirmed")
    .maybeSingle();
  if (error) throw new Error(error.code);
  const marca = fila?.registrado_solo_at;
  if (!marca) return { ok: false, message: "Ese gasto ya no está en esta lista." };

  const { data: reclamado, error: errReclamo } = await supabase
    .from("ingest_proposals")
    .update({ registrado_solo_at: null })
    .eq("id", id)
    .eq("status", "confirmed")
    .not("registrado_solo_at", "is", null)
    .select("merged_into")
    .maybeSingle();
  if (errReclamo) throw new Error(errReclamo.code);
  if (!reclamado) return { ok: false, message: "Ese gasto ya no está en esta lista." };

  if (reclamado.merged_into) {
    try {
      await deleteTransaction(reclamado.merged_into);
    } catch (err) {
      logger.warn("deshacer registro: falló el borrado del gasto", {
        message: err instanceof Error ? err.message : "?",
      });
    }
  }

  const volver = async () => {
    const r = await supabase
      .from("ingest_proposals")
      .update({ status: "pending" })
      .eq("id", id)
      .eq("status", "confirmed")
      .is("merged_into", null)
      .select("id")
      .maybeSingle();
    return r.error ? "error" : r.data ? "volvio" : "sigue-el-gasto";
  };
  let resultado = await volver();
  for (let i = 0; i < 2 && resultado === "error"; i++) resultado = await volver();
  if (resultado === "volvio") return { ok: true };

  const { error: errMarca } = await supabase
    .from("ingest_proposals")
    .update({ registrado_solo_at: marca })
    .eq("id", id)
    .eq("status", "confirmed");
  if (errMarca || resultado === "error") {
    logger.error("deshacer registro: quedó a medias", { avisoId: id, code: errMarca?.code ?? "?" });
  }
  if (resultado === "error") {
    // No se sabe si el gasto alcanzó a borrarse. Si se borró, ya no hay qué reintentar.
    return {
      ok: false,
      message:
        "No pudimos terminar de deshacerlo. Fijate si el gasto sigue en tus movimientos: si no está, anotalo a mano.",
    };
  }
  return { ok: false, message: "No pudimos deshacerlo. Probá de nuevo." };
}
