/**
 * Ingresos, leídos — el servicio. Se mockea SOLO la capa de datos (movimientos, líneas de ingreso,
 * moneda, tasas y el reloj del usuario); el motor corre de verdad encima.
 *
 * Lo que se fija acá es lo que el motor no puede ver: la ventana que se pide, qué cuenta como
 * ingreso, cómo se reconoce a una fuente de un mes al otro y que lo esperado se mensualiza.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  txns: [] as Record<string, unknown>[],
  lineas: [] as Record<string, unknown>[],
  pedidoTxns: null as null | { from: string; to: string; filtro: unknown; limite: unknown },
  pedidoLineas: null as null | { desde: string; hasta: string },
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
vi.mock("@/modules/financial-base/services/budget-service", () => ({
  listIncomeLinesBetween: async (
    desde: { year: number; month: number },
    hasta: { year: number; month: number },
  ) => {
    h.pedidoLineas = {
      desde: `${desde.year}-${desde.month}`,
      hasta: `${hasta.year}-${hasta.month}`,
    };
    return h.lineas;
  },
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  listTransactions: async (p: { from: string; to: string }, filtro: unknown, limite: unknown) => {
    h.pedidoTxns = { from: p.from, to: p.to, filtro, limite };
    return h.txns;
  },
}));

import {
  claveDeFuente,
  getInteligenciaDeIngreso,
} from "@/modules/financial-base/services/ingresos-inteligencia-service";

const linea = (id: string, mes: string, over: Record<string, unknown> = {}) => ({
  id,
  type: "income",
  name: "Salario",
  amount: 1_000_000,
  currency: "CRC",
  frequency: "mensual",
  periodYear: Number(mes.slice(0, 4)),
  periodMonth: Number(mes.slice(5, 7)),
  incomeType: "activo",
  recurringItemId: "pl-salario",
  sourceKind: "manual",
  ...over,
});
let n = 0;
const ingreso = (fecha: string, amount: number, incomeSourceId: string | null, over = {}) => ({
  id: `t${++n}`,
  kind: "ingreso",
  amount,
  currency: "CRC",
  occurredOn: fecha,
  incomeSourceId,
  linkedKind: "none",
  ...over,
});

beforeEach(() => {
  h.txns = [];
  h.lineas = [];
  h.pedidoTxns = null;
  h.pedidoLineas = null;
});

describe("la identidad de una fuente", () => {
  it("la plantilla recurrente manda; sin ella, el nombre sin tildes ni mayúsculas", () => {
    expect(claveDeFuente({ recurringItemId: "abc", name: "Salario" })).toBe("plantilla:abc");
    expect(claveDeFuente({ recurringItemId: null, name: "  Comisión  Extra " })).toBe(
      "nombre:comision extra",
    );
  });
});

describe("getInteligenciaDeIngreso", () => {
  it("pide trece meses, solo ingresos y sin capar", async () => {
    await getInteligenciaDeIngreso();
    expect(h.pedidoTxns).toEqual({
      from: "2025-12-01",
      to: "2026-12-31",
      filtro: { kind: "ingreso" },
      limite: undefined,
    });
    expect(h.pedidoLineas).toEqual({ desde: "2025-12", hasta: "2026-12" });
  });

  it("esperado y recibido de este mes, por fuente", async () => {
    h.lineas = [linea("l-dic", "2026-12")];
    h.txns = [ingreso("2026-12-15", 1_000_000, "l-dic")];
    const r = await getInteligenciaDeIngreso();
    expect(r.mes).toBe("2026-12");
    expect(r.moneda).toBe("CRC");
    expect(r.fuentes).toHaveLength(1);
    expect(r.fuentes[0]).toMatchObject({
      nombre: "Salario",
      esperado: 1_000_000,
      real: 1_000_000,
      estado: "recibido",
      recurrente: true,
    });
  });

  it("lo esperado se mensualiza: una quincena son dos pagos en el mes", async () => {
    h.lineas = [linea("l-dic", "2026-12", { amount: 800_000, frequency: "quincenal" })];
    const r = await getInteligenciaDeIngreso();
    expect(r.esperado).toBe(1_600_000);
  });

  it("reconoce a la fuente de un mes al otro aunque la línea cambie de id", async () => {
    h.lineas = [linea("l-oct", "2026-10"), linea("l-nov", "2026-11"), linea("l-dic", "2026-12")];
    h.txns = [
      ingreso("2026-10-15", 1_000_000, "l-oct"),
      ingreso("2026-11-15", 1_000_000, "l-nov"),
      ingreso("2026-12-15", 2_100_000, "l-dic"),
    ];
    const r = await getInteligenciaDeIngreso();
    // Con dos meses de historia a 1.000.000, 2.100.000 es más del doble: extraordinario.
    expect(r.fuentes[0]).toMatchObject({
      promedio: 1_000_000,
      extraordinario: true,
      estado: "de_mas",
    });
  });

  it("el capital que vuelve no es ingreso: ni en el mes ni en la historia", async () => {
    h.lineas = [linea("l-dic", "2026-12")];
    h.txns = [
      ingreso("2026-12-10", 1_000_000, "l-dic"),
      ingreso("2026-12-12", 5_000_000, null, { linkedKind: "holding" }),
      ingreso("2026-12-13", 300_000, null, { linkedKind: "goal" }),
      ingreso("2026-11-12", 9_000_000, null, { linkedKind: "holding" }),
    ];
    const r = await getInteligenciaDeIngreso();
    expect(r.real).toBe(1_000_000);
    expect(r.sinFuente).toBe(0);
    expect(r.estabilidad.meses).toBe(0);
  });

  it("lo que entra sin fuente, o apuntando a una línea de otro mes, va a «sin fuente»", async () => {
    h.lineas = [linea("l-nov", "2026-11"), linea("l-dic", "2026-12")];
    h.txns = [
      ingreso("2026-12-05", 40_000, null),
      // Apunta a la línea de noviembre de OTRA fuente que este mes no existe.
      ingreso("2026-12-06", 60_000, "l-vieja"),
    ];
    const r = await getInteligenciaDeIngreso();
    expect(r.sinFuente).toBe(100_000);
    expect(r.fuentes[0]!.real).toBe(0);
  });

  it("un ingreso de este mes apuntando a la línea del mes pasado de la MISMA fuente cuenta en la fuente", async () => {
    h.lineas = [linea("l-nov", "2026-11"), linea("l-dic", "2026-12")];
    h.txns = [ingreso("2026-12-02", 1_000_000, "l-nov")];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]!.real).toBe(1_000_000);
    expect(r.sinFuente).toBe(0);
  });

  it("todo llega en la moneda de visualización", async () => {
    h.lineas = [linea("l-dic", "2026-12", { amount: 2_000, currency: "USD" })];
    h.txns = [ingreso("2026-12-15", 2_000, "l-dic", { currency: "USD" })];
    const r = await getInteligenciaDeIngreso();
    expect(r.esperado).toBe(1_000_000);
    expect(r.real).toBe(1_000_000);
  });

  it("una línea declarada extraordinaria, o manual sin plantilla, no es recurrente", async () => {
    h.lineas = [
      linea("l-agui", "2026-12", {
        name: "Aguinaldo",
        incomeType: "extraordinario",
        recurringItemId: "pl-agui",
      }),
      linea("l-venta", "2026-12", { name: "Venta del sillón", recurringItemId: null }),
      linea("l-div", "2026-12", {
        name: "Dividendos",
        recurringItemId: null,
        sourceKind: "dividend",
      }),
    ];
    const r = await getInteligenciaDeIngreso();
    const rec = Object.fromEntries(r.fuentes.map((f) => [f.nombre, f.recurrente]));
    expect(rec).toEqual({ Aguinaldo: false, "Venta del sillón": false, Dividendos: true });
  });

  it("una fuente manual sin plantilla que ya estaba agendada antes SÍ es recurrente", async () => {
    // Así está escrito el salario en las cuentas anteriores a las plantillas y en la cuenta
    // demo: una línea manual por mes, con el mismo nombre. Contra datos de verdad, sin esta regla,
    // los dos salarios salían «Sin recurrencia · extraordinario».
    h.lineas = [
      linea("l-nov", "2026-11", { name: "Salario José — Grupo Q", recurringItemId: null }),
      linea("l-dic", "2026-12", { name: "salario josé — grupo q", recurringItemId: null }),
      linea("l-nuevo", "2026-12", { name: "Clases particulares", recurringItemId: null }),
      // Declarado extraordinario: no es recurrente aunque se repita todos los diciembres.
      linea("l-agui-25", "2025-12", {
        name: "Aguinaldo",
        incomeType: "extraordinario",
        recurringItemId: null,
      }),
      linea("l-agui-26", "2026-12", {
        name: "Aguinaldo",
        incomeType: "extraordinario",
        recurringItemId: null,
      }),
    ];
    const r = await getInteligenciaDeIngreso();
    const rec = Object.fromEntries(r.fuentes.map((f) => [f.nombre, f.recurrente]));
    expect(rec).toEqual({
      "salario josé — grupo q": true,
      "Clases particulares": false,
      Aguinaldo: false,
    });
  });

  it("que esté agendada en un mes POSTERIOR no la hace recurrente", async () => {
    h.lineas = [
      linea("l-dic", "2026-12", { name: "Bono", recurringItemId: null }),
      linea("l-ene", "2027-01", { name: "Bono", recurringItemId: null }),
    ];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes.find((f) => f.nombre === "Bono")?.recurrente).toBe(false);
  });

  it("la historia va desde el primer mes con ingreso: un mes vacío en el medio cuenta como cero", async () => {
    h.lineas = [linea("l-ago", "2026-08"), linea("l-oct", "2026-10"), linea("l-nov", "2026-11")];
    h.txns = [
      ingreso("2026-08-15", 1_000_000, "l-ago"),
      // septiembre: nada
      ingreso("2026-10-15", 1_000_000, "l-oct"),
      ingreso("2026-11-15", 1_000_000, "l-nov"),
    ];
    const r = await getInteligenciaDeIngreso();
    // ago, sep (0), oct, nov → cuatro meses, y el hueco vuelve irregular el ingreso.
    expect(r.estabilidad.meses).toBe(4);
    expect(r.estabilidad.nivel).toBe("irregular");
    expect(r.promedio6).toBe(750_000);
  });

  it("cuenta nueva: sin historia no inventa meses en cero", async () => {
    h.lineas = [linea("l-dic", "2026-12")];
    h.txns = [ingreso("2026-12-15", 1_000_000, "l-dic")];
    const r = await getInteligenciaDeIngreso();
    expect(r.estabilidad).toEqual({ nivel: "sin_historia", cv: null, meses: 0 });
    expect(r.promedio6).toBeNull();
  });

  it("sin datos devuelve ceros, no un error", async () => {
    const r = await getInteligenciaDeIngreso();
    expect(r).toMatchObject({ real: 0, esperado: 0, fuentes: [], sinFuente: 0 });
  });
});

describe("cuándo entró y cuándo se espera cada fuente", () => {
  it("lo recibido lleva la fecha de su último cobro del mes", async () => {
    h.lineas = [linea("l-dic", "2026-12")];
    h.txns = [ingreso("2026-12-01", 500_000, "l-dic"), ingreso("2026-12-15", 500_000, "l-dic")];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]).toMatchObject({ real: 1_000_000, recibidoEl: "2026-12-15" });
  });

  it("lo pendiente con día agendado: ese día", async () => {
    h.lineas = [linea("l-dic", "2026-12", { nextDate: "2026-12-30" })];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]).toMatchObject({ estado: "pendiente", seEsperaEl: "2026-12-30" });
    expect(r.fuentes[0]!.recibidoEl ?? null).toBeNull();
  });

  it("un día agendado de OTRO mes no es el de este", async () => {
    h.lineas = [linea("l-dic", "2026-12", { nextDate: "2027-01-15" })];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]!.seEsperaEl).toBeNull();
  });

  it("sin día agendado, el día en que suele entrar (dos meses o más)", async () => {
    h.lineas = [linea("l-dic", "2026-12"), linea("l-nov", "2026-11"), linea("l-oct", "2026-10")];
    h.txns = [ingreso("2026-11-28", 1_000_000, "l-nov"), ingreso("2026-10-28", 1_000_000, "l-oct")];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]!.seEsperaEl).toBe("2026-12-28");
  });

  it("con un solo mes de historia no se afirma un día", async () => {
    h.lineas = [linea("l-dic", "2026-12"), linea("l-nov", "2026-11")];
    h.txns = [ingreso("2026-11-28", 1_000_000, "l-nov")];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]!.seEsperaEl).toBeNull();
  });

  it("el día agendado manda sobre la costumbre", async () => {
    h.lineas = [
      linea("l-dic", "2026-12", { nextDate: "2026-12-05" }),
      linea("l-nov", "2026-11"),
      linea("l-oct", "2026-10"),
    ];
    h.txns = [ingreso("2026-11-28", 1_000_000, "l-nov"), ingreso("2026-10-28", 1_000_000, "l-oct")];
    const r = await getInteligenciaDeIngreso();
    expect(r.fuentes[0]!.seEsperaEl).toBe("2026-12-05");
  });
});

describe("los totales por mes y el mes pedido", () => {
  it("entrega el ingreso de cada mes cerrado, del más viejo al más nuevo", async () => {
    h.lineas = [linea("l-dic", "2026-12"), linea("l-nov", "2026-11"), linea("l-oct", "2026-10")];
    h.txns = [
      ingreso("2026-12-01", 1_000_000, "l-dic"),
      ingreso("2026-11-01", 900_000, "l-nov"),
      ingreso("2026-10-01", 800_000, "l-oct"),
    ];
    const r = await getInteligenciaDeIngreso();
    expect(r.meses).toEqual([
      { mes: "2026-10", total: 800_000 },
      { mes: "2026-11", total: 900_000 },
    ]);
  });

  it("con un mes pedido lee ESE mes, y su historia termina en el anterior", async () => {
    h.lineas = [linea("l-dic", "2026-12"), linea("l-nov", "2026-11"), linea("l-oct", "2026-10")];
    h.txns = [
      ingreso("2026-12-01", 1_000_000, "l-dic"),
      ingreso("2026-11-01", 900_000, "l-nov"),
      ingreso("2026-10-01", 800_000, "l-oct"),
    ];
    const noviembre = {
      month: 11,
      year: 2026,
      from: "2026-11-01",
      to: "2026-11-30",
      label: "nov 2026",
    };
    const r = await getInteligenciaDeIngreso(undefined, noviembre);
    expect(r.mes).toBe("2026-11");
    expect(r.real).toBe(900_000);
    expect(r.meses).toEqual([{ mes: "2026-10", total: 800_000 }]);
    expect(h.pedidoLineas).toMatchObject({ hasta: "2026-11" });
  });
});
