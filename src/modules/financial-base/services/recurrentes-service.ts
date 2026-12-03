/**
 * Flujo · Recurrentes — servicio de solo lectura. Los compromisos del mes en curso NO se vuelven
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
  getLibreParaGastar,
  lineasDeGastoDe,
} from "@/modules/financial-base/services/free-to-spend-service";

export type RecurrentesDelMesDatos = RecurrentesDelMes & {
  moneda: string;
  /** Día de hoy dentro del mes y días del mes, como los da «libre para gastar». */
  hoy: number;
  diasDelMes: number;
};

export async function getRecurrentesDelMes(ctx?: AuthContext): Promise<RecurrentesDelMesDatos> {
  const periodo = await userCurrentPeriod(ctx);
  const [libre, presupuestoAnterior, tasas] = await Promise.all([
    getLibreParaGastar(ctx),
    getBudgetTotals(previousMonthPeriod(periodo), ctx),
    getFxRates(),
  ]);

  // El mes pasado se convierte con las tasas de HOY, igual que el mes en curso: comparar una
  // cuota en dólares contra sí misma con dos tipos de cambio distintos mediría el dólar, no la
  // cuota.
  const lineasAnteriores = lineasDeGastoDe(presupuestoAnterior.items, (monto, de) =>
    convertCurrency(monto, de, libre.moneda, tasas),
  );
  // Sin movimientos: del mes pasado solo importa cuánto ERA cada compromiso, no si se pagó.
  const { compromisos: anteriores } = imputarCompromisos(lineasAnteriores, []);

  return {
    moneda: libre.moneda,
    hoy: libre.hoy,
    diasDelMes: libre.diasDelMes,
    ...leerRecurrentes({
      mes: `${periodo.year}-${String(periodo.month).padStart(2, "0")}`,
      compromisos: libre.compromisos,
      anteriores,
    }),
  };
}
