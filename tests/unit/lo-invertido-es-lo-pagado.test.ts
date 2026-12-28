/**
 * Lo invertido en una posición es lo que se pagó, no cantidad × un promedio de dos decimales.
 * `investment_holdings.average_cost` es numeric(18,2): una cripto comprada a 0,0462 queda en 0,05 y
 * sus $9.240 se leían $10.000. `cost_basis` sí guarda lo pagado.
 *
 * La base de mentira redondea al escribir como lo hacen esas columnas. Datos sintéticos.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Fila = Record<string, unknown>;
const bd = vi.hoisted(() => ({ tablas: {} as Record<string, Record<string, unknown>[]> }));

vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "u1" }),
  isSupabaseConfigured: () => true,
}));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "hh1",
  householdWriteScope: async () => ["u1"],
  householdMemberIds: async () => ["u1"],
}));
vi.mock("@/modules/financial-base/services/linked-transaction-service", async (orig) => ({
  ...(await orig<object>()),
  registerLinkedTransaction: async () => "t1",
  deleteLinkedTransaction: async () => {},
  getSystemCategoryId: async () => "cat",
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ from: consulta }),
}));

const DECIMALES: Record<string, number> = {
  average_cost: 2,
  cost_basis: 2,
  quantity: 8,
  unit_price: 8,
};
const comoColumna = (fila: Fila): Fila =>
  Object.fromEntries(
    Object.entries(fila).map(([k, v]) => {
      const d = DECIMALES[k];
      return [k, d !== undefined && typeof v === "number" ? Number(v.toFixed(d)) : v];
    }),
  );

/** Lo justo del cliente de Supabase: filtra por `eq`, lee, inserta y actualiza en memoria. */
function consulta(tabla: string) {
  const filas = (bd.tablas[tabla] ??= []);
  const filtros: ((f: Fila) => boolean)[] = [];
  let cambios: Fila | null = null;
  let nueva: Fila | null = null;
  const elegidas = () => filas.filter((f) => filtros.every((q) => q(f)));
  const ejecutar = () => {
    if (nueva) return [nueva];
    const r = elegidas();
    if (cambios) r.forEach((f) => Object.assign(f, comoColumna(cambios!)));
    return r;
  };
  const b = {
    select: () => b,
    in: () => b,
    gt: () => b,
    order: () => b,
    limit: () => b,
    is: (k: string, v: unknown) => (filtros.push((f) => (f[k] ?? null) === v), b),
    eq: (k: string, v: unknown) => (filtros.push((f) => !(k in f) || f[k] === v), b),
    update: (c: Fila) => ((cambios = c), b),
    insert: (f: Fila) => {
      nueva = { id: `${tabla}-${filas.length + 1}`, ...comoColumna(f) };
      filas.push(nueva);
      return b;
    },
    maybeSingle: async () => ({ data: ejecutar()[0] ?? null, error: null }),
    single: async () => ({ data: ejecutar()[0] ?? null, error: null }),
    then: (ok: (v: unknown) => unknown) =>
      Promise.resolve({ data: ejecutar(), error: null }).then(ok),
  };
  return b;
}

import { computePortfolioAnalytics } from "@/modules/wealth/engine/portfolio-engine";
import {
  buildHoldingPayload,
  DIVIDENDO_VACIO,
  semillaDeEdicion,
  type HoldingFormValues,
} from "@/modules/wealth/engine/holding-payload";
import { adjustContributionPrice } from "@/modules/wealth/services/contribution-service";
import {
  createHolding,
  HOLDING_COLS,
  listHoldings,
  recordHoldingSale,
  rowToHolding,
  updateHolding,
} from "@/modules/wealth/services/holdings-service";

const ctx = { db: { from: consulta } as never, userId: "u1" };
const cripto = {
  assetType: "cripto" as const,
  symbol: "MON",
  label: "Moneda de prueba",
  currency: "USD",
  registerExpense: false,
};
const comprar = (monto: number, precio: number) =>
  createHolding({ ...cripto, quantity: monto / precio, averageCost: precio } as never, ctx);
const invertido = async () => {
  const [h] = await listHoldings(ctx);
  return computePortfolioAnalytics([h!], {}).totalCostBasis;
};
const fila = (f: Fila) => rowToHolding({ ...FILA, ...f } as never);
const FILA = {
  id: "h1",
  investment_id: null,
  symbol: "MON",
  asset_type: "cripto",
  purchase_date: null,
  broker: null,
  currency: "USD",
  label: null,
};

beforeEach(() => {
  bd.tablas = {};
});

describe("al leer la posición", () => {
  it("se pide lo pagado a la base", () => {
    expect(HOLDING_COLS.split(",")).toContain("cost_basis");
  });

  it("una cripto pagada $9.240: invertido 9.240 y promedio 0,0462, no 10.000 y 0,05", async () => {
    await comprar(9_240, 0.0462);
    expect(bd.tablas.investment_holdings![0]).toMatchObject({
      average_cost: 0.05,
      cost_basis: 9_240,
    });
    expect(await invertido()).toBeCloseTo(9_240, 6);
    expect((await listHoldings(ctx))[0]!.averageCost).toBeCloseTo(0.0462, 8);
  });

  it("un promedio menor que un centavo, guardado en 0, no borra lo pagado", async () => {
    await comprar(100, 0.00002);
    expect(bd.tablas.investment_holdings![0]).toMatchObject({ average_cost: 0, cost_basis: 100 });
    expect(await invertido()).toBeCloseTo(100, 6);
  });

  it("una posición normal queda EXACTA como estaba, bit por bit", () => {
    for (const [quantity, average_cost] of [
      [10, 28.1],
      [2.5, 412.37],
      [0.05, 60_000.12],
      [3.33333333, 36],
      [1, 90_000_000],
      [120, 0.15],
    ] as const) {
      const cost_basis = Number((quantity * average_cost).toFixed(2));
      expect(fila({ quantity, average_cost, cost_basis }).averageCost).toBe(average_cost);
    }
  });

  it.each([
    ["sin dato", { quantity: 10, average_cost: 20, cost_basis: null }, 20],
    [
      "en 0, el valor por defecto de la columna",
      { quantity: 10, average_cost: 20, cost_basis: 0 },
      20,
    ],
    ["dice otra cosa, no un redondeo", { quantity: 10, average_cost: 20, cost_basis: 50 }, 20],
    ["posición por completar, sin unidades", { quantity: 0, average_cost: 0, cost_basis: 500 }, 0],
  ])("si lo pagado %s, se queda el promedio guardado", (_, f, esperado) => {
    expect(fila(f).averageCost).toBe(esperado);
  });
});

