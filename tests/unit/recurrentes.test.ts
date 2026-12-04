/**
 * Flujo · Recurrentes — el motor (`engine/recurrentes`) y su servicio. El servicio se prueba con
 * «libre para gastar» DE VERDAD debajo (solo se simulan el presupuesto y los movimientos): lo que
 * hay que demostrar es que Recurrentes y el titular de Hoy dicen el mismo «falta pagar».
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  hoy: "2026-12-18",
  /** Líneas de presupuesto por mes (`2026-12`, `2026-11`). */
  items: {} as Record<string, Record<string, unknown>[]>,
  txns: [] as Record<string, unknown>[],
  pedidos: [] as string[],
}));

vi.mock("@/lib/time/user-time", () => ({
  userCurrentPeriod: async () => ({
    month: 1,
    year: 2027,
    from: "2027-01-01",
    to: "2027-01-31",
    label: "Enero 2027",
  }),
  userToday: async () => h.hoy,
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({}) }));
vi.mock("@/lib/fx", () => ({
  convertCurrency: (n: number, de: string, a: string) =>
    de === a ? n : de === "USD" ? n * 500 : n,
}));
vi.mock("@/modules/financial-base/services/budget-service", () => ({
  getBudgetTotals: async (p: { year: number; month: number }) => {
    const mes = `${p.year}-${String(p.month).padStart(2, "0")}`;
    h.pedidos.push(mes);
    const items = h.items[mes] ?? [];
    return {
      budgetIncome: 2_000_000,
      budgetExpense: items.reduce((s, it) => s + Number(it.amount), 0),
      items,
      currency: "CRC",
    };
  },
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  listTransactions: async () => h.txns,
}));

import {
  RECURRENTE,
  estadoDeCompromiso,
  leerRecurrentes,
  tipoDeCompromiso,
  type CompromisoAnterior,
  type CompromisoDelMesEnCurso,
} from "@/modules/financial-base/engine/recurrentes";
import { getLibreParaGastar } from "@/modules/financial-base/services/free-to-spend-service";
import { getRecurrentesDelMes } from "@/modules/financial-base/services/recurrentes-service";

const MES = "2027-01";
const c = (id: string, monto: number, pagado = 0, nombre = id): CompromisoDelMesEnCurso => ({
  id,
  nombre,
  monto,
  pagado,
  pendiente: Math.max(0, monto - pagado),
});
const a = (id: string, monto: number, nombre = id): CompromisoAnterior => ({ id, nombre, monto });
const leer = (compromisos: CompromisoDelMesEnCurso[], anteriores: CompromisoAnterior[] = []) =>
  leerRecurrentes({ mes: MES, compromisos, anteriores });

describe("qué es cada compromiso", () => {
  it("el tipo sale del id que arma `imputarCompromisos`", () => {
    expect(tipoDeCompromiso("debt:1")).toBe("deuda");
    expect(tipoDeCompromiso("goal:1")).toBe("meta");
    expect(tipoDeCompromiso("policy:1")).toBe("poliza");
    expect(tipoDeCompromiso("sobre:abc")).toBe("recurrente");
    expect(tipoDeCompromiso("linea:abc")).toBe("recurrente");
    expect(tipoDeCompromiso("raro")).toBe("recurrente");
  });

  it("pagado desde el 99,5 %: el redondeo de una conversión no deja deuda", () => {
    expect(estadoDeCompromiso({ monto: 100_000, pagado: 99_500 })).toBe("pagado");
    expect(estadoDeCompromiso({ monto: 100_000, pagado: 99_499 })).toBe("parcial");
    expect(estadoDeCompromiso({ monto: 100_000, pagado: 1 })).toBe("parcial");
    expect(estadoDeCompromiso({ monto: 100_000, pagado: 0 })).toBe("pendiente");
    expect(RECURRENTE.pagadoDesde).toBe(0.995);
  });
});

