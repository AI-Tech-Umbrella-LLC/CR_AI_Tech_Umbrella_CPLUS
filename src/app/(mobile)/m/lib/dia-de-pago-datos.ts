/**
 * Día de pago (H-08) — de dónde sale cada dato. Solo lectura, con la sesión (RLS) y solo
 * composición de servicios que ya existen:
 *
 *  - los ingresos del mes: los movimientos confirmados, sin lo vinculado a una meta o a una
 *    inversión (un retiro, una venta, un dividendo), la misma frontera de «Ingresos, leídos»;
 *  - lo que falta de cada sobre: su límite menos lo gastado, en su moneda, del frasco de siempre;
 *  - lo que falta de cada fondo y cada meta: su aporte mensual menos lo aportado este mes, en su
 *    moneda. Gastar de una meta no resta: ese movimiento va fuera del presupuesto.
 *
 * Nada de esto se llama con la bandera apagada.
 */
import "server-only";

import type { AporteHecho, Destino, IngresoARepartir, Tasas } from "@/lib/dia-de-pago/reparto";
import { faltaDelAporte, faltaDelSobre, sePuedeRepartir } from "@/lib/dia-de-pago/reparto";
import { requireUser } from "@/lib/auth/session";
import { householdMemberIds } from "@/lib/household/active";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { userCurrentPeriod, userToday } from "@/lib/time/user-time";
// Rutas directas y NO los barrels: re-exportan componentes con gráficos.
import { listGoals } from "@/modules/control/services/control-service";
import { monthPeriod } from "@/modules/financial-base/engine/period";
import { getDisplayCurrency } from "@/modules/financial-base/services/base-service";
import { listCategoryTree } from "@/modules/financial-base/services/categories-service";
import { getExpenseJarsAsOf } from "@/modules/financial-base/services/expense-jars-service";
import { listTransactions } from "@/modules/financial-base/services/transaction-service";

import { esUnFondo } from "./fondo-o-meta";

/** Un ingreso del mes, con el id de su movimiento. */
export type IngresoDelMes = IngresoARepartir & { id: string };

export type DatosDelReparto = {
  hoyISO: string;
  destinos: Destino[];
  tasas: Tasas;
};

/** Los ingresos de este mes que se pueden repartir, del más nuevo al más viejo. */
export async function getIngresosParaRepartir(): Promise<IngresoDelMes[]> {
  const movimientos = await listTransactions(await userCurrentPeriod(), {
    kind: "ingreso",
    status: "confirmed",
  });
  return movimientos
    .filter(
      (t) =>
        t.amount > 0 &&
        t.linkedKind !== "goal" &&
        t.linkedKind !== "holding" &&
        sePuedeRepartir(t.currency),
    )
    .map((t) => ({
      id: t.id,
      nombre: t.merchantOrSource || t.description || "Ingreso",
      monto: t.amount,
      moneda: t.currency,
      fecha: t.occurredOn,
    }));
}

/**
 * Los aportes a cada fondo y cada meta en el mes de `fecha`.
 *
 * Consulta propia y no `listTransactions`, que descarta el error y devuelve una lista vacía: acá
 * «no pude leer» no puede confundirse con «no hay aportes», porque al reintentar se volvería a
 * mandar uno que ya se guardó. Si la base falla, lanza.
 */
export async function getAportesDelMes(fecha: string): Promise<Map<string, AporteHecho[]>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const mes = monthPeriod(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)));
  const { data, error } = await supabase
    .from("transactions")
    .select("id,amount,currency,linked_id,counts_in_budget")
    .in("user_id", await householdMemberIds(supabase, user.id))
    .eq("linked_kind", "goal")
    .eq("kind", "gasto")
    .gte("occurred_on", mes.from)
    .lte("occurred_on", mes.to);
  if (error) throw new Error(error.message);

  const porMeta = new Map<string, AporteHecho[]>();
  for (const t of data ?? []) {
    if (!t.linked_id || t.counts_in_budget === false) continue;
    const aporte = { id: t.id, monto: Number(t.amount), moneda: t.currency };
    porMeta.set(t.linked_id, [...(porMeta.get(t.linked_id) ?? []), aporte]);
  }
  return porMeta;
}

/** Los sobres, los fondos y las metas de la persona, con lo que le falta a cada uno este mes. */
export async function getDatosDelReparto(): Promise<DatosDelReparto> {
  const [hoyISO, periodo, moneda, arbol] = await Promise.all([
    userToday(),
    userCurrentPeriod(),
    getDisplayCurrency(),
    listCategoryTree("expense"),
  ]);
  const [frascos, metas, aportes, tasas] = await Promise.all([
    getExpenseJarsAsOf({ tree: arbol, period: periodo, asOf: hoyISO, currency: moneda }),
    listGoals(),
    getAportesDelMes(hoyISO),
    getFxRates(),
  ]);

  // Solo los sobres con límite: sin límite no hay contra qué medir cuánto falta.
  const sobres: Destino[] = frascos
    .flatMap((f) => (f.kind === "normal" ? f.envelopes : []))
    .filter((s) => s.nativeBudget > 0)
    .map((s) => ({
      id: s.id,
      tipo: "sobre",
      nombre: s.name,
      moneda: s.currency,
      plan: s.nativeBudget,
      falta: faltaDelSobre(s.nativeBudget, s.nativeSpent),
      aportes: [],
    }));

  const fondosYMetas = metas.flatMap((g): Destino[] => {
    const objetivo = g.kind === "sobre" ? 0 : (g.periodAmount ?? g.targetAmount);
    // Una meta que ya llegó no pide más.
    if (objetivo > 0 && g.currentAmount >= objetivo) return [];
    // Uno en otra moneda viene de conciliar un movimiento viejo: sumarlo tal cual mentiría.
    const delMes = (aportes.get(g.id) ?? []).filter((a) => a.moneda === g.currency);
    return [
      {
        id: g.id,
        tipo: esUnFondo(g) ? "fondo" : "meta",
        nombre: g.name,
        moneda: g.currency,
        plan: Math.max(0, g.monthlyContribution),
        falta: faltaDelAporte({
          aporteMensual: g.monthlyContribution,
          aportadoEsteMes: delMes.reduce((s, a) => s + a.monto, 0),
          ahorrado: g.currentAmount,
          objetivo,
        }),
        aportes: delMes,
      },
    ];
  });

  return { hoyISO, destinos: [...sobres, ...fondosYMetas], tasas };
}
