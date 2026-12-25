/**
 * Casos dorados de cálculo financiero (Experience 2.0, control de calidad · doc 16).
 *
 * Cada valor esperado se fijó el 25-dic-2026 a partir del comportamiento de `main` y se
 * verificó a mano donde hay fórmula conocida (cuota francesa, Libre para gastar). Si un
 * cambio mueve uno de estos números, la prueba falla: o el cambio está mal, o el número
 * cambió a propósito y eso se decide y se anota (no se «actualiza» para que pase).
 *
 * Este archivo está protegido: el hook de Claude Code pide confirmación antes de editarlo.
 * No usa snapshots, para que ningún `-u` lo pueda reescribir solo.
 *
 * Todos los datos son sintéticos.
 */
import { describe, expect, it } from "vitest";

import { convertCurrency, crearConversor, FX_PER_USD, sumarEnMoneda } from "@/lib/fx";
import { formatDecimal, formatMoney, formatPercent } from "@/lib/format";
import { calcularRendimiento, type ConfigRendimiento } from "@/lib/finance/rendimiento-periodico";
import { parseMonto } from "@/lib/parse-monto";
import { gastoDeReferencia, mesesDeColchon } from "@/lib/wealth-math";
import {
  buildSchedule,
  compareExtra,
  paysOff,
  pmt,
  solveExtraForTarget,
} from "@/modules/control/engine/amortization";
import { calcularLibreParaGastar } from "@/modules/financial-base/engine/free-to-spend";

const MENOS = "\u2212";

describe("formato de montos (formatMoney)", () => {
  it.each([
    [505000, "CRC", undefined, "₡505.000"],
    [-642430, "CRC", undefined, `${MENOS}₡642.430`],
    [1887.654, "USD", undefined, "$1.888"],
    [1234.5, "USD", 0, "$1.235"],
    [0, "CRC", undefined, "₡0"],
    [123456789, "CRC", undefined, "₡123.456.789"],
    [0.5, "BTC", undefined, "₿0,50000000"],
  ])("%s %s (%s decimales) → %s", (monto, moneda, dec, esperado) => {
    expect(formatMoney(monto as number, moneda as string, dec as number | undefined)).toBe(esperado);
  });
});

describe("decimales y porcentajes", () => {
  it("formatDecimal usa coma decimal y punto de miles", () => {
    expect(formatDecimal(5.25)).toBe("5,3");
    expect(formatDecimal(1234.56, 2)).toBe("1.234,56");
  });
  it("formatPercent (comportamiento actual, con punto: hallazgo F-1 del doc 16)", () => {
    expect(formatPercent(0.052, 1)).toBe("5.2%");
    expect(formatPercent(0.5)).toBe("50%");
    expect(formatPercent(-0.125, 1)).toBe("-12.5%");
  });
});

describe("lectura de montos escritos (parseMonto)", () => {
  it.each([
    ["₡1.250,50", 1250.5],
    ["1,250.50", 1250.5],
    ["₡ 505.000", 505000],
    ["-3.500", -3500],
    ["1.5", 1.5],
    ["12,5", 12.5],
    ["1.234.567", 1234567],
  ])("«%s» → %s", (texto, esperado) => {
    expect(parseMonto(texto)).toBe(esperado);
  });
  it("lo que no es un monto no se inventa", () => {
    expect(parseMonto("abc")).toBeUndefined();
  });
});

describe("tipo de cambio de respaldo y conversión", () => {
  it("la tabla de respaldo no cambia sin decisión", () => {
    expect(FX_PER_USD.CRC).toBe(510);
    expect(FX_PER_USD.EUR).toBe(0.92);
  });
  it("convierte por USD", () => {
    expect(convertCurrency(100, "USD", "CRC")).toBe(51000);
    expect(convertCurrency(505000, "CRC", "USD")).toBeCloseTo(990.1960784, 6);
    expect(convertCurrency(100, "EUR", "CRC")).toBeCloseTo(55434.7826087, 6);
  });
  it("una moneda sin tasa no se convierte (devuelve el monto)", () => {
    expect(convertCurrency(10, "USD", "XXX")).toBe(10);
  });
  it("suma en la moneda de destino", () => {
    const items = [
      { amount: 100, currency: "USD" },
      { amount: 50000, currency: "CRC" },
    ];
    expect(sumarEnMoneda(items, crearConversor("CRC"))).toBe(101000);
  });
});

