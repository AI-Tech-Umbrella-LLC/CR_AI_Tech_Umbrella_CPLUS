/**
 * El capital que trabaja tiene UNA definición (`capitalQueTrabaja`) que comparten el reporte de
 * patrimonio y el cierre mensual, y la historia de Libertad lee solo los cierres que lo guardaron.
 */
import { describe, it, expect } from "vitest";

import { capitalQueTrabaja, computePatrimonio } from "@/modules/wealth/engine/patrimonio-engine";
import { sumarFondosDeDefensa } from "@/modules/wealth/services/fondos-de-defensa-service";
import { capitalesPorMes } from "@/modules/rich-life/services/net-worth-snapshot-service";
import { readFileSync } from "node:fs";

describe("capitalQueTrabaja", () => {
  it("inversión + productivo + el líquido que sobra después del colchón", () => {
    expect(
      capitalQueTrabaja(
        { liquido: 5_000_000, inversion: 2_000_000, productivo: 1_000_000 },
        3_000_000,
      ),
    ).toBe(5_000_000);
  });

  it("si el colchón es más que el líquido, el líquido no aporta (nunca resta)", () => {
    expect(
      capitalQueTrabaja({ liquido: 1_000_000, inversion: 2_000_000, productivo: 0 }, 3_000_000),
    ).toBe(2_000_000);
  });

  it("es el mismo número que da el reporte", () => {
    const r = computePatrimonio({
      assetsByClass: {
        liquido: 5e6,
        inversion: 2e6,
        productivo: 1e6,
        uso_personal: 9e6,
        especial: 0,
      },
      totalLiabilities: 0,
      protectedCoverage: 0,
      protectionScore: 0,
      monthlyExpenses: 500_000,
      passiveIncomeMonthly: 0,
      netMonthlyIncome: 1e6,
      monthlyInvested: 0,
      badDebtMonthlyPayment: 0,
      diversification: "media",
      topConcentration: 0,
      age: 40,
      annualNetIncome: 12e6,
      essentialMonthlyExpenses: 0,
      desiredMonthlyLifestyle: null,
      defenseFundsBalance: 3e6,
      currency: "CRC",
    });
    expect(r.investableWealth).toBe(5e6);
  });
});

describe("sumarFondosDeDefensa", () => {
  it("suma solo el fondo de emergencia y el de paz, en la moneda pedida", () => {
    const tasas = { USD: 1, CRC: 500 };
    expect(
      sumarFondosDeDefensa(
        [
          { goal_type: "defensa:fondo_emergencia", current_amount: 1_000_000, currency: "CRC" },
          { goal_type: "defensa:fondo_paz", current_amount: 100, currency: "USD" },
          { goal_type: null, current_amount: 9_000_000, currency: "CRC" },
          { goal_type: "crecimiento", current_amount: 9_000_000, currency: "CRC" },
        ],
        "CRC",
        tasas,
      ),
    ).toBe(1_050_000);
  });
});

describe("capitalesPorMes", () => {
  const yo = "u1";
  it("solo los cierres que guardaron el capital, en orden, uno por mes con la fila propia primero", () => {
    expect(
      capitalesPorMes(
        [
          { user_id: "u2", period: "2026-02-01", breakdown: { capital: 7, currency: "CRC" } },
          { user_id: yo, period: "2026-02-01", breakdown: { capital: 8, currency: "CRC" } },
          { user_id: yo, period: "2026-01-01", breakdown: { capital: 5, currency: "USD" } },
          { user_id: yo, period: "2025-12-01", breakdown: { currency: "CRC", invested: 3 } },
          { user_id: "u2", period: "2026-03-01", breakdown: { capital: 9 } },
          { user_id: yo, period: "2026-04-01", breakdown: null },
        ],
        yo,
      ),
    ).toEqual([
      { period: "2026-01-01", capital: 5, currency: "USD" },
      { period: "2026-02-01", capital: 8, currency: "CRC" },
      { period: "2026-03-01", capital: 9, currency: null },
    ]);
  });
});

describe("el cierre mensual guarda el capital", () => {
  it("lo escribe en breakdown.capital con la definición compartida", () => {
    const src = readFileSync(
      "src/modules/rich-life/services/net-worth-snapshot-service.ts",
      "utf8",
    );
    expect(src).toMatch(/capitalQueTrabaja\(sumAssetsByClass\(assets\), fondos\)/);
    expect(src).toMatch(/\{ capital \}/);
  });

  it("la demo sembrada también lo guarda, para que Libertad tenga historia", () => {
    expect(readFileSync("scripts/demo/seed-demo-familia.mjs", "utf8")).toMatch(
      /\n\s+capital: Math\.round\(/,
    );
  });
});
