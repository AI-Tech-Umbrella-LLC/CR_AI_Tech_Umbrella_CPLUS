/**
 * Planes · Deudas de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - las deudas, con su saldo vivo y su tasa efectiva: el resumen de deudas de siempre;
 *  - el orden en que se atacan: `recommendMethod` + `orderDebts`;
 *  - «tu plan»: `simulateStrategy` con lo que hoy se paga de cada una (cuota + abono extra);
 *  - «los mínimos»: cada deuda simulada sola con su mínimo.
 */
import "server-only";

import { formatDecimal, formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO el barrel de control: re-exporta componentes con gráficos.
import {
  cuotaPrecargada,
  orderDebts,
  recommendMethod,
  simulateStrategy,
  type DebtInput,
} from "@/modules/control/engine/debt-strategy";
import { getDebtsOverview } from "@/modules/control/services/debts-service";
import { getIndexRates } from "@/modules/control/services/index-rates";
import { DEBT_INVEST_THRESHOLD } from "@/modules/wealth/engine/surplus-decision";

import type { DebtValues } from "../(app)/deudas/debt-form";
import { valoresDeDeuda } from "./deuda-editable";
import type { DeudaPagable } from "./pago-de-deuda";
import { planesDeudasV2, soloLosMinimos, type PlanesDeudasV2 } from "./planes-deudas-v2";

export type PlanesDeudasDatos = {
  vm: PlanesDeudasV2;
  hoyISO?: string;
  /** Cada deuda en su moneda propia, para anotarle un pago en su hoja. */
  pagables?: Record<string, DeudaPagable>;
  /** Cada deuda como valores del formulario, para editarla en su hoja (ola 2 del doc 24). */
  editables?: Record<string, DebtValues>;
  /** La de tasa más alta, si pasa del umbral del motor de acciones (12 % anual); si no, `null`. */
  cara?: { nombre: string; tasa: string } | null;
};

export async function getPlanesDeudasV2(): Promise<PlanesDeudasDatos> {
  const [resumen, hoyISO] = await Promise.all([
    getIndexRates().then((tasas) => getDebtsOverview(tasas)),
    userToday(),
  ]);
  const activas = resumen.debts.filter((d) => d.balance > 0);

  // Lo que hoy se paga de cada una, y su mínimo (la misma regla de la pantalla de siempre: si no
  // hay mínimo registrado, vale la cuota).
  const deHoy = (d: (typeof activas)[number]): DebtInput => ({
    id: d.id,
    name: d.name,
    balance: d.balance,
    apr: d.apr,
    minPayment: (d.monthlyPayment > 0 ? d.monthlyPayment : d.minPayment) + d.extraMonthly,
  });
  const minimoDe = (d: (typeof activas)[number]) =>
    d.minPayment > 0 ? d.minPayment : d.monthlyPayment;

  const metodo = recommendMethod(
    activas.map((d) => ({ ...deHoy(d), minPayment: minimoDe(d) })),
  ).method;
  const orden = orderDebts(activas.map(deHoy), metodo);
  const porId = new Map(activas.map((d) => [d.id, d]));
  const plan = simulateStrategy(orden, metodo, 0);

  // «38», «12,5»: un decimal, sin el cero de relleno.
  const fmtTasa = (n: number) => formatDecimal(n, 1).replace(/,0$/, "");
  const [cara] = activas
    .filter((d) => d.apr / 100 > DEBT_INVEST_THRESHOLD)
    .sort((a, b) => b.apr - a.apr);

  return {
    hoyISO,
    cara: cara ? { nombre: cara.name, tasa: fmtTasa(cara.apr) } : null,
    // De las filas guardadas (`raw`), no de las del resumen: esas traen los montos convertidos a
    // la moneda de visualización, y precargar de ahí con la etiqueta de la deuda es el P0 del #437.
    editables: Object.fromEntries(resumen.raw.map((d) => [d.id, valoresDeDeuda(d)])),
    pagables: Object.fromEntries(
      resumen.raw.map((d): [string, DeudaPagable] => [
        d.id,
        { id: d.id, nombre: d.name, moneda: d.currency, cuota: cuotaPrecargada(d).amount },
      ]),
    ),
    vm: planesDeudasV2(
      {
        hoyISO,
        metodo,
        deudas: orden.map((d) => ({
          id: d.id,
          nombre: d.name,
          saldo: d.balance,
          original: porId.get(d.id)?.originalAmount ?? null,
          tasa: d.apr,
          cuota: d.minPayment,
        })),
        plan: { ...plan, salidas: plan.payoffOrder.map((p) => ({ id: p.id, mes: p.monthPaid })) },
        minimos: soloLosMinimos(
          orden.map((d) =>
            simulateStrategy([{ ...d, minPayment: minimoDe(porId.get(d.id)!) }], metodo, 0),
          ),
        ),
      },
      (n) => formatMoney(n, resumen.currency, 0),
      fmtTasa,
    ),
  };
}