describe("indicadores de patrimonio", () => {
  it("meses de colchón con un decimal", () => {
    expect(mesesDeColchon(1_500_000, 500_000)).toBe(3);
    expect(mesesDeColchon(1_000_000, 300_000)).toBe(3.3);
    expect(mesesDeColchon(10, 0)).toBe(0);
  });
  it("el gasto de referencia prefiere el compromiso mensual", () => {
    expect(gastoDeReferencia(400000, 450000)).toBe(450000);
    expect(gastoDeReferencia(400000, null)).toBe(400000);
  });
});

describe("rendimiento periódico", () => {
  it("por tasa, mensual, con retención del 15 %", () => {
    const cfg = { modo: "yield", yieldPct: 6, frecuencia: "mensual", retencionPct: 15 } as ConfigRendimiento;
    expect(calcularRendimiento(cfg, 10_000_000)).toEqual({
      brutoPorPago: 50000,
      retenidoPorPago: 7500,
      netoPorPago: 42500,
      netoMensual: 42500,
      netoAnual: 510000,
      yieldNetoPct: 5.1,
    });
  });
  it("manual, trimestral", () => {
    const cfg = { modo: "manual", montoPorPago: 150000, frecuencia: "trimestral" } as ConfigRendimiento;
    expect(calcularRendimiento(cfg, 0)).toEqual({
      brutoPorPago: 150000,
      retenidoPorPago: 0,
      netoPorPago: 150000,
      netoMensual: 50000,
      netoAnual: 600000,
      yieldNetoPct: 0,
    });
  });
});

describe("amortización de deudas", () => {
  const deuda = { balance: 5_000_000, apr: 18, termMonths: 36 };

  it("cuota francesa (fórmula conocida)", () => {
    expect(pmt(1_000_000, 0.01, 12)).toBeCloseTo(88848.79, 2);
    expect(pmt(1_000_000, 0, 10)).toBe(100000);
  });
  it("calendario de 36 meses al 18 %", () => {
    const filas = buildSchedule(deuda);
    expect(filas).toHaveLength(36);
    expect(filas[0]?.payment).toBe(180761.98);
    expect(Math.round(filas.reduce((s, f) => s + f.interest, 0) * 100) / 100).toBe(1507431.18);
    expect(filas.at(-1)?.balance).toBe(0);
    expect(paysOff(filas)).toBe(true);
  });
  it("aporte extra de ₡50.000 por 3 años", () => {
    expect(compareExtra(deuda, 50_000, 3)).toEqual({
      monthsSaved: 9,
      interestSaved: 414928.07,
      newPayoffMonths: 27,
      newPayoffDate: null,
    });
  });
  it("extra necesario para terminar en 24 meses", () => {
    expect(solveExtraForTarget(deuda, 24)).toBe(68858.53);
  });
});

describe("Libre para gastar", () => {
  it("ingreso − gasto a hoy − compromisos pendientes, con ritmo y monto por día", () => {
    const r = calcularLibreParaGastar({
      moneda: "CRC",
      diasDelMes: 30,
      hoy: 15,
      ingresoEsperado: 1_000_000,
      presupuestoGasto: 600_000,
      compromisos: [{ id: "a", nombre: "Alquiler", monto: 300_000 }],
      gastos: [
        { dia: 1, valor: 300_000, compromisoId: "a" },
        { dia: 5, valor: 80_000 },
        { dia: 12, valor: 60_000 },
      ],
    });
    expect(r.monto).toBe(560000);
    expect(r.gastoAHoy).toBe(440000);
    expect(r.compromisosPendientes).toBe(0);
    expect(r.veredicto).toBe("al_ritmo");
    expect(r.desvio).toBe(-10000);
    expect(r.porDia).toBe(35000);
    expect(r.diasRestantes).toBe(16);
    expect(r.ritmo).toHaveLength(30);
  });
});
