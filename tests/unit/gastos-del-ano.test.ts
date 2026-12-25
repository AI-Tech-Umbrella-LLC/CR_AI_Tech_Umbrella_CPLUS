/**
 * «Mis gastos del año» de Planes · Fondos (`lib/gastos-del-ano`): la fecha, el aporte mensual,
 * la validación y la carga que recibe `addGoalAction`.
 */
import { describe, expect, it } from "vitest";

import { goalInputSchema } from "@/modules/control/schemas";

import {
  PLANTILLAS,
  aporteMensual,
  fechaDelGasto,
  mesesQueFaltan,
  totalPorMes,
  validarFila,
  yaLoTenes,
  type FilaDeGasto,
} from "../../src/app/(mobile)/m/lib/gastos-del-ano";

const fila = (f: Partial<FilaDeGasto> = {}): FilaDeGasto => ({
  nombre: "Marchamo",
  libre: false,
  monto: "240000",
  mes: 12,
  ...f,
});

describe("las plantillas", () => {
  it("van en su orden, con su mes propuesto y sin montos", () => {
    expect(PLANTILLAS.map((p) => [p.nombre, p.mes])).toEqual([
      ["Marchamo", 12],
      ["Entrada a clases", 2],
      ["Navidad", 12],
      ["Seguros", null],
      ["Mantenimiento del carro", null],
      ["Otro", null],
    ]);
    expect(PLANTILLAS.filter((p) => p.libre).map((p) => p.id)).toEqual(["otro"]);
    for (const p of PLANTILLAS) expect(Object.keys(p)).not.toContain("monto");
  });
});

describe("la fecha: el último día del mes, en su próxima ocurrencia", () => {
  it("diciembre visto desde diciembre es el del año que viene", () => {
    expect(fechaDelGasto(12, "2026-12-25")).toBe("2027-12-31");
    expect(mesesQueFaltan("2026-12-25", "2027-12-31")).toBe(12);
  });
  it("diciembre visto desde enero es el de este año", () => {
    expect(fechaDelGasto(12, "2027-01-03")).toBe("2027-12-31");
    expect(mesesQueFaltan("2027-01-03", "2027-12-31")).toBe(11);
  });
  it("diciembre visto desde noviembre falta un mes", () => {
    expect(fechaDelGasto(12, "2026-11-30")).toBe("2026-12-31");
    expect(mesesQueFaltan("2026-11-30", "2026-12-31")).toBe(1);
  });
  it("febrero termina el 29 en año bisiesto y el 28 si no", () => {
    expect(fechaDelGasto(2, "2027-12-25")).toBe("2028-02-29");
    expect(fechaDelGasto(2, "2026-12-25")).toBe("2027-02-28");
  });
  it("un mes que ya pasó este año es el del año que viene", () => {
    expect(fechaDelGasto(3, "2026-12-25")).toBe("2027-03-31");
  });
  it("los meses que faltan son como mínimo uno", () => {
    expect(mesesQueFaltan("2026-12-25", "2026-12-31")).toBe(1);
  });
});

describe("el aporte mensual, redondeado hacia arriba", () => {
  it("a la unidad en CRC y COP", () => {
    expect(aporteMensual(100000, 3, "CRC")).toBe(33334);
    expect(aporteMensual(120000, 12, "CRC")).toBe(10000);
    expect(aporteMensual(1000001, 2, "COP")).toBe(500001);
  });
  it("a dos decimales en las demás monedas", () => {
    expect(aporteMensual(100, 3, "USD")).toBe(33.34);
    expect(aporteMensual(120, 12, "USD")).toBe(10);
    expect(aporteMensual(1000, 7, "EUR")).toBe(142.86);
  });
});

describe("la validación, en voseo", () => {
  it("falta el monto", () => {
    expect(validarFila(fila({ monto: "" }), "2026-12-25", "CRC")).toEqual({
      ok: false,
      error: "Escribí el monto de Marchamo.",
    });
  });
  it("monto cero o negativo", () => {
    const error = "El monto de Marchamo tiene que ser mayor que cero.";
    expect(validarFila(fila({ monto: "0" }), "2026-12-25", "CRC")).toEqual({ ok: false, error });
    expect(validarFila(fila({ monto: "-5" }), "2026-12-25", "CRC")).toEqual({ ok: false, error });
  });
  it("falta el mes", () => {
    expect(validarFila(fila({ nombre: "Seguros", mes: null }), "2026-12-25", "CRC")).toEqual({
      ok: false,
      error: "Elegí el mes de Seguros.",
    });
  });
  it("falta el nombre en «Otro»", () => {
    expect(validarFila(fila({ nombre: "  ", libre: true }), "2026-12-25", "CRC")).toEqual({
      ok: false,
      error: "Escribí el nombre del gasto.",
    });
  });
});

describe("la carga para addGoalAction", () => {
  it("es un fondo anual que arranca en cero, con su aporte y su fecha", () => {
    const v = validarFila(fila({ monto: "240.000" }), "2026-12-25", "CRC");
    expect(v).toEqual({
      ok: true,
      aporte: 20000,
      carga: {
        name: "Marchamo",
        kind: "meta",
        recurrence: "anual",
        targetAmount: 240000,
        periodAmount: 240000,
        currentAmount: 0,
        monthlyContribution: 20000,
        currency: "CRC",
        targetDate: "2027-12-31",
      },
    });
  });
  it("pasa goalInputSchema tal cual", () => {
    const v = validarFila(
      fila({ nombre: "Matrícula", libre: true, monto: "1500,50", mes: 2 }),
      "2026-12-25",
      "USD",
    );
    if (!v.ok) throw new Error(v.error);
    const parsed = goalInputSchema.safeParse(v.carga);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({
      name: "Matrícula",
      kind: "meta",
      recurrence: "anual",
      targetAmount: 1500.5,
      periodAmount: 1500.5,
      currentAmount: 0,
      monthlyContribution: 750.25,
      targetDate: "2027-02-28",
    });
  });
});

describe("el total y los que ya están", () => {
  it("suma los aportes de las filas completas, aunque sean de meses distintos", () => {
    const filas = [
      fila({ monto: "120000", mes: 12 }), // 12 meses → 10 000
      fila({ nombre: "Entrada a clases", monto: "60000", mes: 2 }), // 2 meses → 30 000
      fila({ nombre: "Seguros", monto: "50000", mes: null }), // incompleta: no suma
    ];
    expect(totalPorMes(filas, "2026-12-25", "CRC")).toBe(40000);
  });
  it("«Ya lo tenés» compara sin mayúsculas ni tildes", () => {
    expect(yaLoTenes("Navidad", ["navidád "])).toBe(true);
    expect(yaLoTenes("Mantenimiento del carro", ["MANTENIMIENTO  DEL CARRO"])).toBe(true);
    expect(yaLoTenes("Marchamo", ["Marchamo 2027"])).toBe(false);
    expect(yaLoTenes("", [""])).toBe(false);
  });
});
