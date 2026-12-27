/**
 * «Tu semana» (H-06), sus datos (`lib/tu-semana-datos`): qué meses lee, hasta qué día mira lo inusual
 * y qué pasa si una fuente no responde. Todo inventado; nada toca una base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  hoy: "2026-12-23",
  meses: [] as string[],
  gastos: [] as { id: string; categoriaId: string; valor: number; fecha: string }[],
  fallaElRitmo: false,
  fallaElPlan: false,
  sinFoto: false,
  derivado: false,
}));

vi.mock("@/lib/time/user-time", () => ({ userToday: async () => h.hoy }));
vi.mock("@/lib/auth/crecimiento", () => ({ tieneCrecimiento: async () => true }));
vi.mock("@/modules/actions/services/actions-service", () => ({
  getActionPlan: async () => {
    if (h.fallaElPlan) throw new Error("sin plan");
    return { hero: null, now: [] };
  },
}));
vi.mock("@/modules/financial-base/services/categories-service", () => ({
  getCategoryNameMap: async () => ({ comida: "Comida" }),
}));
vi.mock("@/lib/rhythm/rhythm-service", () => ({
  getFotoDelMes: async (p: { from: string }) =>
    h.sinFoto
      ? null
      : {
          dia: 23,
          diasDelMes: 31,
          currency: "CRC",
          period: p,
          sobres: [
            {
              categoryId: "comida",
              path: "Comida",
              budget: 310_000,
              spent: 300_000,
              currency: "CRC",
              pesoBudget: 310_000,
            },
          ],
          historico: [{ categoryId: "comida", derivada: h.derivado }],
        },
}));
vi.mock("@/modules/financial-base/services/free-to-spend-service", async () => {
  const { calcularLibreParaGastar } = await import("@/modules/financial-base/engine/free-to-spend");
  return {
    leerLibreDeUnMes: async (p: { from: string; to: string }) => {
      h.meses.push(p.from.slice(0, 7));
      if (h.fallaElRitmo) throw new Error("sin ritmo");
      return {
        libre: calcularLibreParaGastar({
          moneda: "CRC",
          diasDelMes: Number(p.to.slice(8)),
          hoy: h.hoy > p.to ? Number(p.to.slice(8)) : Number(h.hoy.slice(8)),
          ingresoEsperado: 900_000,
          presupuestoGasto: 620_000,
          compromisos: [],
          gastos: [],
        }),
      };
    },
  };
});
vi.mock("@/modules/financial-base/services/gasto-analitica-service", async (original) => ({
  ...(await original<object>()),
  gastosDeLaVentana: async () => ({ moneda: "CRC", mes: h.hoy.slice(0, 7), gastos: h.gastos }),
}));

import { getTuSemanaV2 } from "../../src/app/(mobile)/m/lib/tu-semana-datos";

const g = (fecha: string, valor: number) => ({ id: fecha, categoriaId: "comida", valor, fecha });
const NORMALES = ["09", "10", "11"].flatMap((m) =>
  ["05", "15", "25"].map((d) => g(`2026-${m}-${d}`, 10_000)),
);

beforeEach(() => {
  Object.assign(h, {
    hoy: "2026-12-23",
    meses: [],
    fallaElRitmo: false,
    fallaElPlan: false,
    sinFoto: false,
    derivado: false,
  });
  h.gastos = [...NORMALES, g("2026-12-16", 10_000), g("2026-12-22", 90_000)];
});

describe("getTuSemanaV2", () => {
  it("lee un solo mes si las dos semanas caen en él, y dos si el mes cambió", async () => {
    await getTuSemanaV2();
    expect(h.meses).toEqual(["2026-12"]);
    h.meses = [];
    h.hoy = "2027-01-05";
    await getTuSemanaV2();
    expect(h.meses).toEqual(["2026-12", "2027-01"]);
  });

  it("lo inusual de la semana pasada no cuenta lo que vino después del domingo", async () => {
    const { pasada, enCurso } = (await getTuSemanaV2()).semanas;
    expect(pasada.inusual?.titulo).toBe("Nada fuera de lo normal");
    expect(pasada.gastado).toBe("₡10.000");
    expect(enCurso.inusual?.texto).toContain("₡90.000 el mar 22 dic: 9 veces");
  });

  it("un sobre que nace de una cuota no se señala como el que va más rápido", async () => {
    expect((await getTuSemanaV2()).semanas.enCurso.ritmo.detalle).toContain("Comida");
    h.derivado = true;
    expect((await getTuSemanaV2()).semanas.enCurso.ritmo.detalle).toBeNull();
  });

  it("si los sobres no responden, lo dice en vez de decir que no hay", async () => {
    h.sinFoto = true;
    expect((await getTuSemanaV2()).semanas.pasada.sobre?.titulo).toBe("No pudimos leer tus sobres");
  });

  it("si el ritmo o el plan no responden, lo demás llega igual", async () => {
    h.fallaElRitmo = true;
    h.fallaElPlan = true;
    const vm = await getTuSemanaV2();
    expect(vm.semanas.pasada.ritmo.veredicto).toContain("No pudimos calcular tu ritmo");
    expect(vm.accion.titulo).toBe("No pudimos traer tu acción");
    expect(vm.semanas.pasada.sobre?.titulo).toBe("Comida");
  });
});
