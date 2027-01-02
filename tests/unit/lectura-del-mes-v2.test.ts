/**
 * La lectura del mes en Flujo · Resumen v2 (ola 1 del doc 24): las mismas cuentas que la pantalla
 * de siempre, y el servicio que la arma solo lee.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { lecturaDelMesDe } from "@/app/(mobile)/m/lib/lectura-del-mes-v2";
import type { LecturaDelMesEntrada } from "@/modules/financial-base/services/lectura-del-mes";

const entrada = (e: Record<string, unknown> = {}) =>
  ({
    currency: "CRC",
    financialPressure: "media",
    budget: { budgetIncome: 1_000_000, budgetExpense: 600_000 },
    real: { count: 47, avgDaily: 51_000 },
    monthFlow: {
      real: { operatingIncome: 900_000, operatingExpense: 540_000, operatingFlow: 360_000 },
      capital: { out: 150_000, in: 0 },
      pending: { count: 1 },
    },
    baseReading: {
      title: "Tu base está sana",
      diagnosis: "Gastás menos de lo que entra.",
      insights: ["Vivienda es tu mayor gasto."],
      actions: ["Mové el sobrante a tu fondo."],
      nextStep: "Definí un fondo de emergencia.",
    },
    ...e,
  }) as unknown as LecturaDelMesEntrada;

describe("lecturaDelMesDe", () => {
  it("el mes en números: flujo operativo, gasto sobre ingreso y movimientos", () => {
    const l = lecturaDelMesDe(entrada());
    expect(l.fichas.map((f) => f.etiqueta)).toEqual([
      "Flujo del mes",
      "Gasto / ingreso",
      "Movimientos",
    ]);
    expect(l.fichas[0]!.tono).toBe("mk-tp");
    expect(l.fichas[2]!.valor).toBe("47");
  });

  it("la presión con su tono, y el capital del mes en una línea", () => {
    const l = lecturaDelMesDe(entrada());
    expect(l.presion).toEqual({ rotulo: "Media", tono: "mk-chip mk-warn" });
    expect(l.capital).toMatch(/^Moviste .+ a inversiones y metas\. Sin confirmar: 1 movimiento\.$/);
  });

  it("la lectura de la base, con sus puntos y el próximo paso", () => {
    const l = lecturaDelMesDe(entrada());
    expect(l.lectura?.titulo).toBe("Tu base está sana");
    expect(l.lectura?.puntos).toHaveLength(2);
    expect(l.lectura?.proximo).toBe("Definí un fondo de emergencia.");
  });

  it("un flujo negativo va en rojo y sin capital no hay línea", () => {
    const l = lecturaDelMesDe(
      entrada({
        monthFlow: {
          real: { operatingIncome: 100, operatingExpense: 200, operatingFlow: -100 },
          capital: { out: 0, in: 0 },
          pending: { count: 0 },
        },
      }),
    );
    expect(l.fichas[0]!.tono).toBe("mk-tn");
    expect(l.capital).toBeNull();
  });
});

describe("el servicio solo lee", () => {
  const src = readFileSync("src/modules/financial-base/services/lectura-del-mes.ts", "utf8");
  it("no materializa ni guarda la foto, y arma la lectura como loadBaseView", () => {
    expect(src).not.toMatch(
      /materializar\w*\(|tryGenerateMonthlySnapshot|\.insert\(|\.upsert\(|\.update\(/,
    );
    for (const p of [
      "getBudgetTotals(period)",
      "getRealTotals(period)",
      "getBaseSummary()",
      "getMonthFlow(period)",
      "buildBaseReading(",
    ])
      expect(src).toContain(p);
  });
});
