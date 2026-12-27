import "server-only";

/**
 * Trae lo que hace falta para comparar un archivo del banco: lo registrado en el hogar y los pagos
 * que esperan. Cliente de SESIÓN: rigen los mismos permisos que en la lista de Transacciones.
 *
 * Solo lectura. A diferencia de `listTransactions`, lee por páginas (la API corta en 1000 filas) y
 * una lectura que falla es un error, no una lista vacía: con una lista vacía, todo el archivo
 * parecería faltante y la persona lo agregaría dos veces.
 */
import { rangoDeFilas } from "@/lib/ai/statement-reconcile";
import { requireUser } from "@/lib/auth/session";
import { getActiveHouseholdId, householdMemberIds } from "@/lib/household/active";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  compararArchivo,
  repeticiones,
  type Comparacion,
  type FilaDelArchivo,
} from "@/modules/financial-base/engine/comparar-archivo";
import { getPrimaryCurrency } from "@/modules/financial-base/services/base-service";
import { idDeFila } from "@/modules/financial-base/services/id-de-fila";

const PAGINA = 1000;

type Pagina<T> = {
  data: T[] | null;
  count: number | null;
  error: { message: string } | null;
};

/** Todas las filas, de a páginas. La API puede devolver menos de las pedidas: manda el total. */
async function leerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<Pagina<T>>,
): Promise<T[]> {
  const todas: T[] = [];
  for (;;) {
    const { data, count, error } = await pagina(todas.length, todas.length + PAGINA - 1);
    if (error || !data) throw new Error(error?.message ?? "lectura vacía");
    todas.push(...data);
    if (data.length === 0 || todas.length >= (count ?? 0)) return todas;
  }
}

/** Compara las filas con lo registrado y lo que espera. No guarda nada, ni el resultado. */
export async function compararConLoRegistrado(
  filas: FilaDelArchivo[],
  sinEntender: number,
): Promise<Comparacion> {
  // El margen es el de la comparación del chat: 3 días antes y 3 después de las fechas del archivo.
  const rango = rangoDeFilas(
    filas.map((f) => ({
      ref: null,
      fecha: f.occurredOn,
      comercio: "",
      monto: f.amount,
      moneda: f.currency,
      tipo: f.kind,
    })),
  );
  if (!rango) return compararArchivo({ filas, registrados: [], esperando: [], sinEntender });

  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [memberIds, householdId, principal, hogares] = await Promise.all([
    householdMemberIds(supabase, user.id),
    getActiveHouseholdId(supabase, user.id),
    getPrimaryCurrency(),
    supabase.from("household_members").select("household_id, user_id").eq("status", "active"),
  ]);
  // Las lecturas del hogar, si fallan, devuelven solo a la propia persona: lo de los demás saldría
  // como faltante. Acá se confirma que coinciden con la membresía.
  const miembros = hogares.data ?? [];
  if (
    hogares.error ||
    (!householdId && miembros.some((m) => m.user_id === user.id)) ||
    miembros.some((m) => m.household_id === householdId && !memberIds.includes(m.user_id))
  )
    throw new Error("no se pudo leer el hogar");
  const [registrados, esperando] = await Promise.all([
    leerTodo((desde, hasta) =>
      supabase
        .from("transactions")
        .select("id, kind, amount, currency, occurred_on, merchant_or_source, description", {
          count: "exact",
        })
        .in("user_id", memberIds)
        .gte("occurred_on", rango.from)
        .lte("occurred_on", rango.to)
        .order("occurred_on")
        .order("id")
        .range(desde, hasta),
    ),
    leerTodo((desde, hasta) =>
      supabase
        .from("ingest_proposals")
        .select("id, kind, amount, currency, occurred_on, merchant", { count: "exact" })
        .in("status", ["pending", "sin_monto"])
        .gte("occurred_on", rango.from)
        .lte("occurred_on", rango.to)
        .order("occurred_on")
        .order("id")
        .range(desde, hasta),
    ),
  ]);

  const antes = repeticiones(filas);
  return compararArchivo({
    filas,
    sinEntender,
    registrados: registrados.map((t) => ({
      id: t.id,
      kind: t.kind,
      amount: Number(t.amount),
      currency: t.currency,
      occurredOn: t.occurred_on,
      merchantOrSource: t.merchant_or_source,
      description: t.description,
    })),
    esperando: esperando.map((p) => ({
      id: p.id,
      kind: p.kind === "ingreso" ? "ingreso" : "gasto",
      amount: p.amount === null ? null : Number(p.amount),
      currency: p.currency,
      occurredOn: p.occurred_on,
      merchant: p.merchant,
    })),
    ids: filas.map((f, i) => idDeFila(householdId ?? user.id, f, antes[i]!, principal)),
  });
}
