/**
 * Patrimonio · Inversiones de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - el valor, lo aportado (el costo) y cada posición con su rendimiento: el reporte del
 *    portafolio de siempre (`getPortfolioReport`), ya en la moneda de la persona;
 *  - la clase de cada posición: el nombre de su categoría; a una posición vieja sin categoría le
 *    toca la que le corresponde por tipo de activo, igual que en el formulario;
 *  - la serie: las fotos diarias del portafolio (`portfolio_snapshots`), que guardan lo que valía
 *    y lo que se había aportado. Se toma el cierre de cada mes, y el mes en curso va al valor de
 *    hoy.
 *
 * Igual que la pantalla anterior, antes de leer registra el aporte del mes de las posiciones
 * recurrentes: sin eso, quien solo usa el teléfono nunca vería ese aporte.
 */
import "server-only";

import { convertCurrency } from "@/lib/fx";
import { formatDecimal, formatMoney } from "@/lib/format";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userToday } from "@/lib/time/user-time";
import { CATEGORY_META } from "@/modules/wealth/constants";
import { isQuotedType } from "@/modules/wealth/engine/holding-contribution";
import { categoryFromAssetType } from "@/modules/wealth/engine/holding-payload";
// Rutas directas y NO el barrel de wealth: re-exporta componentes con gráficos.
import { ensureMonthlyContributions } from "@/modules/wealth/services/contribution-service";
import { getPortfolioReport } from "@/modules/wealth/services/portfolio-service";
import { getSnapshotHistory } from "@/modules/wealth/services/snapshot-service";

import type { PosicionAportable } from "./aporte-a-posicion";
import {
  cierresDeMes,
  patrimonioInversionesV2,
  type PatrimonioInversionesV2,
} from "./patrimonio-inversiones-v2";

export type PatrimonioInversionesDatos = {
  vm: PatrimonioInversionesV2;
  moneda: string;
  hoyISO?: string;
  /** Cada posición en su moneda propia (las filas guardadas), para aportarle en su hoja. */
  aportables?: Record<string, PosicionAportable>;
  /** A alguna posición le falta el precio de hoy: en el valor entra a su costo. */
  sinPrecio?: boolean;
};

export async function getPatrimonioInversionesV2(): Promise<PatrimonioInversionesDatos> {
  await ensureMonthlyContributions().catch(() => {});
  const [reporte, fotos, tasas, hoyISO] = await Promise.all([
    getPortfolioReport(),
    getSnapshotHistory("1Y").catch(() => []),
    getFxRates().catch(() => ({})),
    userToday(),
  ]);
  const moneda = reporte.currency;
  const a = reporte.analytics;
  // Una foto escrita en otra moneda se convierte con las tasas de hoy.
  const enMoneda = (n: number, de: string) =>
    de && de !== moneda ? convertCurrency(n, de, moneda, tasas) : n;

  return {
    moneda,
    hoyISO,
    sinPrecio: a.holdingsWithPerformance.some((h) => h.priceUnavailable),
    // De las filas guardadas (`reporte.holdings`, nativas), no de las del análisis: esas vienen
    // convertidas a la moneda de la cuenta.
    aportables: Object.fromEntries(
      reporte.holdings.map((h): [string, PosicionAportable] => [
        h.id,
        {
          id: h.id,
          nombre: h.label?.trim() || h.symbol,
          moneda: h.currency,
          cotizada: isQuotedType(h.assetType),
          // Con dos decimales, como se guarda: su hoja lo precarga en un campo de texto.
          costoPromedio: Math.round((h.averageCost ?? 0) * 100) / 100,
        },
      ]),
    ),
    vm: patrimonioInversionesV2(
      {
        valor: a.totalPortfolioValue,
        aportado: a.totalCostBasis,
        historia: cierresDeMes(
          fotos.map((f) => ({
            fecha: f.date,
            valor: enMoneda(f.portfolioValue, f.currency),
            aportado: enMoneda(f.investmentValue, f.currency),
          })),
          { mes: hoyISO.slice(0, 7), valor: a.totalPortfolioValue, aportado: a.totalCostBasis },
        ),
        posiciones: a.holdingsWithPerformance.map((h) => ({
          id: h.id,
          nombre: h.label?.trim() || h.symbol,
          clase: CATEGORY_META[h.category ?? categoryFromAssetType(h.assetType)].label,
          valor: h.currentValue,
          aportado: h.costBasis,
          sinPrecio: h.priceUnavailable,
          precioConHora: h.precioConHora,
        })),
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatDecimal(n, 1),
    ),
  };
}
