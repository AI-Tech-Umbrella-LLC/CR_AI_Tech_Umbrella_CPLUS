/**
 * La lectura del mes en Flujo · Resumen v2 (ola 1 del doc 24, aprobada por Memo el 31-dic,
 * artboard `C-Base-Lectura`): el mes en números —con la presión financiera— y la lectura de la
 * base. Antes solo se veía en la pantalla de siempre de Mi base financiera.
 *
 * Pura: recibe las piezas de la base (`leerLecturaDelMes`) y devuelve lo que se dibuja. Las
 * cuentas son las de la pantalla de siempre: flujo operativo, gasto sobre ingreso y movimientos.
 */
import { formatPercent } from "@/lib/format";
import { computeV2Totals } from "@/modules/financial-base/engine/base-v2";
import type { LecturaDelMesEntrada } from "@/modules/financial-base/services/lectura-del-mes";
import type { FinancialPressure } from "@/modules/financial-base/types";

import { mAmount } from "../components/content-kit/tone";

export type FichaDelMes = { etiqueta: string; valor: string; nota: string; tono: string };

export type LecturaDelMesV2 = {
  fichas: FichaDelMes[];
  presion: { rotulo: string; tono: string };
  /** «Moviste ₡150.000 a inversiones y metas. Sin confirmar: 2 movimientos.», o null. */
  capital: string | null;
  lectura: {
    titulo: string;
    diagnostico: string;
    proximo: string | null;
    puntos: string[];
  } | null;
};

const PRESION: Record<FinancialPressure, { rotulo: string; tono: string }> = {
  baja: { rotulo: "Baja", tono: "mk-chip mk-pos" },
  media: { rotulo: "Media", tono: "mk-chip mk-warn" },
  alta: { rotulo: "Alta", tono: "mk-chip mk-warn" },
  critica: { rotulo: "Crítica", tono: "mk-chip mk-neg" },
};

export function lecturaDelMesDe(e: LecturaDelMesEntrada): LecturaDelMesV2 {
  const { currency: moneda, budget, real, monthFlow, baseReading } = e;
  const t = computeV2Totals({
    budgetIncome: budget.budgetIncome,
    realIncome: monthFlow.real.operatingIncome,
    budgetExpense: budget.budgetExpense,
    realExpense: monthFlow.real.operatingExpense,
  });
  const flujo = monthFlow.real.operatingFlow;
  const fichas: FichaDelMes[] = [
    {
      etiqueta: "Flujo del mes",
      valor: mAmount(flujo, moneda, 9),
      nota: "Operativo, real",
      tono: flujo >= 0 ? "mk-tp" : "mk-tn",
    },
    {
      etiqueta: "Gasto / ingreso",
      valor: formatPercent(t.expenseRatio),
      nota: "Del mes",
      tono: "",
    },
    {
      etiqueta: "Movimientos",
      valor: String(real.count),
      nota: `${mAmount(real.avgDaily, moneda, 9)} por día`,
      tono: "",
    },
  ];

  const partes: string[] = [];
  const { out: salio, in: volvio } = monthFlow.capital;
  if (salio > 0 || volvio > 0) {
    partes.push(
      `Moviste ${mAmount(salio, moneda, 9)} a inversiones y metas${volvio > 0 ? `; recuperaste ${mAmount(volvio, moneda, 9)}` : ""}.`,
    );
  }
  if (monthFlow.pending.count > 0) {
    partes.push(
      `Sin confirmar: ${monthFlow.pending.count} ${monthFlow.pending.count === 1 ? "movimiento" : "movimientos"}.`,
    );
  }

  return {
    fichas,
    presion: PRESION[e.financialPressure],
    capital: partes.length > 0 ? partes.join(" ") : null,
    lectura: baseReading
      ? {
          titulo: baseReading.title,
          diagnostico: baseReading.diagnosis,
          proximo: baseReading.nextStep ?? null,
          puntos: [...baseReading.insights, ...baseReading.actions],
        }
      : null,
  };
}
