/**
 * Ingresos, leídos (F4 · Ingresos, la mitad sin pantalla): las reglas de `engine/ingresos-
 * inteligencia.ts`. Cada umbral termina en una palabra que la persona lee —«recibido»,
 * «irregular», «extraordinario»—, así que cada uno tiene su caso en el borde.
 */
import { describe, it, expect } from "vitest";

import {
  estabilidadDe,
  estadoDeFuente,
  INGRESO,
  leerIngresos,
  type FuenteDeIngreso,
  type MesDeIngreso,
} from "@/modules/financial-base/engine/ingresos-inteligencia";

const MES = "2026-12";
const f = (clave: string, esperado: number, real: number, recurrente = true): FuenteDeIngreso => ({
  clave,
  nombre: clave[0]!.toUpperCase() + clave.slice(1),
  esperado,
  real,
  recurrente,
});
/** Seis meses cerrados: salario fijo de 1.000.000 y freelance variable. */
const HISTORIA: MesDeIngreso[] = [
  ["2026-06", 150_000],
  ["2026-07", 100_000],
  ["2026-08", 200_000],
  ["2026-09", 90_000],
  ["2026-10", 120_000],
  ["2026-11", 150_000],
].map(([mes, free]) => ({
  mes: mes as string,
  total: 1_000_000 + (free as number),
  porFuente: { salario: 1_000_000, freelance: free as number },
}));

describe("el estado de una fuente", () => {
  it("recibido desde el 99,5 %: un redondeo del banco no es «parcial»", () => {
    expect(estadoDeFuente(1_000_000, 1_000_000)).toBe("recibido");
    expect(estadoDeFuente(1_000_000, 995_000)).toBe("recibido");
    expect(estadoDeFuente(1_000_000, 994_999)).toBe("parcial");
  });
  it("de más desde el 105 %", () => {
    expect(estadoDeFuente(1_000_000, 1_049_999)).toBe("recibido");
    expect(estadoDeFuente(1_000_000, 1_050_000)).toBe("de_mas");
  });
  it("pendiente si no entró nada, y no esperado si entró sin estar agendado", () => {
    expect(estadoDeFuente(1_000_000, 0)).toBe("pendiente");
    expect(estadoDeFuente(0, 50_000)).toBe("no_esperado");
    expect(estadoDeFuente(0, 0)).toBe("pendiente");
  });
});

describe("la estabilidad", () => {
  it("con menos de tres meses cerrados no opina", () => {
    expect(estabilidadDe([1_000_000, 1_000_000])).toEqual({
      nivel: "sin_historia",
      cv: null,
      meses: 2,
    });
    expect(estabilidadDe([])).toMatchObject({ nivel: "sin_historia" });
  });
  it("estable por debajo de 0,10; variable por debajo de 0,25; irregular de ahí en más", () => {
    expect(estabilidadDe([100, 100, 100, 100]).nivel).toBe("estable");
    // media 100, σ ≈ 8,2 → 0,082
    expect(estabilidadDe([90, 100, 110])).toMatchObject({ nivel: "estable", cv: 0.082 });
    // media 100, σ ≈ 16,3 → 0,163
    expect(estabilidadDe([80, 100, 120])).toMatchObject({ nivel: "variable", cv: 0.163 });
    // media 100, σ ≈ 40,8 → 0,408
    expect(estabilidadDe([50, 100, 150])).toMatchObject({ nivel: "irregular", cv: 0.408 });
  });
  it(`mira como mucho los últimos ${INGRESO.maxMesesEstabilidad} meses`, () => {
    const viejoRuido = [1, 900, 5, 700];
    const doceIguales = Array.from({ length: 12 }, () => 100);
    expect(estabilidadDe([...viejoRuido, ...doceIguales])).toMatchObject({
      nivel: "estable",
      meses: 12,
    });
  });
  it("sin ingreso en la historia no divide por cero", () => {
    expect(estabilidadDe([0, 0, 0])).toMatchObject({ nivel: "sin_historia", cv: null });
  });
});