describe("con `cost_basis` en 0 y cantidad y promedio válidos, sigue cantidad × promedio", () => {
  // Filas sembradas a mano, sin compras registradas: nadie anotó lo pagado. Nunca «$0 invertido».
  it.each([
    [0.05, 60_000],
    [1.2, 2_500],
    [2_000, 0.45],
    [5_000, 0.12],
    [4, 410.5],
    [1, 0.01],
    [0.5, 0.01],
  ])("%s unidades a %s", async (quantity, average_cost) => {
    bd.tablas.investment_holdings = [{ ...FILA, quantity, average_cost, cost_basis: 0 }];
    expect((await listHoldings(ctx))[0]!.averageCost).toBe(average_cost);
    expect(await invertido()).toBe(quantity * average_cost);
  });

  it("y su próxima compra suma sobre ese monto, no sobre cero", async () => {
    bd.tablas.investment_holdings = [
      { ...FILA, label: cripto.label, quantity: 2_000, average_cost: 0.45, cost_basis: 0 },
    ];
    await comprar(100, 0.5);
    expect(bd.tablas.investment_holdings).toHaveLength(1);
    expect(bd.tablas.investment_holdings[0]).toMatchObject({ quantity: 2_200, cost_basis: 1_000 });
    expect(await invertido()).toBeCloseTo(1_000, 6);
  });
});

describe("al escribir, lo pagado se acumula sin arrastrar el redondeo", () => {
  it("diez compras de $1.000 suman $10.000", async () => {
    for (let i = 0; i < 10; i++) await comprar(1_000, 0.0462);
    expect(bd.tablas.investment_holdings).toHaveLength(1);
    expect(await invertido()).toBeCloseTo(10_000, 2);
  });

  it("vender la mitad deja la mitad de lo pagado", async () => {
    await comprar(9_240, 0.0462);
    const { id, quantity } = bd.tablas.investment_holdings![0]!;
    await recordHoldingSale({
      holdingId: id,
      saleDate: "2026-03-01",
      amount: 9_000,
      quantitySold: Number(quantity) / 2,
      currency: "USD",
    } as never);
    expect(await invertido()).toBeCloseTo(4_620, 1);
  });

  it("corregir el precio de un aporte no cambia lo pagado", async () => {
    await comprar(9_240, 0.0462);
    await comprar(400, 0.08);
    bd.tablas.holding_contributions = [
      {
        id: "a1",
        holding_id: bd.tablas.investment_holdings![0]!.id,
        amount: 400,
        unit_price: 0.08,
      },
    ];
    await adjustContributionPrice("a1", 0.1);
    expect(await invertido()).toBeCloseTo(9_640, 1);
  });
});

describe("editar sin tocar los montos no cambia la posición", () => {
  const valores = (h: ReturnType<typeof fila>, otros: Partial<HoldingFormValues> = {}) => {
    const s = semillaDeEdicion(h);
    return {
      category: "cripto",
      name: "Otro nombre",
      invested: String(s.invertido ?? ""),
      unitPrice: String(s.precio ?? ""),
      quantity: String(h.quantity),
      cur: "USD",
      symbol: "MON",
      livePrice: null,
      livePriceCurrency: "USD",
      ...DIVIDENDO_VACIO,
      ...otros,
    } as HoldingFormValues;
  };

  it("cambiar el nombre conserva unidades y lo pagado", async () => {
    await comprar(9_240, 0.0462);
    const antes = { ...bd.tablas.investment_holdings![0]! };
    const [h] = await listHoldings(ctx);
    expect(semillaDeEdicion(h!)).toEqual({ invertido: 9_240, precio: 0.0462 });
    await updateHolding(h!.id, buildHoldingPayload(valores(h!), h!));
    expect(bd.tablas.investment_holdings![0]).toMatchObject({
      quantity: antes.quantity,
      average_cost: 0.05,
      cost_basis: 9_240,
    });
  });

  it("cambiar el monto sí la cambia", () => {
    const h = fila({ quantity: 100, average_cost: 20, cost_basis: 2_000 });
    const p = buildHoldingPayload(valores(h, { invested: "3000" }), h);
    expect(p).toMatchObject({ quantity: 150, averageCost: 20 });
  });

  it("lo que se precarga nunca lleva tres decimales: el campo los leería como miles", () => {
    // 1,5 × 33,33 = 49,995 y 72,25 ÷ 2 = 36,125.
    expect(semillaDeEdicion({ quantity: 1.5, averageCost: 33.33 })).toEqual({
      invertido: 50,
      precio: 33.33,
    });
    expect(semillaDeEdicion({ quantity: 2, averageCost: 36.125 }).precio).toBe(36.13);
    expect(semillaDeEdicion({ quantity: 0, averageCost: 0 })).toEqual({});
  });
});