describe("qué ya se pagó y qué falta", () => {
  it("suma, cuenta y ordena: primero lo que falta, de mayor a menor; al final lo pagado", () => {
    const r = leer([
      c("policy:seg", 45_000, 45_000),
      c("debt:carro", 185_000),
      c("sobre:subs", 30_000, 12_000),
      c("debt:casa", 420_000),
    ]);
    expect(r.compromisos.map((x) => [x.id, x.estado])).toEqual([
      ["debt:casa", "pendiente"],
      ["debt:carro", "pendiente"],
      ["sobre:subs", "parcial"],
      ["policy:seg", "pagado"],
    ]);
    expect(r.total).toBe(680_000);
    expect(r.falta).toBe(623_000);
    expect(r.pagado).toBe(57_000);
    expect(r.cuantos).toEqual({ pagados: 1, parciales: 1, pendientes: 2 });
  });

  it("entre lo que falta manda cuánto falta, no si ya se abonó algo", () => {
    const r = leer([c("sobre:subs", 9_000), c("debt:carro", 200_000, 50_000)]);
    expect(r.compromisos.map((x) => [x.id, x.estado, x.pendiente])).toEqual([
      ["debt:carro", "parcial", 150_000],
      ["sobre:subs", "pendiente", 9_000],
    ]);
  });

  it("lo pagado va al final aunque le queden unos colones de redondeo", () => {
    // 99.600 de 100.000 es «pagado» (≥ 99,5 %) y le «faltan» 400: más que los 100 del otro.
    const r = leer([c("debt:a", 100_000, 99_600), c("sobre:b", 100)]);
    expect(r.compromisos.map((x) => [x.id, x.estado])).toEqual([
      ["sobre:b", "pendiente"],
      ["debt:a", "pagado"],
    ]);
  });

  it("un abono de más no «paga» otro compromiso: pagado + falta = total", () => {
    const r = leer([c("debt:carro", 185_000, 300_000), c("policy:seg", 45_000)]);
    expect(r.total).toBe(230_000);
    expect(r.falta).toBe(45_000);
    expect(r.pagado).toBe(185_000);
    // La fila sí cuenta el hecho: se pagaron 300.000.
    expect(r.compromisos.find((x) => x.id === "debt:carro")).toMatchObject({
      pagado: 300_000,
      pendiente: 0,
      estado: "pagado",
    });
  });

  it("un compromiso de monto cero no es un compromiso", () => {
    expect(leer([c("debt:x", 0), c("debt:y", 10)]).compromisos.map((x) => x.id)).toEqual([
      "debt:y",
    ]);
  });

  it("sin compromisos: todo en cero y nada que listar", () => {
    const r = leer([]);
    expect(r).toMatchObject({ compromisos: [], total: 0, pagado: 0, falta: 0 });
    expect(r.totalAnterior).toBeNull();
    expect(r.diferenciaTotal).toBeNull();
  });
});

