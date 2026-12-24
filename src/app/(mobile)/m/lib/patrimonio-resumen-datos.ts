/**
 * Patrimonio · Resumen de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - el neto, los activos, las deudas, el cambio contra el último cierre (`wealthVelocity`) y la
 *    composición por clase (`assetsByClass`): el resumen de patrimonio de siempre;
 *  - la serie: los cierres mensuales de patrimonio, con el mes en curso al valor de hoy.
 *
 * Igual que la pantalla anterior, anota el patrimonio del mes en curso antes de leer la serie:
 * es la que alimenta este gráfico y la que lee el asesor.
 */
import "server-only";

import { convertCurrency } from "@/lib/fx";
import { formatDecimal, formatMoney } from "@/lib/format";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO el barrel de rich-life: re-exporta componentes con gráficos.
import {
  ensureCurrentNetWorthSnapshot,
  getNetWorthHistory,
} from "@/modules/rich-life/services/net-worth-snapshot-service";
import { ASSET_LABEL } from "@/modules/rich-life/engine/rich-life-engine";
import { getRichLifeSummary } from "@/modules/rich-life/services/rich-life-service";

import { patrimonioResumenV2, type PatrimonioResumenV2 } from "./patrimonio-resumen-v2";
import type { ActivoEditable } from "./valor-de-activo";

export type PatrimonioResumenDatos = {
  vm: PatrimonioResumenV2;
  moneda: string;
  /**
   * Los activos anotados a mano, por la etiqueta de su clase en «De qué está hecho» (la misma de
   * `assetsByClass`), en su moneda propia: para actualizar su valor desde ese renglón.
   */
  editablesPorClase?: Record<string, ActivoEditable[]>;
};

export async function getPatrimonioResumenV2(): Promise<PatrimonioResumenDatos> {
  const resumen = await getRichLifeSummary();
  const moneda = resumen.currency;
  const ind = resumen.snapshot.indicators;
  await ensureCurrentNetWorthSnapshot(resumen);

  const [cierres, tasas, hoyISO] = await Promise.all([
    getNetWorthHistory().catch(() => []),
    getFxRates().catch(() => ({})),
    userToday(),
  ]);
  // Un cierre escrito en otra moneda se convierte con las tasas de hoy.
  const historia = cierres.map((c) => ({
    mes: c.period.slice(0, 7),
    neto:
      c.currency && c.currency !== moneda
        ? convertCurrency(c.netWorth, c.currency, moneda, tasas)
        : c.netWorth,
  }));
  // El mes en curso va al valor de HOY, esté o no anotado todavía.
  const esteMes = hoyISO.slice(0, 7);
  const sinEsteMes = historia.filter((p) => p.mes < esteMes);

  const editablesPorClase: Record<string, ActivoEditable[]> = {};
  for (const a of resumen.assets) {
    const etiqueta = ASSET_LABEL[a.assetClass];
    (editablesPorClase[etiqueta] ??= []).push({
      id: a.id,
      name: a.name,
      assetClass: a.assetClass,
      value: a.value,
      currency: a.currency,
      generatesIncome: a.generatesIncome,
      liquidity: a.liquidity ?? null,
    });
  }

  return {
    moneda,
    editablesPorClase,
    vm: patrimonioResumenV2(
      {
        neto: ind.netWorth,
        activos: ind.totalAssets,
        deudas: ind.totalLiabilities,
        cambio: ind.wealthVelocity,
        historia: [...sinEsteMes, { mes: esteMes, neto: ind.netWorth }],
        clases: resumen.snapshot.assetsByClass.map((c) => ({ etiqueta: c.label, valor: c.value })),
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatDecimal(n, 1),
    ),
  };
}
