import "server-only";

/**
 * La foto para los widgets del teléfono. La pide la app nativa al abrir, por GET /api/widget, y la
 * ruta ya comprobó la sesión. Lleva el patrimonio: no se registra en ningún log ni se guarda.
 */
import { getLatest, getChange, findIndicator } from "@/lib/economic-indicators";
import { formateadorNumero } from "@/lib/format";
import { logger } from "@/lib/logger";
import { userCurrentPeriod, userToday } from "@/lib/time/user-time";
import { getDebtsOverview, getIndexRates } from "@/modules/control";
import { getExpenseRangeView } from "@/modules/financial-base";
import {
  aggregateNetWorth,
  getRichLifeSummary,
} from "@/modules/rich-life/services/rich-life-service";
import type { WidgetSnapshot } from "@/modules/rich-life/types";

export async function leerFotoDelWidget(): Promise<WidgetSnapshot | null> {
  try {
    const summary = await getRichLifeSummary();
    const ind = summary.snapshot.indicators;
    // `wealthVelocity` es el Δ mensual del patrimonio neto (dato ya calculado). El % vs
    // mes = Δ / patrimonio del mes anterior (= netWorth − Δ); null si no hay base previa.
    const vel = ind.wealthVelocity;
    let trendPct: number | null = null;
    if (vel !== null) {
      const prev = ind.netWorth - vel;
      if (prev !== 0) trendPct = (vel / Math.abs(prev)) * 100;
    }

    // Fila Ingresos·Gastos·Flujo: mismos valores (base.indicators.*) que el hero del
    // dashboard. Best-effort e independiente: si falla, la tarjeta se enfoca en el número.
    let incomeMonthly: number | null = null;
    let expenseMonthly: number | null = null;
    let freeCashflow: number | null = null;
    try {
      const agg = await aggregateNetWorth();
      incomeMonthly = agg.netMonthlyIncome;
      expenseMonthly = agg.monthlyExpenses;
      freeCashflow = agg.freeCashflow;
    } catch (e) {
      logger.warn("foto del widget: flujo no disponible", {
        message: e instanceof Error ? e.message : "?",
      });
    }

    // Gastado vs presupuestado del mes: calca EXACTO el headline del tab de Gastos
    // (getExpenseRangeView '1m' → Gasto planificado / Gasto real / % ejecución). Best-effort e
    // independiente: quedan null si no hay presupuesto/gastos este mes.
    let budgetExpense: number | null = null;
    let realExpense: number | null = null;
    try {
      const period = await userCurrentPeriod();
      const view = await getExpenseRangeView("1m", period);
      budgetExpense = view.budgetExpense;
      realExpense = view.realExpense;
    } catch (e) {
      logger.warn("foto del widget: presupuesto no disponible", {
        message: e instanceof Error ? e.message : "?",
      });
    }

    // Próximo pago de deuda (getDebtsOverview → DebtVM con nextDue ya calculado por el motor
    // due-dates, igual que /m/deudas). Elige la deuda con nextDue más cercano: la primera
    // pendiente (>= hoy); si todas están vencidas, la más reciente. Best-effort → null si nada.
    let nextDebtName: string | null = null;
    let nextDebtAmount: number | null = null;
    let nextDebtDue: string | null = null;
    try {
      const rates = await getIndexRates();
      const ov = await getDebtsOverview(rates);
      const today = await userToday();
      const withDue = ov.debts
        .filter((d) => d.nextDue)
        .map((d) => ({ d, due: d.nextDue!.slice(0, 10) }));
      const upcoming = withDue
        .filter((x) => x.due >= today)
        .sort((a, b) => a.due.localeCompare(b.due));
      const overdue = withDue
        .filter((x) => x.due < today)
        .sort((a, b) => b.due.localeCompare(a.due));
      const pick = upcoming[0] ?? overdue[0];
      if (pick) {
        nextDebtName = pick.d.name;
        nextDebtAmount = pick.d.monthlyPayment || pick.d.minPayment;
        nextDebtDue = pick.due;
      }
    } catch (e) {
      logger.warn("foto del widget: próximo pago no disponible", {
        message: e instanceof Error ? e.message : "?",
      });
    }

    // Indicador macro destacado (lib economic-indicators; global, sin user_id). Prioriza el dólar
    // (venta) y la inflación interanual; cae al primero con dato. Valor ya formateado como en la
    // vista de indicadores (es-CR, 2 decimales). Best-effort → campos null si no hay dato.
    let indicatorName: string | null = null;
    let indicatorValue: string | null = null;
    let indicatorChange: number | null = null;
    let indicatorUnit: string | null = null;
    try {
      const fmt2 = formateadorNumero({
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      for (const code of ["USDCRC_VENTA", "IPC", "TPM", "TBP"]) {
        const latest = await getLatest(code);
        if (!latest) continue;
        const num = fmt2.format(latest.value);
        indicatorName = findIndicator(code)?.label ?? code;
        indicatorUnit = latest.unit;
        indicatorValue =
          latest.unit === "percent" ? `${num}%` : latest.unit === "currency" ? `₡${num}` : num;
        const change = await getChange(code);
        indicatorChange = change.pctChange !== null ? change.pctChange * 100 : null;
        break;
      }
    } catch (e) {
      logger.warn("foto del widget: indicador no disponible", {
        message: e instanceof Error ? e.message : "?",
      });
    }

    return {
      patrimonioNeto: ind.netWorth,
      currency: summary.currency,
      trendPct,
      incomeMonthly,
      expenseMonthly,
      freeCashflow,
      budgetExpense,
      realExpense,
      nextDebtName,
      nextDebtAmount,
      nextDebtDue,
      indicatorName,
      indicatorValue,
      indicatorChange,
      indicatorUnit,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    logger.error("foto del widget: fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
}
