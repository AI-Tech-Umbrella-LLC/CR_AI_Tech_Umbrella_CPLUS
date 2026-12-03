/**
 * «Libre para gastar» — el servicio. Se mockea SOLO la capa de datos (presupuesto, movimientos,
 * tasas y el reloj del usuario); la imputación y el cálculo corren de verdad encima.
 *
 * Lo que se fija acá es lo que el motor no puede ver: qué movimientos cuentan como gasto (la misma
 * regla que `getRealTotals`, para que el titular y el «Gastado» de Gastos sean un solo número), y
 * que «hoy» sale de la zona del usuario.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  hoy: "2026-12-18",
  items: [] as Record<string, unknown>[],
  txns: [] as Record<string, unknown>[],
  budgetIncome: 0,
  budgetExpense: 0,
}));

vi.mock("@/lib/time/user-time", () => ({
  userCurrentPeriod: async () => ({
    month: 12,
    year: 2026,
    from: "2026-12-01",
    to: "2026-12-31",
    label: "Diciembre 2026",
  }),
  userToday: async () => h.hoy,
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({}) }));
vi.mock("@/lib/fx", () => ({
  // Una tasa fija y visible: si el servicio dejara de convertir, los números de abajo no cierran.
  convertCurrency: (n: number, de: string, a: string) =>
    de === a ? n : de === "USD" ? n * 500 : n,
}));
vi.mock("@/modules/financial-base/services/budget-service", () => ({
  getBudgetTotals: async () => ({
    budgetIncome: h.budgetIncome,
    budgetExpense: h.budgetExpense,
    items: h.items,
    currency: "CRC",
  }),
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  listTransactions: async () => h.txns,
}));

import { getLibreParaGastar } from "@/modules/financial-base/services/free-to-spend-service";

const gasto = (over: Record<string, unknown>) => ({
  id: Math.random().toString(36).slice(2),
  kind: "gasto",
  amount: 0,
  currency: "CRC",
  occurredOn: "2026-12-05",
  status: "confirmed",
  categoryId: null,
  linkedKind: "none",
  linkedId: null,
  ...over,
});

beforeEach(() => {
  h.hoy = "2026-12-18";
  h.budgetIncome = 1_850_000;
  h.budgetExpense = 865_000;
  h.items = [
    {
      id: "i1",
      type: "income",
      name: "Salario",
      amount: 1_850_000,
      currency: "CRC",
      frequency: "mensual",
      categoryId: null,
    },
    {
      id: "a",
      type: "expense",
      name: "Alquiler",
      amount: 420_000,
      currency: "CRC",
      categoryId: "viv",
      sourceKind: "recurring",
      sourceId: "r1",
    },
    {
      id: "b",
      type: "expense",
      name: "Pago — Carro",
      amount: 370,
      currency: "USD",
      categoryId: "pagos",
      sourceKind: "debt",
      sourceId: "d1",
    },
    {
      id: "c",
      type: "expense",
      name: "Súper",
      amount: 260_000,
      currency: "CRC",
      categoryId: "super",
      sourceKind: "manual",
    },
  ];
  h.txns = [
    gasto({ amount: 420_000, categoryId: "viv", occurredOn: "2026-12-01" }),
    gasto({ amount: 90_000, categoryId: "super", occurredOn: "2026-12-06" }),
  ];
});

describe("getLibreParaGastar", () => {
  it("arma los tres términos con el presupuesto y los movimientos del mes", async () => {
    const r = await getLibreParaGastar();
    expect(r.ingresoEsperado).toBe(1_850_000);
    expect(r.gastoAHoy).toBe(510_000);
    expect(r.compromisosPendientes).toBe(185_000); // la cuota en USD, convertida
    expect(r.monto).toBe(1_155_000);
    expect(r.hoy).toBe(18);
    expect(r.diasDelMes).toBe(31);
  });

  it("cuenta como gasto lo mismo que `getRealTotals`: todo lo que no es ingreso y entra al presupuesto", async () => {
    h.txns.push(
      { ...gasto({ amount: 999_999 }), kind: "ingreso" }, // un ingreso no es gasto
      gasto({ amount: 40_000, countsInBudget: false }), // consumo de un frasco: ya salió al aportar
      gasto({ amount: 20, currency: "USD", categoryId: "super" }), // otra moneda: se convierte
    );
    const r = await getLibreParaGastar();
    expect(r.gastoAHoy).toBe(510_000 + 10_000);
  });

  it("un ingreso extra ya cobrado sube lo libre; el capital que vuelve, no", async () => {
    const base = (await getLibreParaGastar()).monto;
    h.txns.push({ ...gasto({ amount: 1_850_000 }), kind: "ingreso" }); // el salario: lo esperado
    expect((await getLibreParaGastar()).monto).toBe(base);
    h.txns.push({ ...gasto({ amount: 100_000 }), kind: "ingreso" }); // un extra
    expect((await getLibreParaGastar()).monto).toBe(base + 100_000);
    h.txns.push(
      { ...gasto({ amount: 500_000, linkedKind: "holding", linkedId: "h1" }), kind: "ingreso" },
      { ...gasto({ amount: 300_000, linkedKind: "goal", linkedId: "g1" }), kind: "ingreso" },
    );
    expect((await getLibreParaGastar()).monto).toBe(base + 100_000);
  });

  it("un pago vinculado a la deuda cubre su cuota aunque caiga en otro sobre", async () => {
    h.txns.push(gasto({ amount: 185_000, linkedKind: "debt", linkedId: "d1", categoryId: "otra" }));
    const r = await getLibreParaGastar();
    expect(r.compromisosPendientes).toBe(0);
    expect(r.monto).toBe(1_155_000); // pagar lo comprometido no cambia lo libre
  });

  it("«hoy» es el día del usuario, no el del servidor", async () => {
    h.hoy = "2026-12-02";
    const r = await getLibreParaGastar();
    expect(r.hoy).toBe(2);
    expect(r.veredicto).toBe("mes_recien_abierto");
    expect(r.ritmo[1]!.real).not.toBeNull();
    expect(r.ritmo[2]!.real).toBeNull();
  });

  it("sin líneas de gasto en el mes, el veredicto es «sin presupuesto»", async () => {
    h.items = h.items.filter((it) => it.type === "income");
    h.budgetExpense = 0;
    expect((await getLibreParaGastar()).veredicto).toBe("sin_presupuesto");
  });
});
