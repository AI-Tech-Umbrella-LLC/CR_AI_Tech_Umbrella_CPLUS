/**
 * Planes · Fondos de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - los fondos de emergencia y de paz, sus objetivos y el gasto esencial de un mes: el plan de
 *    fondos de defensa de siempre (`getDefenseFundsReport`), en la moneda principal;
 *  - los frascos que se reinician por período: los del resumen de control, convertidos a esa
 *    moneda, con la fecha en que vence su período.
 */
import "server-only";

import { convertCurrency } from "@/lib/fx";
import { formatDecimal, formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO los barrels: re-exportan componentes con gráficos.
import { getControlSummary } from "@/modules/control/services/control-service";
import { isDefenseFundGoalType } from "@/modules/wealth/engine/fund-sizing";
import { getDefenseFundsReport } from "@/modules/wealth/services/fund-sizing-service";

import { esUnFondo } from "./fondo-o-meta";
import { planesFondosV2, type PlanesFondosV2 } from "./planes-fondos-v2";

export type PlanesFondosDatos = {
  vm: PlanesFondosV2;
  /** La moneda principal: la de la pantalla y la de los fondos que se crean desde ella. */
  moneda: string;
  hoyISO: string;
  /** Los nombres de los fondos que ya existen, para «Mis gastos del año» («Ya lo tenés»). */
  nombresDeFondos: string[];
  /** Los fondos que se reinician cada año, con su aporte en la moneda propia de cada uno. */
  anuales?: { nombre: string; aporteMensual: number; moneda: string }[];
};

export async function getPlanesFondosV2(): Promise<PlanesFondosDatos> {
  const [plan, resumen, hoyISO] = await Promise.all([
    getDefenseFundsReport(),
    getControlSummary(),
    userToday(),
  ]);
  const moneda = plan.currency;
  const convertir = (monto: number, de: string) =>
    convertCurrency(monto, de, moneda, resumen.fxRates);

  const fondos = resumen.goals.filter((g) => esUnFondo(g));
  return {
    moneda,
    hoyISO,
    nombresDeFondos: fondos.map((g) => g.name),
    anuales: fondos
      .filter((g) => g.recurrence === "anual" && !isDefenseFundGoalType(g.goalType))
      .map((g) => ({ nombre: g.name, aporteMensual: g.monthlyContribution, moneda: g.currency })),
    vm: planesFondosV2(
      {
        hoyISO,
        // El fondo de paz se dimensiona en meses de gasto esencial: de ahí sale lo de un mes.
        gastoMensual: plan.peace.months > 0 ? plan.peace.target / plan.peace.months : 0,
        emergencia: {
          actual: plan.emergency.current,
          objetivo: plan.emergency.target,
          registrado: plan.emergencyRegistered,
        },
        paz: {
          actual: plan.peace.current,
          objetivo: plan.peace.target,
          registrado: plan.peaceRegistered,
        },
        // Los de defensa ya vienen en el plan: acá, los demás fondos.
        frascos: fondos
          .filter((g) => !isDefenseFundGoalType(g.goalType))
          .map((g) => ({
            id: g.id,
            nombre: g.name,
            actual: convertir(g.currentAmount, g.currency),
            objetivo: convertir(g.periodAmount ?? g.targetAmount, g.currency),
            vence: g.nextResetOn ?? g.targetDate ?? null,
          })),
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatDecimal(n, 1),
    ),
  };
}