describe("qué cambió contra el mes pasado", () => {
  it("subió, bajó, igual y nuevo", () => {
    const r = leer(
      [c("debt:a", 120_000), c("debt:b", 80_000), c("debt:c", 50_000), c("goal:d", 30_000)],
      [a("debt:a", 100_000), a("debt:b", 100_000), a("debt:c", 50_000)],
    );
    const por = Object.fromEntries(r.compromisos.map((x) => [x.id, x]));
    expect(por["debt:a"]).toMatchObject({ cambio: "subio", anterior: 100_000, diferencia: 20_000 });
    expect(por["debt:b"]).toMatchObject({ cambio: "bajo", anterior: 100_000, diferencia: -20_000 });
    expect(por["debt:c"]).toMatchObject({ cambio: "igual", anterior: 50_000, diferencia: 0 });
    expect(por["goal:d"]).toMatchObject({ cambio: "nuevo", anterior: null, diferencia: 0 });
    expect(r.totalAnterior).toBe(250_000);
    expect(r.diferenciaTotal).toBe(30_000);
  });

  it("menos del 2 % es «igual»: una cuota en dólares no «sube» por el tipo de cambio", () => {
    const con = (monto: number) => leer([c("debt:a", monto)], [a("debt:a", 100_000)]);
    expect(con(101_999).compromisos[0]).toMatchObject({ cambio: "igual", diferencia: 0 });
    expect(con(102_000).compromisos[0]).toMatchObject({ cambio: "subio", diferencia: 2_000 });
    expect(con(98_001).compromisos[0]!.cambio).toBe("igual");
    expect(con(98_000).compromisos[0]!.cambio).toBe("bajo");
  });

  it("cuenta nueva (el mes pasado no hay NADA): no todo es «nuevo», no hay referencia", () => {
    const r = leer([c("debt:a", 100_000), c("goal:b", 50_000)], []);
    expect(r.compromisos.map((x) => x.cambio)).toEqual(["sin_referencia", "sin_referencia"]);
    expect(r.totalAnterior).toBeNull();
    expect(r.diferenciaTotal).toBeNull();
    expect(r.yaNoEstan).toEqual([]);
  });

  it("lo que estaba y ya no está, de mayor a menor", () => {
    const r = leer(
      [c("debt:a", 100_000)],
      [a("debt:a", 100_000), a("debt:vieja", 60_000, "Préstamo viejo"), a("policy:p", 90_000)],
    );
    expect(r.yaNoEstan).toEqual([
      { id: "policy:p", nombre: "policy:p", monto: 90_000 },
      { id: "debt:vieja", nombre: "Préstamo viejo", monto: 60_000 },
    ]);
    expect(r.diferenciaTotal).toBe(-150_000);
  });

  it("una línea suelta cambia de id cada mes: se reconoce por su nombre, sin tildes ni mayúsculas", () => {
    const r = leer(
      [c("linea:ENE", 25_000, 0, "Membresía  Gimnasio")],
      [a("linea:DIC", 20_000, "membresia gimnasio")],
    );
    expect(r.compromisos[0]).toMatchObject({
      cambio: "subio",
      anterior: 20_000,
      diferencia: 5_000,
    });
    expect(r.yaNoEstan).toEqual([]);
  });

  it("dos líneas sueltas con el mismo nombre el mes pasado se comparan como una", () => {
    const r = leer(
      [c("linea:x", 30_000, 0, "Streaming")],
      [a("linea:1", 10_000, "Streaming"), a("linea:2", 20_000, "streaming")],
    );
    expect(r.compromisos[0]).toMatchObject({ cambio: "igual", anterior: 30_000 });
    expect(r.totalAnterior).toBe(30_000);
  });

  it("un sobre y una entidad NO se confunden aunque se llamen igual", () => {
    const r = leer([c("debt:1", 50_000, 0, "Carro")], [a("sobre:carro", 50_000, "Carro")]);
    expect(r.compromisos[0]!.cambio).toBe("nuevo");
    expect(r.yaNoEstan.map((x) => x.id)).toEqual(["sobre:carro"]);
  });
});

