/**
 * Una posición vendida entera queda en la lista, pero no vale, no cuenta en lo invertido y no paga:
 * ni en el portafolio, ni en el presupuesto derivado, ni en los avisos de cobro. Una por completar
 * (cero unidades, valor real) no es una vendida. Todo inventado.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/household/active", async (orig) => ({
  ...(await orig<typeof import("@/lib/household/active")>()),
  householdMemberIds: async () => ["u1"],
}));

import type { AuthContext } from "@/lib/auth/auth-context";
import {
  ingresoPasivoDerivadoPromedio,
  syncDerivedBudget,
} from "@/modules/financial-base/services/derived-budget-service";
import { monthPeriod } from "@/modules/financial-base/engine/period";
import { importesDePosicion } from "@/modules/wealth/engine/importes-de-posicion";
import { payoutConfigurado } from "@/modules/wealth/engine/detalle-instrumento";
import {
  computePortfolioAnalytics,
  monthlyIncomeOf,
} from "@/modules/wealth/engine/portfolio-engine";
import { listDividendosPorCobrar } from "@/modules/wealth/services/dividend-service";
import { computeHoldingPerformance } from "@/modules/wealth/engine/portfolio-engine";
import { rowToHolding } from "@/modules/wealth/services/holdings-service";
import { comoNativo } from "@/modules/wealth/types";

const BASE = {
  investment_id: null,
  label: null,
  user_id: "u1",
  purchase_date: "2024-01-10",
  broker: null,
  currency: "USD",
  average_cost: 1000,
  current_value_manual: 1000 as number | null,
  needs_detail: false,
};
const cupon = {
  payout_enabled: true,
  payout_mode: "manual",
  payout_amount: 30,
  payout_frequency: "mensual",
  payout_next_date: "2026-02-01",
};
// Vendidas como quedaban antes: cero unidades con el valor, el cupón o la renta todavía guardados.
const NOTA = { ...BASE, ...cupon, id: "nota", symbol: "NOTA", asset_type: "nota_estructurada" };
const FONDO = {
  ...BASE,
  id: "fondo",
  symbol: "FONDO",
  asset_type: "fondo",
  rental_income: 50,
  rental_frequency: "mensual",
};
const ACCION = {
  ...BASE,
  id: "accion",
  symbol: "ABC",
  asset_type: "accion",
  current_value_manual: null,
};
const filas = (quantity: number) => [NOTA, FONDO, ACCION].map((h) => ({ ...h, quantity }));
const PAGO = {
  user_id: "u1",
  holding_id: "accion",
  amount: 120,
  currency: "USD",
  payment_date: "2026-01-05",
};

/** Base de mentira: aplica los filtros de igualdad y de conjunto que usan estas lecturas. */
function ctx(holdings: Record<string, unknown>[]): AuthContext {
  const tablas: Record<string, Record<string, unknown>[]> = {
    investment_holdings: holdings,
    dividends: [PAGO],
  };
  const from = (t: string) => {
    let r = tablas[t] ?? [];
    const q: Record<string, unknown> = {};
    for (const m of ["select", "gte", "lte", "lt", "neq", "not", "is", "or", "order", "limit"]) {
      q[m] = () => q;
    }
    q.eq = (c: string, v: unknown) => ((r = r.filter((f) => f[c] === v)), q);
    q.in = (c: string, v: unknown[]) => ((r = r.filter((f) => v.includes(f[c]))), q);
    q.gt = (c: string, v: number) => ((r = r.filter((f) => Number(f[c] ?? 0) > v)), q);
    q.maybeSingle = q.single = async () => ({ data: r[0] ?? null, error: null });
    q.then = (ok: (x: unknown) => unknown) => Promise.resolve({ data: r, error: null }).then(ok);
    return q;
  };
  return { db: { from }, userId: "u1" } as unknown as AuthContext;
}

describe("en el portafolio", () => {
  const precios = { ABC: 1500 };

  it("vendida entera: ni valor, ni invertido, ni ingreso por mes", () => {
    const h = filas(0).map((f) => rowToHolding(f));
    const a = computePortfolioAnalytics(h, precios);
    expect(a.holdingsWithPerformance).toHaveLength(3);
    expect(a).toMatchObject({ totalPortfolioValue: 0, totalCostBasis: 0, totalProfitLoss: 0 });
    expect(h.map(monthlyIncomeOf)).toEqual([0, 0, 0]);
    expect(payoutConfigurado(h[0]!, "2026-01-15")).toBeNull();
  });

  it("vendida entera: la fila y la hoja dicen lo mismo que el total", () => {
    for (const f of filas(0)) {
      const h = comoNativo(rowToHolding(f));
      const i = importesDePosicion(computeHoldingPerformance(h, undefined), h, "USD", { USD: 1 });
      expect(i).toMatchObject({ valor: 0, invertido: 0, ganancia: 0 });
    }
  });

  it("abierta: todo como siempre", () => {
    const h = filas(1).map((f) => rowToHolding(f));
    const a = computePortfolioAnalytics(h, precios);
    expect(a).toMatchObject({ totalPortfolioValue: 3500, totalCostBasis: 3000 });
    expect(h.map(monthlyIncomeOf)).toEqual([30, 50, 0]);
    expect(payoutConfigurado(h[0]!, "2026-01-15")).not.toBeNull();
  });

  it("por completar: su valor sigue contando", () => {
    const h = rowToHolding({ ...FONDO, quantity: 0, needs_detail: true });
    expect(computePortfolioAnalytics([h], {}).totalPortfolioValue).toBe(1000);
    expect(monthlyIncomeOf(h)).toBe(50);
  });
});

describe("en el presupuesto y los avisos", () => {
  const PERIODO = monthPeriod(2026, 1);
  const lineas = async (h: Record<string, unknown>[]) =>
    (await syncDerivedBudget(PERIODO, ctx(h), { simulacro: true }))?.porOrigen;

  it("abierta: proyecta el cupón, la renta y los dividendos cobrados", async () => {
    expect(await lineas(filas(1))).toEqual({ dividend: 2, rental: 1 });
    const p = await ingresoPasivoDerivadoPromedio(ctx(filas(1)));
    expect(p.map((x) => x.sourceId).sort()).toEqual(["accion", "fondo", "nota"]);
    expect(await listDividendosPorCobrar(ctx(filas(1)))).toHaveLength(1);
  });

  it("vendida entera: no proyecta nada ni avisa de un cobro", async () => {
    expect(await lineas(filas(0))).toEqual({});
    expect(await ingresoPasivoDerivadoPromedio(ctx(filas(0)))).toEqual([]);
    expect(await listDividendosPorCobrar(ctx(filas(0)))).toEqual([]);
  });

  it("por completar: su renta sigue proyectada", async () => {
    expect(await lineas([{ ...FONDO, quantity: 0, needs_detail: true }])).toEqual({ rental: 1 });
  });
});
