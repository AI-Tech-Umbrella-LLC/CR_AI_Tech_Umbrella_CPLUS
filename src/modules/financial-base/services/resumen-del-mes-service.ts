/**
 * El resumen del mes de Flujo — servicio de solo lectura. No lee nada propio: compone lo que ya
 * calculan «libre para gastar» (gasto, presupuesto, compromisos, día de hoy), «Ingresos, leídos»
 * (lo que entró, con la misma frontera de qué es ingreso) y el histórico real de seis meses. Así
 * el resumen no puede decir un número distinto al de las pantallas a las que lleva.
 */
import "server-only";
import type { AuthContext } from "@/lib/auth/auth-context";
import { userCurrentPeriod } from "@/lib/time/user-time";
import { previousMonthPeriod } from "@/modules/financial-base/engine/period";
import type { EntradaResumenDelMes } from "@/modules/financial-base/engine/resumen-del-mes";
import { getLibreParaGastar } from "@/modules/financial-base/services/free-to-spend-service";
import { getInteligenciaDeIngreso } from "@/modules/financial-base/services/ingresos-inteligencia-service";
import { getRealHistory } from "@/modules/financial-base/services/transaction-service";

/** Meses cerrados que se muestran junto al mes en curso. */
export const MESES_DEL_RESUMEN = 5;

export type ResumenDelMesDatos = EntradaResumenDelMes & { moneda: string };

export async function getResumenDelMes(ctx?: AuthContext): Promise<ResumenDelMesDatos> {
  const periodo = await userCurrentPeriod(ctx);
  const [libre, ingresos, historia] = await Promise.all([
    getLibreParaGastar(ctx),
    getInteligenciaDeIngreso(ctx),
    // El histórico trae el mes en curso al final: se pide uno más y se descarta.
    getRealHistory(periodo, MESES_DEL_RESUMEN + 1),
  ]);

  // `getRealHistory` devuelve los meses del más viejo al más nuevo, terminando en el periodo.
  const claves: string[] = [];
  for (let p = periodo, i = 0; i <= MESES_DEL_RESUMEN; i++) {
    claves.unshift(`${p.year}-${String(p.month).padStart(2, "0")}`);
    p = previousMonthPeriod(p);
  }
  const cerrados = historia.slice(0, -1).map((h, i) => ({
    mes: claves[i] ?? "",
    entra: h.realIncome,
    sale: h.realExpense,
  }));

  return {
    moneda: libre.moneda,
    mes: claves[claves.length - 1]!,
    ingresoReal: ingresos.real,
    ingresoEsperado: libre.ingresoEsperado,
    gastoAHoy: libre.gastoAHoy,
    presupuestoGasto: libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0,
    hoy: libre.hoy,
    diasDelMes: libre.diasDelMes,
    historia: cerrados.filter((m) => m.mes),
    compromisos: libre.compromisos.map((c) => ({
      id: c.id,
      nombre: c.nombre,
      pendiente: c.pendiente,
    })),
  };
}
