/**
 * El ritual de cierre de mes — de dónde sale cada dato. Solo lectura, con la sesión de la persona
 * (RLS) y solo composición: cada número viene del servicio que ya lo calcula para otra pantalla.
 *
 *  - el veredicto: el de Hoy (`lecturaDelRitmo`) con el mes en curso, y el de Flujo · Gastos con el
 *    mes ya cerrado, porque el del ritmo habla en presente («Vas…»);
 *  - los sobres: la foto del mes, la misma del aviso de ritmo, en la moneda de cada sobre;
 *  - los pendientes: el texto del aviso de cierre, contados sobre el presupuesto de ese mes.
 *
 * Se lee al ABRIR la hoja, no al cargar Hoy · Progreso.
 */
import "server-only";

import {
  mesDelRitual,
  MINIMO_DE_GASTOS,
  ritualDeCierre,
  type GastoPorCategoria,
  type RitualDeCierre,
} from "@/lib/cierre-ritual/engine";
import { formatMoney } from "@/lib/format";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { getFotoDelMes } from "@/lib/rhythm/rhythm-service";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO los barrels: reexportan componentes con gráficos y le suman peso a la ruta.
import { monthPeriod, previousMonthPeriod } from "@/modules/financial-base/engine/period";
import { lecturaDelRitmo, sinIngresos } from "@/modules/financial-base/engine/ritmo-lectura";
import { getBudgetTotals } from "@/modules/financial-base/services/budget-service";
import { getLibreParaGastar } from "@/modules/financial-base/services/free-to-spend-service";
import {
  getRealTotals,
  listTransactions,
  type RealTotals,
} from "@/modules/financial-base/services/transaction-service";

import { flujoGastosV2 } from "./flujo-gastos-v2";
import { aRutaMobile } from "./rutas-web-a-mobile";

/**
 * Lo que la persona anotó con sus manos: a mano, con una foto o con el Asesor. Fuera, lo que entró
 * solo (gastos fijos, Apple Wallet, avisos del banco) y el aporte mensual de una inversión, que la
 * app registra por su cuenta con origen «manual».
 */
const ANOTADO_POR_LA_PERSONA: ReadonlySet<string> = new Set(["manual", "scanned", "ai_assisted"]);

/** El ritual de hoy, o `null` fuera de sus días. Lanza si no se pudo leer la foto del mes. */
export async function getRitualDeCierre(): Promise<RitualDeCierre | null> {
  const mes = mesDelRitual(await userToday());
  if (!mes) return null;
  const periodo = monthPeriod(mes.year, mes.month);

  const [foto, movimientos, presupuesto, real, realAnterior, tasas, libre] = await Promise.all([
    getFotoDelMes(periodo),
    listTransactions(periodo),
    getBudgetTotals(periodo),
    getRealTotals(periodo),
    getRealTotals(previousMonthPeriod(periodo)),
    getFxRates(),
    mes.enCurso ? getLibreParaGastar() : Promise.resolve(null),
  ]);
  if (!foto) throw new Error("sin foto del mes");

  const moneda = real.currency;
  const fmt = (n: number) => formatMoney(n, moneda);
  const derivados = new Set(presupuesto.derivedKeys);
  // Los mismos dos números que muestra Flujo · Gastos, en curso y cerrado.
  const gastado = libre ? libre.gastoAHoy : real.realExpense;
  const presupuestado = libre
    ? (libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0)
    : presupuesto.budgetExpense;

  /** Lo gastado por categoría, sin los pagos vinculados: aportar o pagar más no es un exceso. */
  const porCategoria = (t: RealTotals): GastoPorCategoria[] => {
    const suma = new Map<string, number>();
    const convertidas = new Set<string>();
    for (const g of t.expenseTxns) {
      if (!g.categoryId || (g.linkedKind && g.linkedKind !== "none")) continue;
      if (g.currency !== moneda) convertidas.add(g.categoryId);
      const valor = convertCurrency(g.amount, g.currency, moneda, tasas);
      suma.set(g.categoryId, (suma.get(g.categoryId) ?? 0) + valor);
    }
    return [...suma].map(([id, valor]) => ({
      id,
      nombre: t.expenseByKey[id]?.label ?? "Sin categoría",
      valor,
      convertido: convertidas.has(id),
    }));
  };

  return ritualDeCierre({
    mes,
    moneda,
    // Sin presupuesto o sin ingresos, la frase de Hoy pide una tarea («…y acá vas a ver»): no es un
    // veredicto, y en la hoja ese «acá» sería falso.
    veredicto: libre
      ? libre.veredicto === "sin_presupuesto" || sinIngresos(libre)
        ? null
        : lecturaDelRitmo(libre, fmt).frase
      : flujoGastosV2(
          {
            enCurso: false,
            hoy: foto.diasDelMes,
            diasDelMes: foto.diasDelMes,
            gastado,
            presupuesto: presupuestado,
            ritmo: null,
            gastoPorSobre: [],
            sobres: [],
            moneda,
          },
          fmt,
        ).veredicto.texto,
    gastado,
    presupuesto: presupuestado,
    movimientos: movimientos.map((t) => ({
      fecha: t.occurredOn,
      esIngreso: t.kind === "ingreso",
      esGasto: t.kind === "gasto",
      // Un aporte a una meta nace sin categoría: su vínculo ya dice a dónde fue.
      sinSobre: t.kind === "gasto" && !t.categoryId && (!t.linkedKind || t.linkedKind === "none"),
      monto: t.amount,
      moneda: t.currency,
      valor: convertCurrency(t.amount, t.currency, moneda, tasas),
      vinculo: t.linkedKind && t.linkedKind !== "none" ? t.linkedKind : null,
      vinculoId: t.linkedId ?? null,
      automatico: !ANOTADO_POR_LA_PERSONA.has(t.origin) || t.linkedKind === "holding",
      cuentaEnPresupuesto: t.countsInBudget !== false,
    })),
    sobres: foto.sobres.map((s) => ({
      ...s,
      // Una línea sin categoría (clave `name:…`) tampoco se puede comparar contra ningún gasto.
      derivado: derivados.has(s.categoryId) || s.categoryId.startsWith("name:"),
    })),
    gastosDelMes: porCategoria(real),
    // Un mes anterior casi vacío haría «crecer» todo: no se compara contra él.
    gastosDelMesAnterior:
      realAnterior.expenseTxns.length >= MINIMO_DE_GASTOS ? porCategoria(realAnterior) : null,
    // Las líneas derivadas del presupuesto del mes, que se congelan al cerrarlo.
    compromisos: presupuesto.items.flatMap((it) =>
      (it.sourceKind === "debt" || it.sourceKind === "goal") && it.sourceId && it.amount > 0
        ? [{ tipo: it.sourceKind, id: it.sourceId }]
        : [],
    ),
    aRuta: aRutaMobile,
  });
}
