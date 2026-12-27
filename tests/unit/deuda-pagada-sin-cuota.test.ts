/**
 * Una tarjeta en ₡0 sigue en la tabla con su cuota puesta. El presupuesto ya la soltaba, pero
 * Deudas la sumaba en «A pagar este mes» y Gastos ofrecía pagarla: dos totales para el mismo mes.
 */
import { describe, expect, it, vi } from "vitest";

const deuda = (id: string, balance: number, cuota: number) => ({
  id,
  name: id,
  balance,
  minPayment: cuota,
  currentPayment: cuota,
  extraMonthly: 1_000,
  insurance: 500,
  apr: 45,
  currency: "CRC",
  payDay: 20,
  isCurrent: true,
});

vi.mock("@/modules/control/services/control-service", () => ({
  listDebts: async () => [deuda("prestamo", 5_000_000, 216_000), deuda("tarjeta", 0, 92_500)],
  listDebtPaymentDatesThisMonth: async () => ({}),
}));
vi.mock("@/modules/financial-base", () => ({
  getBaseSummary: async () => ({ indicators: { incomeMonthly: 1_930_000, freeCashflow: 0 } }),
  getDisplayCurrency: async () => "CRC",
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({}) }));

import { getDebtsOverview } from "@/modules/control/services/debts-service";
import { buildExpenseJars, type JarEntities } from "@/modules/financial-base/engine/expense-jars";
import type { CategoryNode } from "@/modules/financial-base/services/categories-service";

describe("Deudas", () => {
  it("la pagada sigue en la lista, sin cuota ni vencimiento", async () => {
    const { debts } = await getDebtsOverview();
    const tarjeta = debts.find((d) => d.id === "tarjeta");
    expect(tarjeta).toMatchObject({
      balance: 0,
      minPayment: 0,
      monthlyPayment: 0,
      extraMonthly: 0,
      insurance: 0,
      nextDue: null,
      dueSoon: false,
    });
    expect(debts.reduce((s, d) => s + (d.monthlyPayment || d.minPayment), 0)).toBe(216_000);
    expect(debts.find((d) => d.id === "prestamo")?.nextDue).not.toBeNull();
  });
});

describe("el frasco Deudas de Gastos", () => {
  const grupo = {
    id: "g",
    key: "g_deudas",
    name: "Deudas",
    children: [],
  } as unknown as CategoryNode;
  const entities: JarEntities = {
    holding: [],
    rental: [],
    policy: [],
    goal: [],
    debt: [
      { id: "prestamo", name: "Préstamo", sub: "", amount: 216_000 },
      { id: "tarjeta", name: "Tarjeta", sub: "", amount: 0, saldada: true },
    ],
  };
  const frasco = (bySource: Record<string, number>, spentById: Record<string, number>) => {
    const [jar] = buildExpenseJars({
      tree: [grupo],
      budgetByKey: {},
      realByKey: {},
      entities,
      fmt: String,
      linkedBudget: { debt: { bySource, spentById, paymentCategoryId: null } },
    });
    if (jar?.kind !== "linked") throw new Error("esperaba el frasco vinculado");
    return { ids: jar.items.map((i) => i.id), total: jar.totals?.budget };
  };

  it("no pide pagar la que ya se pagó", () => {
    expect(frasco({ prestamo: 216_000 }, {})).toEqual({ ids: ["prestamo"], total: 216_000 });
  });

  it("la muestra en el mes de su último pago", () => {
    expect(frasco({ prestamo: 216_000 }, { tarjeta: 92_500 }).ids).toContain("tarjeta");
  });

  it("un mes anterior conserva la cuota que tuvo", () => {
    expect(frasco({ prestamo: 216_000, tarjeta: 92_500 }, {}).total).toBe(308_500);
  });
});
