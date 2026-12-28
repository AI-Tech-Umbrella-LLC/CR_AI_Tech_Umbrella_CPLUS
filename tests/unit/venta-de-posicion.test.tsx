/**
 * Vender o retirar de una posición: qué queda guardado y qué se rechaza antes de escribir. Con una
 * base de mentira que anota cada cambio, y los formularios dibujados. Todo inventado.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  fila: {} as Record<string, unknown>,
  cambios: [] as Record<string, unknown>[],
  ingresos: vi.fn(async (_t: unknown) => "txn-1"),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/revalidation", () => ({ revalidarRuta: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/auth/crecimiento", () => ({ exigirCrecimiento: async () => {} }));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "u1" }),
  getUser: async () => ({ id: "u1" }),
  isSupabaseConfigured: () => true,
}));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => null,
  householdMemberIds: async () => ["u1"],
  householdWriteScope: async () => ["u1"],
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: () => {
      const q: Record<string, unknown> = { error: null };
      for (const m of ["select", "eq", "in"]) q[m] = () => q;
      q.maybeSingle = async () => ({ data: b.fila, error: null });
      q.insert = async () => ({ error: null });
      q.update = (c: Record<string, unknown>) => (b.cambios.push(c), q);
      return q;
    },
  }),
}));
vi.mock("@/modules/financial-base", async (orig) => ({
  ...(await orig<typeof import("@/modules/financial-base")>()),
  avisoDeRepetido: async () => null,
  getSystemCategoryId: async () => "cat",
  registerLinkedTransaction: b.ingresos,
}));

import { SellHoldingForm } from "@/app/(mobile)/m/(app)/inversiones/inversiones-forms";
import { ToastProvider } from "@/app/(mobile)/m/components/form-kit";
import { contributeToHoldingAction, sellHoldingAction } from "@/modules/wealth/api/actions";
import { planContribution } from "@/modules/wealth/engine/holding-contribution";
import { computePortfolioAnalytics } from "@/modules/wealth/engine/portfolio-engine";
import { leerUnidades } from "@/modules/wealth/engine/venta-de-posicion";
import { rowToHolding } from "@/modules/wealth/services/holdings-service";
import { comoNativo } from "@/modules/wealth/types";

const ID = "11111111-1111-4111-8111-111111111111";
const FILA = {
  id: ID,
  investment_id: null,
  symbol: "ABC",
  asset_type: "accion",
  quantity: 11,
  average_cost: 100,
  cost_basis: 1100,
  purchase_date: "2024-01-10",
  broker: null,
  currency: "USD",
  label: "Acción de prueba",
  current_value_manual: null as number | null,
};
const MANUAL = {
  ...FILA,
  symbol: "FONDO",
  asset_type: "fondo",
  quantity: 1,
  average_cost: 1000,
  cost_basis: 1000,
  label: "Fondo de prueba",
  current_value_manual: 1000 as number | null,
};
const vender = (v: Record<string, unknown>) =>
  sellHoldingAction({ holdingId: ID, saleDate: "2026-01-15", currency: "USD", ...v });
const formulario = (fila: typeof FILA) =>
  renderToStaticMarkup(
    <ToastProvider>
      <SellHoldingForm
        holding={comoNativo(rowToHolding(fila))}
        currency="USD"
        onSuccess={() => {}}
      />
    </ToastProvider>,
  );

beforeEach(() => {
  b.fila = { ...FILA };
  b.cambios = [];
  b.ingresos.mockClear();
});

describe("no se puede vender más de lo que hay", () => {
  it("se rechaza, dice cuántas hay y no registra el ingreso", async () => {
    const r = await vender({ amount: 90_000, quantitySold: 500 });
    expect(r.ok).toBe(false);
    expect(r.fieldErrors?.quantitySold).toBe("Tenés 11 unidades. Vendé esa cantidad o menos.");
    expect(b.ingresos).not.toHaveBeenCalled();
    expect(b.cambios).toEqual([]);
  });

  it("una ya vendida entera no tiene más para vender", async () => {
    b.fila = { ...FILA, quantity: 0 };
    const r = await vender({ amount: 10, quantitySold: 1 });
    expect(r).toMatchObject({
      ok: false,
      message: expect.stringContaining("ya no tiene unidades"),
    });
    expect(b.ingresos).not.toHaveBeenCalled();
  });

  it("vender una parte baja las unidades y lo invertido", async () => {
    expect((await vender({ amount: 500, quantitySold: 4 })).ok).toBe(true);
    expect(b.cambios).toEqual([{ quantity: 7, cost_basis: 700 }]);
    expect(b.ingresos).toHaveBeenCalledTimes(1);
  });

  it("vender todas deja cero exacto, también con ocho decimales", async () => {
    b.fila = { ...FILA, quantity: 8.58536585 };
    await vender({ amount: 500, quantitySold: 8.585365851 });
    expect(b.cambios).toEqual([{ quantity: 0, cost_basis: 0 }]);
  });
});

describe("vender una cotizada pide las unidades", () => {
  it.each(["accion", "etf", "cripto"])("%s: sin unidades no hay venta ni ingreso", async (tipo) => {
    b.fila = { ...FILA, asset_type: tipo };
    const r = await vender({ amount: 800 });
    expect(r.ok).toBe(false);
    expect(r.fieldErrors?.quantitySold).toBe(
      "Escribí cuántas unidades vendiste. Tenés 11 unidades.",
    );
    expect(b.ingresos).not.toHaveBeenCalled();
    expect(b.cambios).toEqual([]);
  });

  it("el campo no dice «opcional» y ofrece venderlas todas", () => {
    const html = formulario(FILA);
    expect(html).not.toContain("opcional");
    expect(html).toContain("Vendí todas");
  });
});

describe("de una posición manual se retira un monto", () => {
  const CERRADA = { quantity: 0, cost_basis: 0, current_value_manual: 0 };
  beforeEach(() => {
    b.fila = { ...MANUAL };
  });

  /** Fila, hoja, total y pantalla nueva salen de esta cuenta. */
  const despues = () =>
    computePortfolioAnalytics([rowToHolding({ ...MANUAL, ...b.cambios[0] })], {});

  it("retirar una parte baja el valor", async () => {
    expect((await vender({ amount: 300 })).ok).toBe(true);
    expect(b.cambios).toEqual([{ current_value_manual: 700 }]);
    expect(despues().totalPortfolioValue).toBe(700);
  });

  it("sin valor escrito, baja de lo invertido", async () => {
    b.fila = { ...MANUAL, current_value_manual: null };
    await vender({ amount: 300 });
    expect(b.cambios).toEqual([{ current_value_manual: 700 }]);
  });

  it.each([
    ["por el valor entero", { amount: 1000 }],
    ["por más de lo que decía valer", { amount: 1200 }],
    ["por menos, marcada como vendida entera", { amount: 900, soldAll: true }],
  ])("%s, la posición y el total quedan en cero", async (_caso, venta) => {
    expect((await vender(venta)).ok).toBe(true);
    expect(b.cambios).toEqual([CERRADA]);
    expect(despues()).toMatchObject({ totalPortfolioValue: 0, totalCostBasis: 0 });
  });

  it("las unidades de una pantalla vieja no dejan un valor fantasma", async () => {
    await vender({ amount: 1000, quantitySold: 1 });
    expect(despues().totalPortfolioValue).toBe(0);
    b.cambios = [];
    await vender({ amount: 300, quantitySold: 1 });
    expect(b.cambios).toEqual([{ current_value_manual: 700 }]);
  });

  it("de una cerrada no se retira más", async () => {
    b.fila = { ...MANUAL, ...CERRADA };
    expect(await vender({ amount: 10 })).toMatchObject({ ok: false });
    expect(b.ingresos).not.toHaveBeenCalled();
  });

  it("el formulario no pide unidades: dice cuánto vale", () => {
    const html = formulario(MANUAL);
    expect(html).not.toMatch(/unidad/i);
    expect(html).toContain("Hoy vale $1.000.");
    expect(html).toContain("Vendí o retiré todo");
  });

  it("aportar a una cerrada la vuelve a abrir desde cero", async () => {
    b.fila = { ...MANUAL, ...CERRADA };
    const r = await contributeToHoldingAction({
      holdingId: ID,
      amount: 400,
      currency: "USD",
      occurredOn: "2026-01-20",
    });
    expect(r.ok).toBe(true);
    expect(b.cambios).toContainEqual(
      expect.objectContaining({ quantity: 1, average_cost: 400, current_value_manual: 400 }),
    );
    // Una que quedó cerrada con un valor viejo no lo recupera.
    const h = rowToHolding({ ...MANUAL, quantity: 0, current_value_manual: 5000 });
    expect(planContribution(h, { amount: 400 })).toMatchObject({ newInvested: 400, newValue: 400 });
  });
});

describe("las unidades como se escriben", () => {
  it.each([
    ["4", 11, 4],
    ["0,125", 1, 0.125],
    ["8.585", 8.58536585, 8.585],
    ["8,58536585", 8.58536585, 8.58536585],
    ["1.000", 5000, 1000],
    ["1,125", 5000, 1.125],
    ["0,00000125", 1, 0.00000125],
    ["1.234,5", 5000, 1234.5],
    [".5", 1, 0.5],
    ["", 11, undefined],
    ["-3", 11, undefined],
    ["todas", 11, undefined],
  ])("«%s» con %s disponibles son %s", (texto, hay, son) => {
    expect(leerUnidades(texto, hay)).toBe(son);
  });

  it("el formulario dice cuántas hay y no le pone moneda a una cantidad", () => {
    const html = formulario(FILA);
    expect(html).toContain("Tenés 11 unidades.");
    const campo = html.slice(html.indexOf("Unidades vendidas"), html.indexOf("Fecha de la venta"));
    expect(campo).not.toContain("m-money");
    expect(campo).not.toContain('placeholder="todas"');
  });
});
