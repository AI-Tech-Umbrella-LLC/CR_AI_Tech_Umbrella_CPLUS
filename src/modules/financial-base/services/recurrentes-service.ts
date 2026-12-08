/**
 * Flujo · Recurrentes — servicio de solo lectura. Los compromisos del mes NO se vuelven
 * a calcular: son los de «libre para gastar» (monto, pagado, pendiente), así Recurrentes no puede
 * decir un «falta pagar» distinto al que Hoy ya descontó. Lo único propio es leer el presupuesto
 * del mes ANTERIOR para decir qué subió, qué es nuevo y qué ya no está.
 */
import "server-only";
import type { AuthContext } from "@/lib/auth/auth-context";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userCurrentPeriod } from "@/lib/time/user-time";
import { imputarCompromisos } from "@/modules/financial-base/engine/free-to-spend";
import { previousMonthPeriod } from "@/modules/financial-base/engine/period";
import {
  leerRecurrentes,
  type RecurrentesDelMes,
} from "@/modules/financial-base/engine/recurrentes";
import { getBudgetTotals } from "@/modules/financial-base/services/budget-service";
import {
  leerLibreDeUnMes,
  lineasDeGastoDe,
} from "@/modules/financial-base/services/free-to-spend-service";
import { sobresDeRecurrentes } from "@/modules/financial-base/services/recurrentes-sumados-service";
import type { Period } from "@/modules/financial-base/types";

export type RecurrentesDelMesDatos = RecurrentesDelMes & {
  moneda: string;
  /** Día de hoy dentro del mes y días del mes, como los da «libre para gastar». */
  hoy: number;
  diasDelMes: number;
  /** El día del mes en que se pagó cada compromiso (su primer pago), por id; sin pago, no está. */
  pagadoEl: Record<string, number>;
};

/**
 * Los recurrentes de un mes: el que está en curso o, con `periodoPedido`, uno cerrado. En los dos
 * casos los compromisos y lo pagado salen de la misma lectura que «libre para gastar».
 */
export async function getRecurrentesDelMes(
  ctx?: AuthContext,
  periodoPedido?: Period,
): Promise<RecurrentesDelMesDatos> {
  const periodo = periodoPedido ?? (await userCurrentPeriod(ctx));
  const [{ libre, pagos }, presupuestoAnterior, tasas, sobreDeRecurrente] = await Promise.all([
    leerLibreDeUnMes(periodo, ctx),
    getBudgetTotals(previousMonthPeriod(periodo), ctx),
    getFxRates(),
    sobresDeRecurrentes(ctx),
  ]);
  const pagadoEl: Record<string, number> = {};
  for (const p of pagos)
    if (pagadoEl[p.compromisoId] === undefined || p.dia < pagadoEl[p.compromisoId]!)
      pagadoEl[p.compromisoId] = p.dia;

  // El mes pasado se convierte con las tasas de HOY, igual que el mes en curso: comparar una
  // cuota en dólares contra sí misma con dos tipos de cambio distintos mediría el dólar, no la
  // cuota.
  // Con los mismos sobres que el mes en curso: si no, un cargo sumado tendría otro id el mes
  // pasado y se leería como «nuevo» en vez de compararse consigo mismo.
  const lineasAnteriores = lineasDeGastoDe(
    presupuestoAnterior.items,
    (monto, de) => convertCurrency(monto, de, libre.moneda, tasas),
    sobreDeRecurrente,
  );
  // Sin movimientos: del mes pasado solo importa cuánto ERA cada compromiso, no si se pagó.
  const { compromisos: anteriores } = imputarCompromisos(lineasAnteriores, []);

  return {
    moneda: libre.moneda,
    hoy: libre.hoy,
    diasDelMes: libre.diasDelMes,
    pagadoEl,
    ...leerRecurrentes({
      mes: `${periodo.year}-${String(periodo.month).padStart(2, "0")}`,
      compromisos: libre.compromisos,
      anteriores,
    }),
  };
}