describe("la lectura del mes", () => {
  const base = () =>
    leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000), f("freelance", 0, 130_000, false)],
      historia: HISTORIA,
    });

  it("real contra esperado, y la diferencia con su signo", () => {
    const r = base();
    expect(r.real).toBe(1_130_000);
    expect(r.esperado).toBe(1_000_000);
    expect(r.diferencia).toBe(130_000);
    const falta = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 400_000)],
      historia: [],
    });
    expect(falta.diferencia).toBe(-600_000);
  });

  it("recurrente contra variable", () => {
    const r = base();
    expect(r.recurrente).toEqual({ esperado: 1_000_000, real: 1_000_000 });
    expect(r.variable).toBe(130_000);
  });

  it("las fuentes salen de mayor a menor, con su parte del ingreso REAL", () => {
    const r = base();
    expect(r.fuentes.map((x) => x.clave)).toEqual(["salario", "freelance"]);
    expect(r.fuentes[0]!.parte).toBeCloseTo(1_000_000 / 1_130_000, 10);
    expect(r.fuentes.reduce((s, x) => s + x.parte, 0)).toBeCloseTo(1, 10);
  });

  it("concentración: cuántas fuentes trajeron algo y cuánto pesa la principal", () => {
    const r = base();
    expect(r.concentracion.fuentes).toBe(2);
    expect(r.concentracion.principal).toEqual({ nombre: "Salario", parte: 1_000_000 / 1_130_000 });
    // Una fuente agendada que todavía no pagó no cuenta como fuente del mes.
    const una = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000), f("alquiler", 300_000, 0)],
      historia: [],
    });
    expect(una.concentracion).toEqual({ fuentes: 1, principal: { nombre: "Salario", parte: 1 } });
  });

  it("sin ingreso todavía: nada que concentrar y ninguna división por cero", () => {
    const r = leerIngresos({ mes: MES, fuentes: [f("salario", 1_000_000, 0)], historia: [] });
    expect(r.real).toBe(0);
    expect(r.concentracion).toEqual({ fuentes: 0, principal: null });
    expect(r.fuentes[0]).toMatchObject({ estado: "pendiente", parte: 0 });
  });

  it("el promedio de 6 meses y la estabilidad salen de los meses CERRADOS", () => {
    const r = base();
    // (1.150 + 1.100 + 1.200 + 1.090 + 1.120 + 1.150) mil / 6
    expect(r.promedio6).toBe(1_135_000);
    expect(r.estabilidad).toMatchObject({ nivel: "estable", meses: 6 });
  });

  it("el mes en curso y los posteriores no entran en la historia", () => {
    const conRuido = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000)],
      historia: [
        ...HISTORIA,
        { mes: "2026-12", total: 5, porFuente: { salario: 5 } },
        { mes: "2027-01", total: 9_000_000, porFuente: { salario: 9_000_000 } },
      ],
    });
    expect(conRuido.promedio6).toBe(1_135_000);
    expect(conRuido.estabilidad.meses).toBe(6);
  });

  it("con menos de tres meses cerrados no hay promedio", () => {
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1, 1)],
      historia: HISTORIA.slice(0, 2),
    });
    expect(r.promedio6).toBeNull();
    expect(r.estabilidad.nivel).toBe("sin_historia");
  });

  it("lo que entró sin fuente cuenta en el real, como variable y como extraordinario", () => {
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000)],
      sinFuente: 50_000,
      historia: HISTORIA,
    });
    expect(r.real).toBe(1_050_000);
    expect(r.sinFuente).toBe(50_000);
    expect(r.variable).toBe(50_000);
    expect(r.extraordinario).toBe(50_000);
    expect(r.fuentes[0]!.parte).toBeCloseTo(1_000_000 / 1_050_000, 10);
  });
});

