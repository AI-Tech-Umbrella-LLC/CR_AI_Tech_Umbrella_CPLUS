/**
 * De dónde salen los datos del ritual de cierre. Con los servicios simulados: qué mes se les pide,
 * qué veredicto se usa en cada caso y que los pagos vinculados no entran en «el gasto que creció».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getFotoDelMes, getBudgetTotals, getLibreParaGastar, getRealTotals, listTransactions } =
  vi.hoisted(() => ({
    getFotoDelMes: vi.fn(),
    getBudgetTotals: vi.fn(),
    getLibreParaGastar: vi.fn(),
    getRealTotals: vi.fn(),
    listTransactions: vi.fn(),
  }));
vi.mock("server-only", () => ({}));
let hoy = "2026-12-02";
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => hoy }));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({ USD: 1, CRC: 500 }) }));

vi.mock("@/lib/rhythm/rhythm-service", () => ({ getFotoDelMes }));
vi.mock("@/modules/financial-base/services/budget-service", () => ({ getBudgetTotals }));
vi.mock("@/modules/financial-base/services/free-to-spend-service", () => ({ getLibreParaGastar }));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  getRealTotals,
  listTransactions,
}));

import { getRitualDeCierre } from "@/app/(mobile)/m/lib/cierre-del-mes-datos";
import { calcularLibreParaGastar } from "@/modules/financial-base/engine/free-to-spend";

type Txn = { amount: number; currency: string; categoryId: string; linkedKind?: string };
const totales = (expenseTxns: Txn[]) => ({
  currency: "CRC",
  realExpense: 300_000,
  expenseTxns,
  expenseByKey: {
    transporte: { label: "Transporte", value: 0 },
    deuda: { label: "Cuotas", value: 0 },
  },
});
const BASE = {
  kind: "gasto",
  amount: 20,
  currency: "USD",
  occurredOn: "2026-11-10",
  origin: "manual",
};
const repetir = (t: Txn, n = 5) => Array.from({ length: n }, () => t);

beforeEach(() => {
  vi.clearAllMocks();
  hoy = "2026-12-02";
  getFotoDelMes.mockResolvedValue({ diasDelMes: 30, sobres: [] });
  getBudgetTotals.mockResolvedValue({
    budgetExpense: 400_000,
    derivedKeys: [],
    items: [
      { sourceKind: "debt", sourceId: "d1", amount: 90_000 },
      { sourceKind: "goal", sourceId: "g1", amount: 10_000 },
      { sourceKind: "manual", sourceId: null, amount: 10_000 },
    ],
  });
  listTransactions.mockResolvedValue(
    Array.from({ length: 6 }, () => ({
      kind: "gasto",
      amount: 20,
      currency: "USD",
      occurredOn: "2026-11-10",
      origin: "manual",
      categoryId: "transporte",
    })).concat([
      // El aporte a la meta nace sin categoría y no es «un movimiento sin sobre».
      { ...BASE, categoryId: null, linkedKind: "goal", linkedId: "g1" },
      { ...BASE, categoryId: null },
    ] as never[]),
  );
  getRealTotals.mockImplementation(async (p: { month: number }) =>
    p.month === 11
      ? totales([
          ...repetir({ amount: 40, currency: "USD", categoryId: "transporte" }),
          ...repetir({ amount: 90_000, currency: "CRC", categoryId: "deuda", linkedKind: "debt" }),
        ])
      : totales([
          ...repetir({ amount: 10_000, currency: "CRC", categoryId: "transporte" }),
          ...repetir({ amount: 10, currency: "CRC", categoryId: "deuda", linkedKind: "debt" }),
        ]),
  );
});

describe("los datos del ritual", () => {
  it("fuera de los días de cierre no consulta nada", async () => {
    hoy = "2026-12-15";
    expect(await getRitualDeCierre()).toBeNull();
    for (const f of [getFotoDelMes, getBudgetTotals, getRealTotals, listTransactions])
      expect(f).not.toHaveBeenCalled();
  });

  it("del 1 al 5 lee el mes cerrado, con el veredicto de Flujo · Gastos", async () => {
    const r = await getRitualDeCierre();
    expect(getFotoDelMes.mock.calls[0]![0]).toMatchObject({ year: 2026, month: 11 });
    expect(getLibreParaGastar).not.toHaveBeenCalled();
    expect(r).toMatchObject({
      tipo: "completo",
      veredicto: "Cerró ₡100.000 por debajo del presupuesto",
      gasto: "Gastaste ₡300.000 de ₡400.000 presupuestados.",
      pendientes: [
        { texto: "1 cuota de deuda sin registrar", ruta: "/m/deudas" },
        { texto: "1 movimiento sin sobre", ruta: "/m/transacciones?mes=2026-11" },
      ],
    });
  });

  it("el gasto que creció se convierte a una sola moneda y no mira los pagos vinculados", async () => {
    // $40 × 5 a ₡500 = ₡100.000, contra ₡50.000 en octubre. La deuda creció mucho más y no cuenta.
    expect(await getRitualDeCierre()).toMatchObject({
      aprendizaje: {
        tipo: "crecimiento",
        titulo: "En Transporte gastaste ₡50.000 más que en octubre",
        detalle: "Pasó de ₡50.000 a ₡100.000, al tipo de cambio de hoy.",
      },
    });
  });

  it("en enero lee diciembre del año anterior", async () => {
    hoy = "2027-01-03";
    await getRitualDeCierre();
    expect(getFotoDelMes.mock.calls[0]![0]).toMatchObject({ year: 2026, month: 12 });
  });

  it("del 28 en adelante el veredicto es el de Hoy", async () => {
    hoy = "2026-11-28";
    getLibreParaGastar.mockResolvedValue(
      calcularLibreParaGastar({
        moneda: "CRC",
        diasDelMes: 30,
        hoy: 28,
        ingresoEsperado: 900_000,
        ingresoReal: 900_000,
        presupuestoGasto: 400_000,
        compromisos: [],
        gastos: [{ dia: 3, valor: 200_000, compromisoId: null }],
      } as Parameters<typeof calcularLibreParaGastar>[0]),
    );
    const r = await getRitualDeCierre();
    if (r?.tipo !== "completo") throw new Error("se esperaba el ritual completo");
    expect(r.veredicto).toMatch(/^Vas ₡[\d.]+ por debajo del ritmo ideal\.$/);
    expect(r.gasto).toBe("Llevás gastados ₡200.000 de ₡400.000 presupuestados.");
    expect(r.pendientes.at(-1)!.ruta).toBe("/m/transacciones");
  });

  it("sin ingresos cargados la frase de Hoy pide una tarea: acá va lo gastado", async () => {
    hoy = "2026-11-28";
    getLibreParaGastar.mockResolvedValue(
      calcularLibreParaGastar({
        moneda: "CRC",
        diasDelMes: 30,
        hoy: 28,
        ingresoEsperado: 0,
        ingresoReal: 0,
        presupuestoGasto: 400_000,
        compromisos: [],
        gastos: [{ dia: 3, valor: 200_000 }],
      }),
    );
    expect(await getRitualDeCierre()).toMatchObject({
      veredicto: "Llevás gastados ₡200.000 de ₡400.000 presupuestados.",
      gasto: null,
    });
  });

  it("un sobre que genera una deuda no es ni logro ni aprendizaje", async () => {
    getBudgetTotals.mockResolvedValue({
      budgetExpense: 400_000,
      derivedKeys: ["cuota"],
      items: [],
    });
    getFotoDelMes.mockResolvedValue({
      diasDelMes: 30,
      sobres: [
        {
          categoryId: "cuota",
          path: "Cuota",
          budget: 100,
          spent: 200,
          currency: "CRC",
          pesoBudget: 100,
        },
      ],
    });
    expect(await getRitualDeCierre()).toMatchObject({ aprendizaje: { tipo: "crecimiento" } });
  });

  it("sin la foto del mes falla, en vez de armar un cierre con lo que falta", async () => {
    getFotoDelMes.mockResolvedValue(null);
    await expect(getRitualDeCierre()).rejects.toThrow();
  });
});
