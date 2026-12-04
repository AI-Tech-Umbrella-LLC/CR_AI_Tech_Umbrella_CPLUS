import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import type { Database } from "@/lib/supabase/database.types";

/** Las metas que son colchón (fondo de emergencia y de paz): no cuentan como capital que trabaja. */
export const METAS_DE_DEFENSA = ["defensa:fondo_emergencia", "defensa:fondo_paz"] as const;

type MetaConSaldo = { goal_type: string | null; current_amount: unknown; currency: string };

/** Lo ahorrado en las metas de defensa, en `moneda`. Puro: lo comparten el reporte y el cierre. */
export function sumarFondosDeDefensa(
  metas: readonly MetaConSaldo[],
  moneda: string,
  tasas: Awaited<ReturnType<typeof getFxRates>>,
): number {
  return metas
    .filter((g) => (METAS_DE_DEFENSA as readonly string[]).includes(g.goal_type ?? ""))
    .reduce(
      (s, g) => s + convertCurrency(Number(g.current_amount ?? 0), g.currency, moneda, tasas),
      0,
    );
}

/**
 * Lo ahorrado hoy en los fondos de defensa del hogar, en `moneda`. Para quien no leyó ya las
 * metas (el cierre mensual del patrimonio); el reporte usa `sumarFondosDeDefensa` sobre su propia
 * lectura.
 */
export async function leerFondosDeDefensa(
  db: SupabaseClient<Database>,
  memberIds: string[],
  moneda: string,
): Promise<number> {
  const [{ data }, tasas] = await Promise.all([
    db
      .from("savings_goals")
      .select("goal_type,current_amount,currency")
      .in("user_id", memberIds)
      .in("goal_type", [...METAS_DE_DEFENSA]),
    getFxRates(),
  ]);
  return sumarFondosDeDefensa(data ?? [], moneda, tasas);
}
