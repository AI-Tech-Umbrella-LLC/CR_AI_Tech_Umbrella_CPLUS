/**
 * Flujo · Recurrentes — «un cargo que se repite», servicio de solo lectura. Lee los mismos gastos
 * que la analítica de Gastos (`gastosDeLaVentana`) y el presupuesto del mes, y le pasa al motor
 * solo lo que TODAVÍA no está anotado:
 *
 *  - fuera los movimientos vinculados a una deuda, una meta o una póliza: ya son compromisos por
 *    su entidad;
 *  - fuera los sobres que ya tienen una línea derivada (un recurrente anotado): lo que cae ahí ya
 *    se descuenta en «libre para gastar».
 */
import "server-only";
import type { AuthContext } from "@/lib/auth/auth-context";
import { userCurrentPeriod } from "@/lib/time/user-time";
import {
  detectarCargosRepetidos,
  type CargoRepetido,
} from "@/modules/financial-base/engine/cargos-repetidos";
import { getBudgetTotals } from "@/modules/financial-base/services/budget-service";
import { getCategoryNameMap } from "@/modules/financial-base/services/categories-service";
import { gastosDeLaVentana } from "@/modules/financial-base/services/gasto-analitica-service";

export type CargoRepetidoConSobre = CargoRepetido & {
  /** El nombre del sobre del cobro más reciente, o `null` si no tiene. */
  categoriaNombre: string | null;
};

export type CargosRepetidosDelMes = {
  moneda: string;
  /** El mes en curso, `YYYY-MM`. */
  mes: string;
  cargos: CargoRepetidoConSobre[];
};

export async function getCargosRepetidos(ctx?: AuthContext): Promise<CargosRepetidosDelMes> {
  const periodo = await userCurrentPeriod(ctx);
  const [{ gastos, moneda, mes }, presupuesto, nombres] = await Promise.all([
    gastosDeLaVentana(ctx),
    getBudgetTotals(periodo, ctx),
    getCategoryNameMap(ctx),
  ]);

  const categoriasYaRecurrentes = presupuesto.items
    .filter((it) => it.type === "expense" && (it.sourceKind ?? "manual") !== "manual")
    .flatMap((it) => (it.categoryId ? [it.categoryId] : []));

  return {
    moneda,
    mes,
    cargos: detectarCargosRepetidos({
      mes,
      movimientos: gastos.filter((g) => !g.vinculado),
      categoriasYaRecurrentes,
    }).map((c) => ({
      ...c,
      categoriaNombre: c.categoriaId ? (nombres[c.categoriaId] ?? null) : null,
    })),
  };
}
