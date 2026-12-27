/**
 * Flujo · Resumen de `/m` v2 — de dónde sale cada dato. Solo lectura y solo composición: cada
 * número viene del servicio que ya lo calcula para otra pantalla.
 *
 *  - mes en curso: gasto, presupuesto, compromisos y día de hoy de «libre para gastar»; lo que
 *    entró, de «Ingresos, leídos» (la misma frontera de qué es ingreso);
 *  - meses anteriores (las columnas, y la pantalla entera cuando se mira un mes cerrado): el
 *    histórico real de los gráficos de Flujo, con su presupuesto de cada mes;
 *  - la fecha de cada compromiso: el día de pago de la deuda, o la costumbre de los meses
 *    anteriores (`fechasDeCompromisos`).
 */
import "server-only";

import { formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Ruta directa y NO el barrel de control: el barrel re-exporta componentes con gráficos, y con
// él esta pantalla se llevaba ~185 kB de JS que no usa (lo atrapó el presupuesto de peso).
import { listDebts } from "@/modules/control/services/control-service";
import {
  fechasDeCompromisos,
  gastosDeLaVentana,
  getDisplayCurrency,
  getInteligenciaDeIngreso,
  getLibreParaGastar,
  getRealHistory,
  monthPeriod,
} from "@/modules/financial-base";

import {
  diasDePagoDeDeudas,
  flujoResumenV2,
  mesPedido,
  MESES_DEL_RESUMEN,
  selectorDeMes,
  type FlujoResumenV2,
  type SelectorDeMes,
} from "./flujo-resumen-v2";
import { mesMenos } from "./hoy-progreso-v2";

export type FlujoResumenDatos = {
  vm: FlujoResumenV2;
  selector: SelectorDeMes;
  moneda: string;
};

export async function getFlujoResumenV2(
  pedido: string | undefined,
  ruta: string,
): Promise<FlujoResumenDatos> {
  const hoyISO = await userToday();
  const enCurso = hoyISO.slice(0, 7);
  const mes = mesPedido(pedido, enCurso);
  const esEnCurso = mes === enCurso;
  const periodo = monthPeriod(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));
  const diasDelMes = Number(periodo.to.slice(8, 10));

  const [moneda, historia] = await Promise.all([
    getDisplayCurrency(),
    // Del mes más viejo al que se mira: el último punto es el mes pedido.
    getRealHistory(periodo, MESES_DEL_RESUMEN).catch(() => []),
  ]);
  const fmt = (n: number) => formatMoney(n, moneda, 0);
  const delMes = historia[historia.length - 1];
  const anteriores = historia.slice(0, -1).map((h, i, todos) => ({
    mes: mesMenos(mes, todos.length - i),
    entra: h.realIncome,
    sale: h.realExpense,
  }));
  const selector = selectorDeMes(mes, enCurso, ruta);

  if (!esEnCurso) {
    return {
      moneda,
      selector,
      vm: flujoResumenV2(
        {
          mes,
          enCurso: false,
          ingresoReal: delMes?.realIncome ?? 0,
          ingresoEsperado: delMes?.budgetIncome ?? 0,
          gasto: delMes?.realExpense ?? 0,
          presupuestoGasto: delMes?.budgetExpense ?? 0,
          hoy: diasDelMes,
          diasDelMes,
          historia: anteriores,
          compromisos: [],
          fechas: new Map(),
        },
        fmt,
      ),
    };
  }

  const [libre, ingresos, deudas, ventana] = await Promise.all([
    getLibreParaGastar(),
    getInteligenciaDeIngreso(),
    listDebts().catch(() => []),
    gastosDeLaVentana().catch(() => null),
  ]);

  return {
    moneda,
    selector,
    vm: flujoResumenV2(
      {
        mes,
        enCurso: true,
        ingresoReal: ingresos.real,
        // El de Ingresos, no el de «Libre para gastar»: ese sube solo cuando entra de más, y las
        // dos pantallas decían un «esperado» distinto del mismo mes.
        ingresoEsperado: ingresos.esperado,
        gasto: libre.gastoAHoy,
        presupuestoGasto: libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0,
        hoy: libre.hoy,
        diasDelMes: libre.diasDelMes,
        historia: anteriores,
        compromisos: libre.compromisos,
        fechas: fechasDeCompromisos({
          mes,
          diasDelMes: libre.diasDelMes,
          compromisos: libre.compromisos,
          diasFijados: diasDePagoDeDeudas(deudas),
          pagos: ventana?.gastos ?? [],
        }),
      },
      fmt,
    ),
  };
}
