/**
 * Patrimonio y la pestaña Inversiones muestran el mismo valor. Los certificados, inmuebles y negocios
 * llevan un valor escrito a mano; Patrimonio los contaba por lo invertido y daba menos.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => {} }));

const base = { quantity: 1, currency: "CRC", assetType: "bono", investmentId: null };
const HOLDINGS = [
  // Un certificado que ya ganó intereses, ligado a su inversión.
  {
    ...base,
    id: "a",
    symbol: "CDP",
    averageCost: 1_800_000,
    currentValueManual: 1_906_000,
    investmentId: "inv-a",
  },
  // Otro en dólares: el valor escrito a mano también se convierte.
  {
    ...base,
    id: "b",
    symbol: "CDP$",
    averageCost: 2_000,
    currentValueManual: 2_018,
    currency: "USD",
  },
  // Sin valor a mano ni precio: queda lo invertido, como siempre.
  {
    ...base,
    id: "c",
    symbol: "X",
    averageCost: 50_000,
    currentValueManual: null,
    investmentId: "inv-c",
  },
];
vi.mock("@/modules/wealth/services/holdings-service", () => ({
  listHoldings: async () => HOLDINGS,
}));
vi.mock("@/modules/wealth/services/dividend-service", () => ({ listDividends: async () => [] }));
vi.mock("@/modules/wealth/services/wealth-service", () => ({
  getWealthSummary: async () => ({ readiness: { score: 50, level: "listo" } }),
}));
vi.mock("@/modules/financial-base", () => ({ getPrimaryCurrency: async () => "CRC" }));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({ USD: 1, CRC: 500 }) }));
vi.mock("@/lib/auth/auth-context", () => ({
  resolveAuth: async () => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "in", "eq", "gte", "order"]) q[m] = () => q;
    q.then = (r: (v: unknown) => unknown) => Promise.resolve(r({ data: [], error: null }));
    return { db: { from: () => q }, userId: "u" };
  },
}));

import {
  getPortfolioMarketValues,
  getPortfolioReport,
} from "@/modules/wealth/services/portfolio-service";

describe("valor de las inversiones", () => {
  it("Patrimonio toma el valor escrito a mano, convertido, y no lo invertido", async () => {
    const v = await getPortfolioMarketValues(undefined, { precios: "cache" });
    expect(v.byInvestmentId).toEqual({
      "inv-a": 1_906_000,
      _standalone: 2_018 * 500,
      "inv-c": 50_000,
    });
  });

  it("da el mismo total que la pestaña Inversiones", async () => {
    const [patrimonio, pestana] = await Promise.all([
      getPortfolioMarketValues(undefined, { precios: "cache" }),
      getPortfolioReport(),
    ]);
    expect(patrimonio.total).toBe(pestana.analytics.totalPortfolioValue);
  });
});
