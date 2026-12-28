import { describe, expect, it } from "vitest";

import { convertCurrency } from "@/lib/fx";
import { formatMoney } from "@/lib/format";
import { importesDePosicion } from "@/modules/wealth/engine/importes-de-posicion";
import { computePortfolioAnalytics } from "@/modules/wealth/engine/portfolio-engine";
import { normalizeHoldings } from "@/modules/wealth/services/portfolio-service";
import { comoNativo } from "@/modules/wealth/types";

const TASAS = { USD: 1, CRC: 503.27 };

/** Números repetibles entre 0 y 1. */
function azar(semilla: number) {
  let s = semilla;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

/**
 * Lo que la lista, el selector y la hoja mostraban antes (costo × (1 + rendimiento)) contra lo que
 * muestran ahora, en posiciones normales en dólares: con costo, con precio, de cualquier tamaño.
 */
describe("importesDePosicion no cambia ningún número de una posición normal en USD", () => {
  it.each(["USD", "CRC"])("400 posiciones, cuenta en %s", (primaria) => {
    const r = azar(20_261_228);
    for (let i = 0; i < 400; i++) {
      const cruda = comoNativo({
        id: `p${i}`,
        symbol: "AAA",
        assetType: (["accion", "etf", "cripto"] as const)[i % 3]!,
        quantity: Number((10 ** (r() * 6 - 3)).toFixed(8)),
        averageCost: Number((0.01 + 10 ** (r() * 6 - 1)).toFixed(2)),
        currency: "USD",
      });
      const precio = cruda.averageCost * (0.3 + r() * 2);
      const [h] = computePortfolioAnalytics(normalizeHoldings([cruda], primaria, TASAS), {
        AAA: convertCurrency(precio, "USD", primaria, TASAS),
      }).holdingsWithPerformance;
      const ahora = importesDePosicion(h!, cruda, primaria, TASAS);

      const costo = cruda.quantity * cruda.averageCost;
      const antes = costo * (1 + h!.returnPct);
      expect(ahora.moneda).toBe("USD");
      expect(formatMoney(ahora.invertido, "USD")).toBe(formatMoney(costo, "USD"));
      expect(formatMoney(ahora.valor, "USD")).toBe(formatMoney(antes, "USD"));
      expect(formatMoney(ahora.ganancia, "USD")).toBe(formatMoney(antes - costo, "USD"));
      expect(ahora.precio).toBeCloseTo(cruda.averageCost * (1 + h!.returnPct), 6);
    }
  });
});
