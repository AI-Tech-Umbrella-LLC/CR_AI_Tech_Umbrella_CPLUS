/**
 * Comercios y anomalías del gasto del mes en curso — el servicio de solo lectura que alimenta
 * «¿qué comercios?» y «¿qué cambió o es anómalo?» de Flujo · Gastos.
 *
 * Una sola lectura de movimientos: el mes en curso más los seis anteriores, que es la ventana de
 * la regla de anomalías. Qué cuenta como gasto es la MISMA regla de `getRealTotals` (todo lo que
 * no es ingreso y cuenta en el presupuesto), para que la suma de los comercios más lo que no
 * tiene comercio sea el «Gastado» de la pantalla y no otro número parecido.
 */
import "server-only";
import type { AuthContext } from "@/lib/auth/auth-context";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userCurrentPeriod } from "@/lib/time/user-time";
import { getDisplayCurrency } from "@/modules/financial-base/services/base-service";
import { getCategoryNameMap } from "@/modules/financial-base/services/categories-service";
import { listTransactions } from "@/modules/financial-base/services/transaction-service";
import type { LinkedKind } from "@/modules/financial-base/types";
import {
  ANOMALIA,
  detectarAnomaliasDeGasto,
  mesAnterior,
  type AnomaliaDeGasto,
  type MovimientoDeGasto,
} from "@/modules/financial-base/engine/anomalias-gasto";
import {
  agregarComercios,
  type ComerciosDelPeriodo,
} from "@/modules/financial-base/engine/comercios";

export type AnomaliaConNombre = AnomaliaDeGasto & { categoriaNombre: string };

export type AnaliticaDeGasto = {
  moneda: string;
  /** El mes que se analiza, `YYYY-MM`. */
  mes: string;
  comercios: ComerciosDelPeriodo;
  anomalias: AnomaliaConNombre[];
};

/** Exceso mínimo para avisar: 1 % del gasto mensual promedio de la ventana. */
const PARTE_RELEVANTE = 0.01;

/**
 * Un gasto de la ventana, con la marca de si ya pertenece a una deuda, una meta o una póliza, y a
 * cuál (`vinculo`): lo que fue a una meta o a una inversión es ahorro, no consumo.
 */
export type GastoDeLaVentana = MovimientoDeGasto & {
  vinculado: boolean;
  vinculo: LinkedKind | null;
  /** El id de la entidad vinculada: con `vinculo`, dice de QUÉ deuda, meta o póliza es el pago. */
  vinculoId: string | null;
};

/**
 * Los gastos que cuentan en el presupuesto, del mes en curso y los seis anteriores, ya en la
 * moneda de visualización. En un solo sitio: la analítica de Gastos y los cargos repetidos de
 * Recurrentes tienen que leer los mismos movimientos de la misma manera.
 */
export async function gastosDeLaVentana(
  ctx?: AuthContext,
): Promise<{ gastos: GastoDeLaVentana[]; moneda: string; mes: string }> {
  const periodo = await userCurrentPeriod(ctx);
  const mes = periodo.from.slice(0, 7);
  const desde = `${mesAnterior(mes, ANOMALIA.mesesMovimiento)}-01`;

  const [movimientos, moneda, tasas] = await Promise.all([
    // Sin capar: una ventana recortada movería la media y la σ de cada categoría.
    listTransactions({ ...periodo, from: desde }, {}, undefined, ctx),
    getDisplayCurrency(ctx),
    getFxRates(),
  ]);

  const gastos = movimientos
    .filter((t) => t.kind !== "ingreso" && t.countsInBudget !== false)
    .map((t) => ({
      id: t.id,
      categoriaId: t.categoryId ?? null,
      valor: convertCurrency(t.amount, t.currency, moneda, tasas),
      fecha: t.occurredOn,
      comercio: t.merchantOrSource,
      vinculado: Boolean(t.linkedKind && t.linkedKind !== "none"),
      vinculo: t.linkedKind && t.linkedKind !== "none" ? t.linkedKind : null,
      vinculoId: t.linkedKind && t.linkedKind !== "none" ? (t.linkedId ?? null) : null,
    }));
  return { gastos, moneda, mes };
}

/**
 * Lo que se salió de lo normal en el mes, sobre los gastos de la ventana. En un solo sitio —con su
 * piso de relevancia— para que la analítica de Gastos y el detalle de un sobre digan lo mismo.
 */
export function anomaliasDeLaVentana(gastos: GastoDeLaVentana[], mes: string): AnomaliaDeGasto[] {
  const previos = gastos.filter((g) => g.fecha.slice(0, 7) < mes);
  const promedioMensual =
    previos.reduce((s, g) => s + (g.valor > 0 ? g.valor : 0), 0) / ANOMALIA.mesesMovimiento;
  return detectarAnomaliasDeGasto({
    mes,
    movimientos: gastos,
    pisoRelevante: promedioMensual * PARTE_RELEVANTE,
  });
}

export async function getAnaliticaDeGasto(
  ctx?: AuthContext,
  { limiteComercios = 8 }: { limiteComercios?: number } = {},
): Promise<AnaliticaDeGasto> {
  const [{ gastos, moneda, mes }, nombres] = await Promise.all([
    gastosDeLaVentana(ctx),
    getCategoryNameMap(ctx),
  ]);

  const delMes = gastos.filter((g) => g.fecha.slice(0, 7) === mes);

  return {
    moneda,
    mes,
    comercios: agregarComercios(
      delMes.map((g) => ({ comercio: g.comercio ?? null, valor: g.valor, fecha: g.fecha })),
      { limite: limiteComercios },
    ),
    anomalias: anomaliasDeLaVentana(gastos, mes).map((a) => ({
      ...a,
      categoriaNombre: nombres[a.categoriaId] ?? "Sin categoría",
    })),
  };
}
