/**
 * Ola 1 del doc 24 (aprobada por Memo el 31-dic): lo que la pantalla de siempre mostraba y la v2
 * no — la escalera de Libertad y todos los indicadores con su historia — sale de los mismos datos.
 */
import { describe, expect, it } from "vitest";

import { escaleraDe } from "@/app/(mobile)/m/lib/escalera-v2";
import { todosLosIndicadoresDe, trazo } from "@/app/(mobile)/m/lib/todos-los-indicadores-v2";
import type { PatrimonioServiceResult } from "@/modules/wealth/services/patrimonio-service";
import type { IndicatorsViewModel } from "@/modules/wealth/services/indicators-service";

const reporte = (r: Record<string, unknown>, esencial: unknown = null) =>
  ({
    currency: "CRC",
    essentialBreakdown: esencial,
    report: {
      numeroDeSeguridad: 9_600_000,
      numeroDeIndependencia: 171_000_000,
      numeroDeLibertad: 285_000_000,
      progresoSeguridad: 1.4,
      progresoIndependencia: 0.087,
      progresoLibertad: 0.05,
      hitoAlcanzado: "seguridad",
      siguienteHito: "independencia",
      sensibilidadTasa: { "0.04": 342e6, "0.06": 228e6, "0.08": 171e6, "0.10": 137e6 },
      ...r,
    },
  }) as unknown as PatrimonioServiceResult;

describe("la escalera de Libertad", () => {
  it("los tres hitos con su estado y su avance", () => {
    const e = escaleraDe(reporte({}));
    expect(e.hitos.map((h) => [h.clave, h.estado, h.avance])).toEqual([
      ["seguridad", "alcanzado", 100],
      ["independencia", "en_curso", 9],
      ["libertad", "pendiente", 5],
    ]);
    expect(e.hitos.every((h) => h.monto && !h.falta)).toBe(true);
  });

  it("sin esenciales ni estilo de vida no inventa un número: dice qué falta", () => {
    const e = escaleraDe(
      reporte({ numeroDeSeguridad: 0, numeroDeLibertad: null, hitoAlcanzado: "ninguno" }),
    );
    expect(e.hitos[0]).toMatchObject({ falta: "esenciales", monto: null });
    expect(e.hitos[2]).toMatchObject({ falta: "estilo", monto: null });
    expect(e.seguridad).toBeNull();
  });

  it("el retorno: 4, 6, 8 y 10 %, con el 8 % como el del cálculo", () => {
    const e = escaleraDe(reporte({}));
    expect(e.tasas.map((t) => t.etiqueta)).toEqual(["4 %", "6 %", "8 %", "10 %"]);
    expect(e.tasas.filter((t) => t.actual).map((t) => t.etiqueta)).toEqual(["8 %"]);
  });

  it("de dónde sale el número de seguridad: solo las partes con monto", () => {
    const e = escaleraDe(
      reporte(
        {},
        {
          total: 640_000,
          budgetPeriod: null,
          byOrigin: { sobres: 530_000, debts: 110_000, goals: 0, policies: 0 },
          excludedPolicies: [],
        },
      ),
    );
    expect(e.seguridad?.partes.map((p) => p.etiqueta)).toEqual(["Sobres", "Deudas"]);
  });
});

describe("todos los indicadores", () => {
  const vm = {
    groups: [
      {
        group: "Costa Rica",
        cards: [
          {
            code: "TBP",
            label: "Tasa Básica Pasiva",
            description: "",
            unit: "percent",
            source: "BCCR",
            value: 4.1,
            observedDate: "2026-12-30",
            change6mAbs: 0.25,
            change6mPct: null,
            history: [
              { date: "2026-07-01", value: 3.85 },
              { date: "2026-12-30", value: 4.1 },
            ],
          },
          {
            code: "USDCRC_VENTA",
            label: "Dólar — venta",
            description: "",
            unit: "currency",
            source: "BCCR",
            value: null,
            observedDate: null,
            change6mAbs: null,
            change6mPct: null,
            history: [],
          },
        ],
      },
      { group: "Estados Unidos", cards: [] },
    ],
  } as unknown as IndicatorsViewModel;

  it("cada grupo con sus filas; un grupo vacío no se dibuja", () => {
    const g = todosLosIndicadoresDe(vm);
    expect(g.map((x) => x.grupo)).toEqual(["Costa Rica"]);
    expect(g[0]!.indicadores.map((i) => i.codigo)).toEqual(["TBP", "USDCRC_VENTA"]);
  });

  it("subir una tasa es malo para la persona; sin dato, una raya y sin trazo", () => {
    const [tbp, dolar] = todosLosIndicadoresDe(vm)[0]!.indicadores;
    expect(tbp!.cambio?.tono).toBe("mk-tn");
    expect(tbp!.cambio?.texto).toMatch(/^\+0,25 pp en 6 meses$/);
    expect(dolar).toMatchObject({ valor: "—", cambio: null, mini: "", grande: "" });
  });

  it("el trazo ocupa la caja y necesita dos puntos", () => {
    expect(trazo([1], 64, 24)).toBe("");
    expect(trazo([1, 2], 64, 24)).toBe("M2.0 21.0L62.0 3.0");
  });
});
