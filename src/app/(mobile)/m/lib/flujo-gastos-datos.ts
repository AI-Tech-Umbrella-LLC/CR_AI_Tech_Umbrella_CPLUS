/**
 * Flujo · Gastos de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - lo gastado por sobre: el árbol de gasto de la web (`arbolDeGasto`), sobre los mismos totales
 *    por categoría de la vista de siempre;
 *  - el presupuesto y lo gastado de cada sobre: los frascos (`getExpenseJarsAsOf`);
 *  - el titular del mes en curso: «libre para gastar», con el veredicto del ritmo que ya dice Hoy;
 *  - un mes cerrado: los totales de la vista de ese mes.
 */
import "server-only";

import { formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
import { arbolDeGasto } from "@/modules/financial-base/engine/arbol-gasto";
import { lecturaDelRitmo } from "@/modules/financial-base/engine/ritmo-lectura";
import { loadBaseView } from "@/modules/financial-base/services/base-view";
import { getExpenseJarsAsOf } from "@/modules/financial-base/services/expense-jars-service";
import { getLibreParaGastar } from "@/modules/financial-base/services/free-to-spend-service";

import { flujoGastosV2, type FlujoGastosV2 } from "./flujo-gastos-v2";
import { mesPedido, selectorDeMes, type SelectorDeMes } from "./flujo-resumen-v2";
import { veredictoEnPildora } from "./hoy-panel-v2";

type Vista = NonNullable<Awaited<ReturnType<typeof loadBaseView>>>;

export type FlujoGastosDatos = {
  vm: FlujoGastosV2;
  selector: SelectorDeMes;
  moneda: string;
};

export async function getFlujoGastosV2(
  pedido: string | undefined,
  ruta: string,
  /** La vista del mes en curso, que la página ya cargó (es la que materializa el mes). */
  vistaActual: Vista,
): Promise<FlujoGastosDatos> {
  const hoyISO = await userToday();
  const enCurso = hoyISO.slice(0, 7);
  const mes = mesPedido(pedido, enCurso);
  const esEnCurso = mes === enCurso;

  const vista = esEnCurso ? vistaActual : ((await loadBaseView(mes)) ?? vistaActual);
  const moneda = vista.currency;
  const fmt = (n: number) => formatMoney(n, moneda, 0);
  const periodo = vista.period;

  const [frascos, libre] = await Promise.all([
    getExpenseJarsAsOf({
      tree: vista.tree,
      period: periodo,
      asOf: esEnCurso ? hoyISO : periodo.to,
      currency: moneda,
    }),
    esEnCurso ? getLibreParaGastar() : Promise.resolve(null),
  ]);

  const arbol = arbolDeGasto(vista.real.expenseByKey, vista.tree);
  const lectura = libre ? lecturaDelRitmo(libre, fmt) : null;

  return {
    moneda,
    selector: selectorDeMes(mes, enCurso, ruta),
    vm: flujoGastosV2(
      {
        enCurso: esEnCurso,
        hoy: Number(hoyISO.slice(8, 10)),
        diasDelMes: Number(periodo.to.slice(8, 10)),
        gastado: libre ? libre.gastoAHoy : vista.real.realExpense,
        presupuesto: libre
          ? (libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0)
          : vista.budget.budgetExpense,
        ritmo: lectura ? { texto: veredictoEnPildora(lectura.frase), tono: lectura.tono } : null,
        gastoPorSobre: arbol.grupos.flatMap((g) => g.hojas),
        sobres: frascos.flatMap((f) =>
          f.kind === "normal"
            ? f.envelopes.map((s) => ({
                id: s.id,
                nombre: s.name,
                presupuesto: s.budget,
                gastado: s.spent,
              }))
            : [],
        ),
        moneda,
      },
      fmt,
    ),
  };
}
