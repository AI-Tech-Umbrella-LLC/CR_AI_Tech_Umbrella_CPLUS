/**
 * «Libre para gastar»: junta el presupuesto y los movimientos del periodo y se
 * los entrega al motor puro (`engine/free-to-spend.ts`), que es quien decide.
 *
 * Solo LEE. No materializa el mes: los ingresos recurrentes (`ensureRecurringIncome`) y las líneas
 * derivadas (`syncDerivedBudget`) los escribe la carga de la página, igual que en `/gastos`
 * (`loadBaseView`). Un servicio de lectura que escribe se termina llamando desde el contexto del
 * asesor y escribe donde nadie lo espera.
 *
 * El gasto usa la MISMA regla que `getRealTotals` (todo lo que no es ingreso y cuenta en el
 * presupuesto), para que este titular y el «Gastado» de Flujo · Gastos sean el mismo número.
 */
import "server-only";
import type { AuthContext } from "@/lib/auth/auth-context";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userCurrentPeriod, userToday } from "@/lib/time/user-time";
import {
  getBudgetTotals,
  type BudgetTotals,
} from "@/modules/financial-base/services/budget-service";
import type { Period } from "@/modules/financial-base/types";
import { listTransactions } from "@/modules/financial-base/services/transaction-service";
import { sobresDeRecurrentes } from "@/modules/financial-base/services/recurrentes-sumados-service";
import {
  calcularLibreParaGastar,
  imputarCompromisos,
  type CobroEsperado,
  type LibreParaGastar,
  type LineaDeGasto,
  type MovimientoDeGasto,
} from "@/modules/financial-base/engine/free-to-spend";

/** `2026-12-18` → 18. */
function diaDe(iso: string): number {
  return Number(iso.slice(8, 10)) || 1;
}

/**
 * Las líneas de gasto de un presupuesto, en la moneda de visualización y con la forma que pide
 * `imputarCompromisos`. Vive acá, en un solo sitio, porque decide qué ES un compromiso para toda
 * la app: «libre para gastar» y Recurrentes tienen que leer las mismas líneas de la misma manera.
 */
export function lineasDeGastoDe(
  items: BudgetTotals["items"],
  convertir: (monto: number, de: string) => number,
  /**
   * El sobre de cada plantilla recurrente que lo tiene (los cargos que se SUMARON desde
   * Recurrentes). Su línea del presupuesto va sin sobre —ver `recurrentes-sumados-service`—; con
   * esto la imputación la reconoce pagada por el gasto de su sobre.
   */
  sobreDeRecurrente: ReadonlyMap<string, string> = new Map(),
): LineaDeGasto[] {
  return items
    .filter((it) => it.type === "expense")
    .map((it) => ({
      id: it.id,
      nombre: it.name,
      monto: convertir(it.amount, it.currency),
      categoriaId:
        it.categoryId ??
        (it.sourceKind === "recurring" && it.sourceId
          ? (sobreDeRecurrente.get(it.sourceId) ?? null)
          : null),
      origen: it.sourceKind,
      origenId: it.sourceId,
    }));
}

export async function getLibreParaGastar(ctx?: AuthContext): Promise<LibreParaGastar> {
  return (await leerLibreDeUnMes(await userCurrentPeriod(ctx), ctx)).libre;
}

/** Un pago del mes que cubre un compromiso: a cuál, qué día y cuánto. */
export type PagoDeCompromiso = { compromisoId: string; dia: number; valor: number };

/**
 * La lectura de un mes: su «libre para gastar» y los pagos que cubrieron cada compromiso. Es la
 * misma cuenta para el mes en curso y para uno cerrado (ahí «hoy» es el último día): Recurrentes
 * mira un mes anterior con esto, sin volver a decidir qué es un compromiso ni qué lo paga.
 */
export async function leerLibreDeUnMes(
  periodo: Period,
  ctx?: AuthContext,
): Promise<{ libre: LibreParaGastar; pagos: PagoDeCompromiso[] }> {
  // El día de hoy sale de la zona del usuario, nunca del reloj del servidor.
  const hoyISO = await userToday(ctx);
  const [presupuesto, movimientos, tasas, sobreDeRecurrente] = await Promise.all([
    getBudgetTotals(periodo, ctx),
    listTransactions(periodo, {}, undefined, ctx), // sin capar: el titular tiene que ser exacto
    getFxRates(),
    sobresDeRecurrentes(ctx),
  ]);
  const moneda = presupuesto.currency;
  const convertir = (monto: number, de: string) => convertCurrency(monto, de, moneda, tasas);

  const lineas = lineasDeGastoDe(presupuesto.items, convertir, sobreDeRecurrente);

  const gastosDelMes: MovimientoDeGasto[] = movimientos
    .filter((t) => t.kind !== "ingreso" && t.countsInBudget !== false)
    .map((t) => ({
      dia: diaDe(t.occurredOn),
      valor: convertir(t.amount, t.currency),
      categoriaId: t.categoryId ?? null,
      vinculoTipo: t.linkedKind,
      vinculoId: t.linkedId,
    }));

  // Lo que ya entró, sin el capital que vuelve: vender una inversión o retirar de una meta no es
  // ingreso del mes (la misma frontera de `engine/month-flow`). Los dividendos quedan fuera con
  // ellos a propósito —separarlos pide leer el libro de dividendos—: ya están en lo esperado por
  // su línea derivada, y dejarlos fuera solo puede quedarse corto, nunca prometer de más.
  const ingresoReal = movimientos
    .filter((t) => t.kind === "ingreso" && t.linkedKind !== "goal" && t.linkedKind !== "holding")
    .reduce((s, t) => s + convertir(t.amount, t.currency), 0);

  // Los días de cobro solo se conocen en las fuentes con ancla (`nextDate`). Si falta el día de
  // UNA sola, el reparto por tramos se haría con el ingreso a medias: mejor la recta, que no
  // afirma nada que no se sepa.
  const ingresos = presupuesto.items.filter((it) => it.type === "income");
  const conDia = ingresos.filter(
    (it) => it.nextDate && it.nextDate >= periodo.from && it.nextDate <= periodo.to,
  );
  const cobros: CobroEsperado[] | undefined =
    ingresos.length > 0 && conDia.length === ingresos.length
      ? conDia.map((it) => ({ dia: diaDe(it.nextDate!), monto: convertir(it.amount, it.currency) }))
      : undefined;

  const { compromisos, gastos } = imputarCompromisos(lineas, gastosDelMes);

  const libre = calcularLibreParaGastar({
    moneda,
    diasDelMes: diaDe(periodo.to),
    hoy: hoyISO >= periodo.from && hoyISO <= periodo.to ? diaDe(hoyISO) : diaDe(periodo.to),
    ingresoEsperado: presupuesto.budgetIncome,
    ingresoReal,
    presupuestoGasto: presupuesto.budgetExpense,
    compromisos,
    gastos,
    cobros,
  });
  return {
    libre,
    pagos: gastos.flatMap((g) =>
      g.compromisoId && g.valor > 0
        ? [{ compromisoId: g.compromisoId, dia: g.dia, valor: g.valor }]
        : [],
    ),
  };
}
