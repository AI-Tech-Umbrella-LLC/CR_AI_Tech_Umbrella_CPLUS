/**
 * Flujo · Recurrentes — `getCargosRepetidos()`: qué le llega al motor. El motor se prueba puro en
 * `cargos-repetidos.test.ts`; acá va la frontera del servicio: lee la misma ventana que la
 * analítica de Gastos, convierte la moneda, y deja afuera lo que ya está anotado.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  txns: [] as Record<string, unknown>[],
  items: [] as Record<string, unknown>[],
  pedido: null as null | { from: string; to: string },
  limite: "sin llamar" as unknown,
}));

vi.mock("@/lib/time/user-time", () => ({
  userCurrentPeriod: async () => ({
    month: 12,
    year: 2026,
    from: "2026-12-01",
    to: "2026-12-31",
    label: "Diciembre 2026",
  }),
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({}) }));
vi.mock("@/lib/fx", () => ({
  convertCurrency: (n: number, de: string, a: string) =>
    de === a ? n : de === "USD" ? n * 500 : n,
}));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getDisplayCurrency: async () => "CRC",
}));
vi.mock("@/modules/financial-base/services/categories-service", () => ({
  getCategoryNameMap: async () => ({ subs: "Suscripciones", salud: "Salud" }),
}));
vi.mock("@/modules/financial-base/services/budget-service", () => ({
  getBudgetTotals: async () => ({ items: h.items, currency: "CRC" }),
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  listTransactions: async (periodo: { from: string; to: string }, _f: unknown, limite: unknown) => {
    h.pedido = { from: periodo.from, to: periodo.to };
    h.limite = limite;
    return h.txns;
  },
}));

import { getCargosRepetidos } from "@/modules/financial-base/services/cargos-repetidos-service";
import { getAnaliticaDeGasto } from "@/modules/financial-base/services/gasto-analitica-service";

let n = 0;
const t = (over: Record<string, unknown>) => ({
  id: `t${++n}`,
  kind: "gasto",
  amount: 0,
  currency: "CRC",
  occurredOn: "2026-12-05",
  categoryId: "subs",
  merchantOrSource: null,
  countsInBudget: true,
  linkedKind: "none",
  linkedId: null,
  ...over,
});
/** Un cobro en octubre, noviembre y diciembre de 2026. */
const tresMeses = (over: Record<string, unknown>) =>
  ["2026-12-12", "2026-11-12", "2026-10-12"].map((occurredOn) => t({ occurredOn, ...over }));

describe("getCargosRepetidos", () => {
  beforeEach(() => {
    h.items = [];
    h.txns = [];
    h.pedido = null;
    h.limite = "sin llamar";
  });

  it("lee la misma ventana que la analítica de Gastos, sin capar", async () => {
    await getCargosRepetidos();
    const propio = { pedido: h.pedido, limite: h.limite };
    await getAnaliticaDeGasto();
    expect(propio).toEqual({ pedido: h.pedido, limite: h.limite });
    expect(propio.pedido).toEqual({ from: "2026-06-01", to: "2026-12-31" });
    expect(propio.limite).toBeUndefined();
  });

  it("propone el cargo con su sobre por nombre y el monto en la moneda de visualización", async () => {
    h.txns = [
      ...tresMeses({ merchantOrSource: "Spotify", amount: 12, currency: "USD" }),
      ...tresMeses({ merchantOrSource: "Gimnasio", amount: 25_000, categoryId: "salud" }),
      ...tresMeses({ merchantOrSource: "Sin sobre", amount: 4_000, categoryId: null }),
    ];
    const r = await getCargosRepetidos();
    expect(r).toMatchObject({ moneda: "CRC", mes: "2026-12" });
    expect(
      r.cargos.map((c) => [c.nombre, c.monto, c.categoriaNombre, c.mesesSeguidos, c.diaHabitual]),
    ).toEqual([
      ["Gimnasio", 25_000, "Salud", 3, 12],
      ["Spotify", 6_000, "Suscripciones", 3, 12],
      ["Sin sobre", 4_000, null, 3, 12],
    ]);
  });

  it("lo vinculado a una deuda, una meta o una póliza ya es un compromiso: no se propone", async () => {
    h.txns = [
      ...tresMeses({
        merchantOrSource: "BAC Préstamo",
        amount: 185_000,
        linkedKind: "debt",
        linkedId: "d1",
      }),
      ...tresMeses({
        merchantOrSource: "INS",
        amount: 45_000,
        linkedKind: "policy",
        linkedId: "p1",
      }),
      ...tresMeses({ merchantOrSource: "Netflix", amount: 9_000 }),
    ];
    expect((await getCargosRepetidos()).cargos.map((c) => c.nombre)).toEqual(["Netflix"]);
  });

  it("un sobre que ya tiene una línea derivada está anotado; uno manual, no", async () => {
    h.txns = [
      ...tresMeses({ merchantOrSource: "Netflix", amount: 9_000, categoryId: "subs" }),
      ...tresMeses({ merchantOrSource: "Gimnasio", amount: 25_000, categoryId: "salud" }),
    ];
    h.items = [
      { type: "expense", categoryId: "subs", sourceKind: "recurring" },
      { type: "expense", categoryId: "salud", sourceKind: "manual" },
      { type: "income", categoryId: "salud", sourceKind: "recurring" }, // un ingreso no anota nada
    ];
    expect((await getCargosRepetidos()).cargos.map((c) => c.nombre)).toEqual(["Gimnasio"]);
  });

  it("lo que no cuenta en el presupuesto y los ingresos no entran", async () => {
    h.txns = [
      ...tresMeses({ merchantOrSource: "Traspaso", amount: 50_000, countsInBudget: false }),
      ...tresMeses({ merchantOrSource: "Cliente fijo", amount: 300_000, kind: "ingreso" }),
    ];
    expect((await getCargosRepetidos()).cargos).toEqual([]);
  });
});