describe("getRecurrentesDelMes", () => {
  const linea = (over: Record<string, unknown>) => ({
    id: Math.random().toString(36).slice(2),
    type: "expense",
    name: "x",
    amount: 0,
    currency: "CRC",
    frequency: "mensual",
    categoryId: null,
    sourceKind: "manual",
    sourceId: null,
    ...over,
  });
  const pago = (over: Record<string, unknown>) => ({
    id: Math.random().toString(36).slice(2),
    kind: "gasto",
    amount: 0,
    currency: "CRC",
    occurredOn: "2027-01-05",
    status: "confirmed",
    categoryId: null,
    linkedKind: "none",
    linkedId: null,
    ...over,
  });

  beforeEach(() => {
    h.hoy = "2027-01-18";
    h.pedidos = [];
    h.items = {
      "2027-01": [
        linea({
          name: "Préstamo carro",
          amount: 400,
          currency: "USD",
          sourceKind: "debt",
          sourceId: "d1",
        }),
        linea({ name: "Seguro", amount: 45_000, sourceKind: "policy", sourceId: "p1" }),
        linea({ name: "Netflix", amount: 9_000, categoryId: "subs", sourceKind: "recurring" }),
        linea({ name: "Supermercado", amount: 300_000, categoryId: "sup" }), // sobre variable
      ],
      "2026-12": [
        linea({
          name: "Préstamo carro",
          amount: 350,
          currency: "USD",
          sourceKind: "debt",
          sourceId: "d1",
        }),
        linea({ name: "Seguro", amount: 45_000, sourceKind: "policy", sourceId: "p1" }),
        linea({ name: "Colegio", amount: 160_000, sourceKind: "recurring", categoryId: "edu" }),
        linea({ name: "Supermercado", amount: 280_000, categoryId: "sup" }),
      ],
    };
    h.txns = [
      pago({ amount: 45_000, linkedKind: "policy", linkedId: "p1" }),
      pago({ amount: 100, currency: "USD", linkedKind: "debt", linkedId: "d1" }),
      pago({ amount: 80_000, categoryId: "sup" }),
    ];
  });

  it("lee el mes en curso y el anterior, cruzando el año", async () => {
    const r = await getRecurrentesDelMes();
    expect(r.mes).toBe("2027-01");
    expect(new Set(h.pedidos)).toEqual(new Set(["2027-01", "2026-12"]));
    expect(r).toMatchObject({ moneda: "CRC", hoy: 18, diasDelMes: 31 });
  });

  it("los sobres variables no son compromisos; la deuda en dólares llega convertida", async () => {
    const r = await getRecurrentesDelMes();
    expect(r.compromisos.map((x) => [x.id, x.tipo, x.monto, x.estado, x.cambio])).toEqual([
      ["debt:d1", "deuda", 200_000, "parcial", "subio"],
      ["sobre:subs", "recurrente", 9_000, "pendiente", "nuevo"],
      ["policy:p1", "poliza", 45_000, "pagado", "igual"],
    ]);
    expect(r.compromisos[0]).toMatchObject({
      pagado: 50_000,
      pendiente: 150_000,
      anterior: 175_000,
    });
    expect(r.yaNoEstan).toEqual([{ id: "sobre:edu", nombre: "Colegio", monto: 160_000 }]);
    expect(r.totalAnterior).toBe(380_000);
  });

  it("dice el MISMO «falta pagar» que el titular de Hoy", async () => {
    const [r, libre] = await Promise.all([getRecurrentesDelMes(), getLibreParaGastar()]);
    expect(r.falta).toBe(libre.compromisosPendientes);
    expect(r.falta).toBe(159_000);
    expect(r.total).toBe(254_000);
    expect(r.pagado + r.falta).toBe(r.total);
  });

  it("dice qué día se pagó cada compromiso: el primer pago, y nada de lo que no se pagó", async () => {
    h.txns = [
      pago({ amount: 20_000, linkedKind: "policy", linkedId: "p1", occurredOn: "2027-01-09" }),
      pago({ amount: 25_000, linkedKind: "policy", linkedId: "p1", occurredOn: "2027-01-03" }),
      pago({ amount: 100, currency: "USD", linkedKind: "debt", linkedId: "d1" }),
      // Un gasto de un sobre variable no es el pago de ningún compromiso.
      pago({ amount: 80_000, categoryId: "sup", occurredOn: "2027-01-02" }),
    ];
    const r = await getRecurrentesDelMes();
    expect(r.pagadoEl).toEqual({ "policy:p1": 3, "debt:d1": 5 });
  });

  it("un mes cerrado se lee igual: su presupuesto contra el anterior, y «hoy» es su último día", async () => {
    h.txns = [
      pago({ amount: 160_000, categoryId: "edu", occurredOn: "2026-12-04" }),
      pago({ amount: 45_000, linkedKind: "policy", linkedId: "p1", occurredOn: "2026-12-11" }),
    ];
    const r = await getRecurrentesDelMes(undefined, {
      month: 12,
      year: 2026,
      from: "2026-12-01",
      to: "2026-12-31",
      label: "Diciembre 2026",
    });
    expect(r.mes).toBe("2026-12");
    expect(new Set(h.pedidos)).toEqual(new Set(["2026-12", "2026-11"]));
    expect(r).toMatchObject({ hoy: 31, diasDelMes: 31 });
    expect(r.compromisos.map((x) => [x.id, x.estado])).toEqual([
      ["debt:d1", "pendiente"],
      ["sobre:edu", "pagado"],
      ["policy:p1", "pagado"],
    ]);
    expect(r.pagadoEl).toEqual({ "sobre:edu": 4, "policy:p1": 11 });
  });

  it("sin presupuesto el mes pasado: no hay referencia, y no se inventa un «nuevo»", async () => {
    h.items["2026-12"] = [];
    const r = await getRecurrentesDelMes();
    expect(r.totalAnterior).toBeNull();
    expect(new Set(r.compromisos.map((x) => x.cambio))).toEqual(new Set(["sin_referencia"]));
  });
});
