/**
 * Planes · Metas de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - las metas (sin los fondos, que tienen su vista), con lo que el motor de prioridades dice que hay que aportar para llegar en fecha
 *    (`requiredMonthly`): el mismo resumen de control de la pantalla anterior;
 *  - la meta del simulador: la más rezagada de las que todavía faltan (`rankSavingsGoalsByLag`).
 *
 * Cada meta guarda SU moneda: todo se convierte a la de la cuenta con las tasas del mismo resumen.
 */
import "server-only";

import { convertCurrency } from "@/lib/fx";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO los barrels: el de control re-exporta componentes con gráficos.
import { rankSavingsGoalsByLag } from "@/modules/control/engine/goal-lag";
import { getControlSummary } from "@/modules/control/services/control-service";
import { getDisplayCurrency } from "@/modules/financial-base/services/base-service";

import { esUnFondo } from "./fondo-o-meta";
import { planesMetasV2, type PlanesMetasV2 } from "./planes-metas-v2";

export type PlanesMetasDatos = {
  vm: PlanesMetasV2;
  moneda: string;
  hoyISO: string;
};

export async function getPlanesMetasV2(
  fmtDe: (moneda: string) => (n: number) => string,
): Promise<PlanesMetasDatos> {
  const [resumen, moneda, hoyISO] = await Promise.all([
    getControlSummary(),
    getDisplayCurrency(),
    userToday(),
  ]);
  const convertir = (monto: number, de: string) =>
    convertCurrency(monto, de, moneda, resumen.fxRates);
  const requerido = new Map(
    resumen.diagnosis.goalRecs.map((r) => [r.goalId, r.requiredMonthly] as const),
  );

  // Los fondos (emergencia, paz y los frascos que se reinician) van en su propia vista.
  const metas = resumen.goals.filter((g) => !esUnFondo(g));
  const pendientes = metas.filter(
    (g) => g.kind !== "sobre" && g.targetAmount > 0 && g.currentAmount < g.targetAmount,
  );

  return {
    moneda,
    hoyISO,
    vm: planesMetasV2(
      {
        hoyISO,
        metas: metas.map((g) => {
          const pide = requerido.get(g.id);
          return {
            id: g.id,
            nombre: g.name,
            // Un sobre de ahorro no tiene objetivo, aunque la fila traiga un número.
            objetivo: g.kind === "sobre" ? 0 : convertir(g.targetAmount, g.currency),
            ahorrado: convertir(g.currentAmount, g.currency),
            aporte: convertir(g.monthlyContribution, g.currency),
            requerido: pide === undefined ? undefined : convertir(pide, g.currency),
            fecha: g.targetDate ?? null,
          };
        }),
        masRezagada: rankSavingsGoalsByLag(pendientes, 1)[0]?.id ?? null,
      },
      fmtDe(moneda),
    ),
  };
}
