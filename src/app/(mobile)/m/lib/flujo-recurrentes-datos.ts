/**
 * Flujo · Recurrentes de `/m` v2 — de dónde sale cada dato. Solo lectura y solo composición:
 *
 *  - los compromisos del mes, lo pagado y lo que falta: Recurrentes (`getRecurrentesDelMes`), que
 *    los toma de «libre para gastar» —por eso el «falta pagar» de acá es el del titular de Hoy;
 *  - el día en que cae cada uno: el día de pago de la deuda o la costumbre de los meses anteriores
 *    (`fechasDeCompromisos`), igual que en Flujo · Resumen;
 *  - el día en que se pagó: el primer pago del mes que cubrió ese compromiso.
 */
import "server-only";

import { formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO los barrels: el de control re-exporta componentes con gráficos.
import { listDebts } from "@/modules/control/services/control-service";
import { fechasDeCompromisos } from "@/modules/financial-base/engine/fechas-de-compromisos";
import { monthPeriod } from "@/modules/financial-base/engine/period";
import { gastosDeLaVentana } from "@/modules/financial-base/services/gasto-analitica-service";
import { getRecurrentesDelMes } from "@/modules/financial-base/services/recurrentes-service";

import { flujoRecurrentesV2, type FlujoRecurrentesV2 } from "./flujo-recurrentes-v2";
import {
  diasDePagoDeDeudas,
  mesPedido,
  selectorDeMes,
  type SelectorDeMes,
} from "./flujo-resumen-v2";

export type FlujoRecurrentesDatos = {
  vm: FlujoRecurrentesV2;
  selector: SelectorDeMes;
  moneda: string;
};

export async function getFlujoRecurrentesV2(
  pedido: string | undefined,
  ruta: string,
): Promise<FlujoRecurrentesDatos> {
  const hoyISO = await userToday();
  const enCurso = hoyISO.slice(0, 7);
  const mes = mesPedido(pedido, enCurso);
  const esEnCurso = mes === enCurso;

  const [recurrentes, deudas, ventana] = await Promise.all([
    getRecurrentesDelMes(
      undefined,
      esEnCurso ? undefined : monthPeriod(Number(mes.slice(0, 4)), Number(mes.slice(5, 7))),
    ),
    listDebts().catch(() => []),
    gastosDeLaVentana().catch(() => null),
  ]);

  return {
    moneda: recurrentes.moneda,
    selector: selectorDeMes(mes, enCurso, ruta),
    vm: flujoRecurrentesV2(
      {
        mes,
        enCurso: esEnCurso,
        hoy: recurrentes.hoy,
        diasDelMes: recurrentes.diasDelMes,
        compromisos: recurrentes.compromisos,
        fechas: fechasDeCompromisos({
          mes,
          diasDelMes: recurrentes.diasDelMes,
          compromisos: recurrentes.compromisos,
          diasFijados: diasDePagoDeDeudas(deudas),
          pagos: ventana?.gastos ?? [],
        }),
        pagadoEl: recurrentes.pagadoEl,
      },
      (n) => formatMoney(n, recurrentes.moneda, 0),
    ),
  };
}
