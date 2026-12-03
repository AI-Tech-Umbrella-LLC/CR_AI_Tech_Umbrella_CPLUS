/**
 * Comercios y anomalías — el servicio. Se mockea SOLO la capa de datos (movimientos, moneda,
 * tasas, nombres de categoría y el reloj del usuario); los dos motores corren de verdad encima.
 *
 * Lo que se fija acá es lo que los motores no pueden ver: la ventana que se pide, qué movimientos
 * cuentan como gasto (la regla de `getRealTotals`) y que todo llega en la moneda de visualización.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  txns: [] as Record<string, unknown>[],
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
  getCategoryNameMap: async () => ({ sup: "Supermercado", res: "Restaurantes" }),
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  listTransactions: async (periodo: { from: string; to: string }, _f: unknown, limite: unknown) => {
    h.pedido = { from: periodo.from, to: periodo.to };
    h.limite = limite;
    return h.txns;
  },
}));

import { getAnaliticaDeGasto } from "@/modules/financial-base/services/gasto-analitica-service";

let n = 0;
const t = (over: Record<string, unknown>) => ({
  id: `t${++n}`,
  kind: "gasto",
  amount: 0,
  currency: "CRC",
  occurredOn: "2026-12-05",
  categoryId: "sup",
  merchantOrSource: null,
  countsInBudget: true,
  ...over,
});

/** Tres meses de restaurantes a 100.000 y seis de súper con cinco compras de ~20.000. */
const historia = () => [
  ...["2026-11", "2026-10", "2026-09"].map((m) =>
    t({ categoryId: "res", amount: 100_000, occurredOn: `${m}-12` }),
  ),
  ...["2026-11", "2026-10", "2026-09", "2026-08", "2026-07", "2026-06"].flatMap((m) =>
    [18_000, 19_000, 20_000, 21_000, 22_000].map((v, i) =>
      t({ amount: v, occurredOn: `${m}-${10 + i}` }),
    ),
  ),
];

beforeEach(() => {
  h.txns = [];
  h.pedido = null;
  h.limite = "sin llamar";
});

describe("getAnaliticaDeGasto", () => {
  it("pide UNA ventana: el mes en curso más los seis anteriores, sin capar", async () => {
    await getAnaliticaDeGasto();
    expect(h.pedido).toEqual({ from: "2026-06-01", to: "2026-12-31" });
    expect(h.limite).toBeUndefined();
  });

  it("los comercios son los del MES, no los de la ventana", async () => {
    h.txns = [
      t({ amount: 30_000, merchantOrSource: "Auto Mercado" }),
      t({ amount: 12_000, merchantOrSource: "Uber", categoryId: "tra" }),
      t({ amount: 999_000, merchantOrSource: "Viejo", occurredOn: "2026-11-20" }),
    ];
    const r = await getAnaliticaDeGasto();
    expect(r.mes).toBe("2026-12");
    expect(r.moneda).toBe("CRC");
    expect(r.comercios.comercios.map((c) => c.nombre)).toEqual(["Auto Mercado", "Uber"]);
    expect(r.comercios.total).toBe(42_000);
  });

  it("cuenta como gasto lo mismo que el «Gastado» de la pantalla", async () => {
    h.txns = [
      t({ amount: 10_000, merchantOrSource: "Uber" }),
      // Un ingreso no es gasto, aunque traiga «comercio» (la fuente).
      t({ kind: "ingreso", amount: 900_000, merchantOrSource: "Empresa" }),
      // Fuera de presupuesto (consumo de un frasco): ya se contó al aportar.
      t({ amount: 50_000, merchantOrSource: "Taller", countsInBudget: false }),
      // Todo lo que no es ingreso cuenta, no solo `gasto`.
      t({ kind: "transferencia", amount: 5_000, merchantOrSource: "SINPE" }),
    ];
    const r = await getAnaliticaDeGasto();
    expect(r.comercios.total).toBe(15_000);
    expect(r.comercios.comercios.map((c) => c.nombre).sort()).toEqual(["SINPE", "Uber"]);
  });

  it("todo llega en la moneda de visualización", async () => {
    h.txns = [t({ amount: 20, currency: "USD", merchantOrSource: "Amazon" })];
    const r = await getAnaliticaDeGasto();
    expect(r.comercios.comercios[0]).toMatchObject({ nombre: "Amazon", total: 10_000 });
  });

  it("el límite de comercios llega al motor", async () => {
    h.txns = ["A uno", "B dos", "C tres"].map((m, i) =>
      t({ amount: 100 - i, merchantOrSource: m }),
    );
    const r = await getAnaliticaDeGasto(undefined, { limiteComercios: 1 });
    expect(r.comercios.comercios).toHaveLength(1);
    expect(r.comercios.resto.comercios).toBe(2);
  });

  it("las anomalías salen con el nombre de su categoría", async () => {
    h.txns = [
      ...historia(),
      t({ categoryId: "res", amount: 160_000, occurredOn: "2026-12-08" }),
      t({ amount: 95_000, occurredOn: "2026-12-04", merchantOrSource: "PriceSmart" }),
    ];
    const r = await getAnaliticaDeGasto();
    expect(r.anomalias.map((a) => [a.tipo, a.categoriaNombre])).toEqual([
      ["movimiento", "Supermercado"],
      ["categoria", "Restaurantes"],
    ]);
    expect(r.anomalias[0]).toMatchObject({ comercio: "PriceSmart", valor: 95_000 });
  });

  it("una categoría que ya no existe no rompe: se llama «Sin categoría»", async () => {
    h.txns = [
      ...["2026-11", "2026-10", "2026-09"].map((m) =>
        t({ categoryId: "borrada", amount: 100_000, occurredOn: `${m}-12` }),
      ),
      t({ categoryId: "borrada", amount: 200_000 }),
    ];
    const r = await getAnaliticaDeGasto();
    expect(r.anomalias[0]).toMatchObject({ tipo: "categoria", categoriaNombre: "Sin categoría" });
  });

  it("el piso es el 1 % del gasto mensual promedio: lo que no lo supera se calla", async () => {
    // Promedio mensual de la ventana: 6.000.000 / 6 = 1.000.000 → piso 10.000.
    const fondo = ["2026-11", "2026-10", "2026-09", "2026-08", "2026-07", "2026-06"].map((m) =>
      t({ categoryId: "alq", amount: 1_000_000 - 6_000, occurredOn: `${m}-01` }),
    );
    const cafe = ["2026-11", "2026-10", "2026-09"].map((m) =>
      t({ categoryId: "caf", amount: 2_000, occurredOn: `${m}-12` }),
    );
    h.txns = [...fondo, ...cafe, t({ categoryId: "caf", amount: 9_000 })];
    // 9.000 es 4,5 × el promedio del café, pero son ₡7.000 de más: por debajo del piso.
    expect((await getAnaliticaDeGasto()).anomalias).toEqual([]);
    h.txns = [...fondo, ...cafe, t({ categoryId: "caf", amount: 15_000 })];
    expect((await getAnaliticaDeGasto()).anomalias).toHaveLength(1);
  });

  it("sin movimientos devuelve vacío, no un error", async () => {
    const r = await getAnaliticaDeGasto();
    expect(r.comercios.comercios).toEqual([]);
    expect(r.anomalias).toEqual([]);
  });
});
