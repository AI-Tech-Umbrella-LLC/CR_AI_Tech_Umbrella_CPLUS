/**
 * Flujo · Recurrentes — los cargos que se repiten y la persona SUMÓ a lo comprometido («Un cargo
 * se repite · Sumar», del mockup).
 *
 * Un cargo sumado es una plantilla `recurring_items` de gasto, activa, CON su sobre
 * (`category_id`, migración 20261204000001). La línea del presupuesto la materializa
 * `syncDerivedBudget` como cualquier recurrente, y queda SIN sobre a propósito: si la llevara, el
 * candado de «editar presupuesto del sobre» la encontraría primero y no dejaría editar el sobre.
 * El sobre vive en la plantilla, y de acá lo leen quienes lo necesitan:
 *
 *  - «libre para gastar» y Recurrentes, para reconocer el cargo como pagado con el gasto de su
 *    sobre (`lineasDeGastoDe(…, sobreDeRecurrente)`);
 *  - «un cargo que se repite», para no volver a proponer lo que ya se sumó.
 *
 * Las lecturas son TOLERANTES: si la columna no existe o la consulta falla, devuelven vacío y todo
 * sigue como antes de que existiera «Sumar» (la lección del incidente del 2-sep: el código no puede
 * romper por el orden en que llegan la base y el despliegue).
 */
import "server-only";

import { resolveAuth, type AuthContext } from "@/lib/auth/auth-context";
import { getActiveHouseholdId, householdMemberIds } from "@/lib/household/active";

/** El sobre de cada plantilla de gasto que lo tiene, por id: activas e inactivas. */
export async function sobresDeRecurrentes(ctx?: AuthContext): Promise<Map<string, string>> {
  try {
    const { db, userId } = await resolveAuth(ctx);
    const miembros = await householdMemberIds(db, userId);
    const { data, error } = await db
      .from("recurring_items")
      .select("id, category_id")
      .in("user_id", miembros)
      .eq("kind", "gasto")
      .not("category_id", "is", null);
    if (error || !data) return new Map();
    return new Map(
      data.flatMap((r) => (r.id && r.category_id ? [[r.id, r.category_id] as const] : [])),
    );
  } catch {
    return new Map();
  }
}

export type RecurrenteSumado = {
  id: string;
  nombre: string;
  monto: number;
  moneda: string;
  categoriaId: string;
};

/** Los cargos sumados que siguen activos, para poder quitarlos. */
export async function listRecurrentesSumados(ctx?: AuthContext): Promise<RecurrenteSumado[]> {
  try {
    const { db, userId } = await resolveAuth(ctx);
    const miembros = await householdMemberIds(db, userId);
    const { data, error } = await db
      .from("recurring_items")
      .select("id, name, amount, currency, category_id")
      .in("user_id", miembros)
      .eq("kind", "gasto")
      .eq("active", true)
      .not("category_id", "is", null)
      .order("created_at", { ascending: true });
    if (error || !data) return [];
    return data.flatMap((r) =>
      r.category_id
        ? [
            {
              id: r.id,
              nombre: r.name,
              monto: Number(r.amount),
              moneda: String(r.currency).trim(),
              categoriaId: r.category_id,
            },
          ]
        : [],
    );
  } catch {
    return [];
  }
}

/** Crea la plantilla de un cargo sumado. Devuelve su id. */
export async function crearRecurrenteSumado(
  cargo: { nombre: string; monto: number; moneda: string; categoriaId: string },
  ctx?: AuthContext,
): Promise<string> {
  const { db, userId } = await resolveAuth(ctx);
  // household: sin él, el resto del hogar no vería la plantilla (las RLS filtran por hogar).
  const household_id = await getActiveHouseholdId(db, userId);
  const { data, error } = await db
    .from("recurring_items")
    .insert({
      user_id: userId,
      household_id,
      created_by: userId,
      last_edited_by: userId,
      kind: "gasto",
      name: cargo.nombre,
      amount: cargo.monto,
      currency: cargo.moneda,
      frequency: "mensual",
      next_date: null,
      active: true,
      category_id: cargo.categoriaId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "No se pudo sumar el cargo.");
  return data.id;
}

/**
 * Quita un cargo sumado: la plantilla queda INACTIVA, no se borra. Borrarla dejaría huérfanas sus
 * líneas de los meses cerrados y el barrido de huérfanas las borraría, cambiando meses que ya se
 * cerraron. Inactiva, el mes en curso la suelta en el próximo `syncDerivedBudget` y lo pasado
 * queda como fue. Solo toca plantillas de gasto con sobre: las que crea «Sumar».
 */
export async function quitarRecurrenteSumado(id: string, ctx?: AuthContext): Promise<boolean> {
  const { db, userId } = await resolveAuth(ctx);
  const miembros = await householdMemberIds(db, userId);
  const { data, error } = await db
    .from("recurring_items")
    .update({ active: false, last_edited_by: userId })
    .eq("id", id)
    .in("user_id", miembros)
    .eq("kind", "gasto")
    .not("category_id", "is", null)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
