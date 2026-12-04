/**
 * ¿Qué día se paga cada compromiso? (`engine/fechas-de-compromisos`). Lo que hay que demostrar:
 * que el día guardado manda, que la costumbre necesita repetirse, y que sin de dónde sacarla no
 * se inventa una fecha.
 */
import { describe, it, expect } from "vitest";

import {
  FECHA_DE_COMPROMISO,
  fechasDeCompromisos,
  type PagoPasado,
} from "@/modules/financial-base/engine/fechas-de-compromisos";

const MES = "2026-12";
const pago = (fecha: string, o: Partial<PagoPasado> = {}): PagoPasado => ({
  fecha,
  categoriaId: null,
  vinculo: null,
  vinculoId: null,
  ...o,
});
const deMeta = (fecha: string, id = "g1") => pago(fecha, { vinculo: "goal", vinculoId: id });

const fechas = (o: Partial<Parameters<typeof fechasDeCompromisos>[0]>) =>
  fechasDeCompromisos({ mes: MES, diasDelMes: 31, compromisos: [], pagos: [], ...o });

describe("el día que la app tiene guardado manda", () => {
  it("una deuda con día de pago: ese día, este mes", () => {
    const r = fechas({
      compromisos: [{ id: "debt:d1" }],
      diasFijados: new Map([["debt:d1", 22]]),
    });
    expect(r.get("debt:d1")).toEqual({ dia: 22, fecha: "2026-12-22", fuente: "fijado" });
  });

  it("manda sobre la costumbre, aunque los pagos digan otra cosa", () => {
    const r = fechas({
      compromisos: [{ id: "debt:d1" }],
      diasFijados: new Map([["debt:d1", 22]]),
      pagos: ["2026-11-05", "2026-10-05", "2026-09-05"].map((f) =>
        pago(f, { vinculo: "debt", vinculoId: "d1" }),
      ),
    });
    expect(r.get("debt:d1")).toMatchObject({ dia: 22, fuente: "fijado" });
  });

  it("un día 31 en un mes de 30 (o de 28) es el último día del mes", () => {
    const r = fechasDeCompromisos({
      mes: "2027-02",
      diasDelMes: 28,
      compromisos: [{ id: "debt:d1" }],
      diasFijados: new Map([["debt:d1", 31]]),
      pagos: [],
    });
    expect(r.get("debt:d1")).toMatchObject({ dia: 28, fecha: "2027-02-28" });
  });

  it("un día guardado imposible no cuenta como dato", () => {
    const r = fechas({
      compromisos: [{ id: "debt:d1" }, { id: "debt:d2" }],
      diasFijados: new Map([
        ["debt:d1", 0],
        ["debt:d2", 40],
      ]),
    });
    expect(r.size).toBe(0);
  });
});

describe("la costumbre", () => {
  it("el aporte a una meta que se hizo el mismo día dos meses: ese día", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      pagos: [deMeta("2026-11-20"), deMeta("2026-10-20")],
    });
    expect(r.get("goal:g1")).toEqual({ dia: 20, fecha: "2026-12-20", fuente: "costumbre" });
    expect(FECHA_DE_COMPROMISO.mesesMinimos).toBe(2);
  });

  it("con un solo mes pagado no hay costumbre: no se afirma una fecha", () => {
    const r = fechas({ compromisos: [{ id: "goal:g1" }], pagos: [deMeta("2026-11-20")] });
    expect(r.has("goal:g1")).toBe(false);
  });

  it("es la mediana: un pago corrido por un feriado no la mueve", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      pagos: ["2026-11-20", "2026-10-23", "2026-09-20", "2026-08-19", "2026-07-20"].map((f) =>
        deMeta(f),
      ),
    });
    expect(r.get("goal:g1")!.dia).toBe(20);
  });

  it("si un mes se pagó en dos partes, cuenta la primera", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      pagos: [deMeta("2026-11-05"), deMeta("2026-11-25"), deMeta("2026-10-05")],
    });
    expect(r.get("goal:g1")!.dia).toBe(5);
  });

  it("dos pagos en el MISMO mes no son dos meses de costumbre", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      pagos: [deMeta("2026-11-05"), deMeta("2026-11-25")],
    });
    expect(r.has("goal:g1")).toBe(false);
  });

  it("los pagos de otra meta no cuentan para esta", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      pagos: [deMeta("2026-11-20", "g2"), deMeta("2026-10-20", "g2")],
    });
    expect(r.has("goal:g1")).toBe(false);
  });

  it("una póliza se reconoce por su vínculo; un sobre recurrente, por su categoría", () => {
    const r = fechas({
      compromisos: [{ id: "policy:p1" }, { id: "sobre:c-internet" }],
      pagos: [
        pago("2026-11-01", { vinculo: "policy", vinculoId: "p1" }),
        pago("2026-10-01", { vinculo: "policy", vinculoId: "p1" }),
        pago("2026-11-12", { categoriaId: "c-internet" }),
        pago("2026-10-14", { categoriaId: "c-internet" }),
      ],
    });
    expect(r.get("policy:p1")).toMatchObject({ dia: 1, fuente: "costumbre" });
    expect(r.get("sobre:c-internet")).toMatchObject({ dia: 13, fuente: "costumbre" });
  });

  it("los pagos del mes en curso (o fechados a futuro) no son historia", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      pagos: [deMeta("2026-12-03"), deMeta("2027-01-03"), deMeta("2026-11-20")],
    });
    expect(r.has("goal:g1")).toBe(false);
  });

  it("una línea suelta cambia de id cada mes: no se le puede seguir el rastro", () => {
    const r = fechas({
      compromisos: [{ id: "linea:abc" }],
      pagos: [
        pago("2026-11-20", { categoriaId: "abc" }),
        pago("2026-10-20", { categoriaId: "abc" }),
      ],
    });
    expect(r.size).toBe(0);
  });

  it("la costumbre también se recorta al largo del mes", () => {
    const r = fechasDeCompromisos({
      mes: "2027-02",
      diasDelMes: 28,
      compromisos: [{ id: "goal:g1" }],
      pagos: [deMeta("2027-01-30"), deMeta("2026-12-30")],
    });
    expect(r.get("goal:g1")).toMatchObject({ dia: 28, fecha: "2027-02-28" });
  });
});

describe("sin de dónde sacarla, no hay fecha", () => {
  it("sin día guardado ni pagos anteriores, el compromiso queda sin fecha", () => {
    expect(fechas({ compromisos: [{ id: "goal:g1" }, { id: "debt:d1" }] }).size).toBe(0);
  });

  it("solo se devuelven fechas de los compromisos que se pidieron", () => {
    const r = fechas({
      compromisos: [{ id: "goal:g1" }],
      diasFijados: new Map([["debt:otra", 10]]),
      pagos: [deMeta("2026-11-20"), deMeta("2026-10-20")],
    });
    expect([...r.keys()]).toEqual(["goal:g1"]);
  });
});
