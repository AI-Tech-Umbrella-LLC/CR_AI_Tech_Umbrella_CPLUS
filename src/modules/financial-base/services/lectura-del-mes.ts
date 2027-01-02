import "server-only";

/**
 * La lectura del mes, SOLO LECTURA (ola 1 del doc 24): lo que Flujo · Resumen v2 necesita para
 * decir la presión financiera, el mes en números y la lectura de la base, sin la vista completa.
 *
 * `loadBaseView` lo calcula igual, pero antes materializa el mes y guarda la foto del anterior;
 * la v2 ya materializó (`materializarMes`) y repetirlo duplicaría escrituras. Acá solo se lee: el
 * presupuesto, lo real, el resumen de la base y el flujo del mes, y se arma la misma lectura que
 * arma `loadBaseView` (mismo `readingInput`).
 */
import { isSupabaseConfigured } from "@/lib/auth/session";
import { formatMoney } from "@/lib/format";
import { userCurrentPeriod } from "@/lib/time/user-time";
import { computeV2Totals, composition } from "@/modules/financial-base/engine/base-v2";
import { parseMonthParam } from "@/modules/financial-base/engine/period";
import { buildBaseReading } from "@/modules/financial-base/engine/reading";
import { getBaseSummary } from "@/modules/financial-base/services/base-service";
import { getBudgetTotals } from "@/modules/financial-base/services/budget-service";
import { getMonthFlow } from "@/modules/financial-base/services/month-flow-service";
import { getRealTotals } from "@/modules/financial-base/services/transaction-service";
import type { V2View } from "@/modules/financial-base/components/v2/sections";

/** Las piezas de la vista de la base que la lectura usa, con los mismos nombres. */
export type LecturaDelMesEntrada = Pick<
  V2View,
  "currency" | "budget" | "real" | "monthFlow" | "financialPressure" | "baseReading"
>;

export async function leerLecturaDelMes(mesRaw?: string): Promise<LecturaDelMesEntrada | null> {
  if (!isSupabaseConfigured()) return null;
  const actual = await userCurrentPeriod();
  const period = parseMonthParam(mesRaw, actual);
  const [budget, real, base, monthFlow] = await Promise.all([
    getBudgetTotals(period),
    getRealTotals(period),
    getBaseSummary(),
    getMonthFlow(period),
  ]);
  const currency = real.currency;
  const totals = computeV2Totals({
    budgetIncome: budget.budgetIncome,
    realIncome: real.realIncome,
    budgetExpense: budget.budgetExpense,
    realExpense: real.realExpense,
  });
  return {
    currency,
    budget,
    real,
    monthFlow,
    financialPressure: base.indicators.financialPressure,
    baseReading: buildBaseReading({
      totals,
      financialPressure: base.indicators.financialPressure,
      expenseComposition: composition(real.expenseByKey),
      incomeComposition: composition(real.incomeByKey),
      topExpenseCategory: real.topExpenseCategory,
      currencyFormat: (n: number) => formatMoney(n, currency),
      periodLabel: period.label,
    }),
  };
}