describe("qué es extraordinario", () => {
  it("una fuente sin recurrencia que trajo algo", () => {
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000), f("aguinaldo", 0, 1_000_000, false)],
      historia: HISTORIA,
    });
    expect(r.fuentes.find((x) => x.clave === "aguinaldo")!.extraordinario).toBe(true);
    expect(r.fuentes.find((x) => x.clave === "salario")!.extraordinario).toBe(false);
    expect(r.extraordinario).toBe(1_000_000);
  });

  it("una fuente recurrente que trajo más del DOBLE de su propio promedio", () => {
    const hist: MesDeIngreso[] = HISTORIA.map((h) => ({
      ...h,
      porFuente: { ...h.porFuente, comisiones: 100_000 },
    }));
    const con = (real: number) =>
      leerIngresos({ mes: MES, fuentes: [f("comisiones", 100_000, real)], historia: hist })
        .fuentes[0]!;
    expect(con(200_000).extraordinario).toBe(false); // justo el doble: no lo supera
    expect(con(200_001).extraordinario).toBe(true);
    expect(con(200_001).promedio).toBe(100_000);
  });

  it("sin dos meses de historia de esa fuente no se compara", () => {
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("nueva", 100_000, 900_000)],
      historia: [{ mes: "2026-11", total: 100_000, porFuente: { nueva: 100_000 } }],
    });
    expect(r.fuentes[0]).toMatchObject({ extraordinario: false, promedio: 100_000 });
  });

  it("el promedio de la fuente es de los meses en que trajo algo", () => {
    const hist: MesDeIngreso[] = [
      { mes: "2026-09", total: 0, porFuente: {} },
      { mes: "2026-10", total: 300_000, porFuente: { renta: 300_000 } },
      { mes: "2026-11", total: 100_000, porFuente: { renta: 100_000 } },
    ];
    const r = leerIngresos({ mes: MES, fuentes: [f("renta", 200_000, 200_000)], historia: hist });
    expect(r.fuentes[0]!.promedio).toBe(200_000);
  });

  it("una fuente que no trajo nada no es extraordinaria por no ser recurrente", () => {
    const r = leerIngresos({ mes: MES, fuentes: [f("bono", 0, 0, false)], historia: [] });
    expect(r.fuentes[0]!.extraordinario).toBe(false);
  });
});

describe("el próximo mes (estimación)", () => {
  it("lo recurrente agendado más la media móvil de tres meses de lo variable", () => {
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000), f("freelance", 0, 130_000, false)],
      historia: HISTORIA,
    });
    // Variable de sep, oct y nov: 90 + 120 + 150 mil → 120.000.
    expect(r.proximoMes).toEqual({
      estimado: 1_120_000,
      recurrente: 1_000_000,
      variable: 120_000,
      mesesDeVariable: 3,
    });
  });

  it("lo variable de un mes es lo que NO vino de una fuente hoy recurrente", () => {
    const hist: MesDeIngreso[] = [
      {
        mes: "2026-11",
        total: 1_300_000,
        porFuente: { salario: 1_000_000, renta: 200_000, venta: 100_000 },
      },
    ];
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 0), f("renta", 200_000, 0)],
      historia: hist,
    });
    expect(r.proximoMes).toMatchObject({
      recurrente: 1_200_000,
      variable: 100_000,
      mesesDeVariable: 1,
    });
  });

  it("sin historia, la estimación es solo lo agendado, y dice que no tuvo con qué promediar", () => {
    const r = leerIngresos({ mes: MES, fuentes: [f("salario", 1_000_000, 0)], historia: [] });
    expect(r.proximoMes).toEqual({
      estimado: 1_000_000,
      recurrente: 1_000_000,
      variable: 0,
      mesesDeVariable: 0,
    });
  });

  it("lo extraordinario declarado no se promete para el mes que viene", () => {
    const r = leerIngresos({
      mes: MES,
      fuentes: [f("salario", 1_000_000, 1_000_000), f("aguinaldo", 1_000_000, 1_000_000, false)],
      historia: [],
    });
    expect(r.proximoMes.recurrente).toBe(1_000_000);
  });
});
