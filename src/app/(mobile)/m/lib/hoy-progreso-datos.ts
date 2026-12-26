/**
 * Hoy · Progreso de `/m` v2 — de dónde sale cada dato. Solo lectura y solo composición: cada
 * número viene del servicio que ya lo calcula para otra pantalla (o para el asesor), y lo que
 * una fuente no pudo entregar llega como `null`, nunca como cero.
 *
 *  - los cierres de mes: el histórico real, el mismo de los gráficos de Flujo;
 *  - los aportes a metas e inversiones: los gastos de la ventana de la analítica de Gastos;
 *  - el mes en curso: «libre para gastar», el titular de Hoy;
 *  - el fondo: el plan de fondos de defensa de Protección;
 *  - deudas y patrimonio: la serie mensual de patrimonio neto.
 */
import "server-only";

import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userCurrentPeriod, userToday } from "@/lib/time/user-time";
import {
  gastosDeLaVentana,
  getDisplayCurrency,
  getLibreParaGastar,
  sinIngresos,
  getRealHistory,
} from "@/modules/financial-base";
import { getNetWorthHistory } from "@/modules/rich-life";
import { getDefenseFundsReport } from "@/modules/wealth";

import {
  armarCierres,
  cambioEnElAnio,
  fondoDeProgreso,
  hoyProgresoV2,
  MESES_DE_PROGRESO,
  mesesDeLaVentana,
  type HoyProgresoV2,
} from "./hoy-progreso-v2";

export async function getHoyProgresoV2(): Promise<HoyProgresoV2> {
  const periodo = await userCurrentPeriod();
  const [hoyISO, moneda, historia, ventana, libre, fondos, patrimonio, tasas] = await Promise.all([
    userToday(),
    getDisplayCurrency(),
    getRealHistory(periodo, MESES_DE_PROGRESO).catch(() => []),
    gastosDeLaVentana().catch(() => null),
    getLibreParaGastar().catch(() => null),
    getDefenseFundsReport().catch(() => null),
    getNetWorthHistory().catch(() => []),
    getFxRates(),
  ]);
  const enCurso = hoyISO.slice(0, 7);
  const meses = mesesDeLaVentana(enCurso);

  // La serie de patrimonio guarda la moneda con la que se escribió cada punto.
  const enMoneda = (valor: number, de: string | null) =>
    de && de !== moneda ? convertCurrency(valor, de, moneda, tasas) : valor;
  const serie = (campo: "netWorth" | "totalLiabilities") =>
    patrimonio.map((p) => ({
      mes: p.period.slice(0, 7),
      valor: enMoneda(p[campo], p.currency),
    }));

  return hoyProgresoV2({
    hoyISO,
    moneda,
    // El histórico llega del mes más viejo al que está en curso, uno por mes de la ventana.
    cierres: armarCierres(
      historia.map((h, i) => ({ ...h, mes: meses[i] ?? "" })).filter((h) => h.mes),
      ventana?.gastos ?? [],
    ),
    libreEnCurso: libre?.monto ?? null,
    enCursoSinIngresos: libre ? sinIngresos(libre) : false,
    fondo: fondos ? fondoDeProgreso(fondos) : null,
    deudas: cambioEnElAnio(serie("totalLiabilities"), enCurso),
    patrimonio: cambioEnElAnio(serie("netWorth"), enCurso),
  });
}
