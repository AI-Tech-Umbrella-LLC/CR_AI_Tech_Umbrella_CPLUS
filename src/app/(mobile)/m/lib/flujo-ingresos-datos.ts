/**
 * Flujo · Ingresos de `/m` v2 — de dónde sale cada dato: de «Ingresos, leídos»
 * (`getInteligenciaDeIngreso`), el mismo servicio de la pantalla de Ingresos de la web. Acá solo
 * se elige el mes y se le pasa al motor de la pantalla.
 */
import "server-only";

import { formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
import { getInteligenciaDeIngreso, monthPeriod } from "@/modules/financial-base";

import { flujoIngresosV2, type FlujoIngresosV2 } from "./flujo-ingresos-v2";
import { mesPedido, selectorDeMes, type SelectorDeMes } from "./flujo-resumen-v2";

export type FlujoIngresosDatos = {
  vm: FlujoIngresosV2;
  selector: SelectorDeMes;
  moneda: string;
};

export async function getFlujoIngresosV2(
  pedido: string | undefined,
  ruta: string,
): Promise<FlujoIngresosDatos> {
  const hoyISO = await userToday();
  const enCurso = hoyISO.slice(0, 7);
  const mes = mesPedido(pedido, enCurso);
  const esEnCurso = mes === enCurso;
  const periodo = monthPeriod(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));

  const datos = await getInteligenciaDeIngreso(undefined, esEnCurso ? undefined : periodo);
  const fmt = (n: number) => formatMoney(n, datos.moneda, 0);

  return {
    moneda: datos.moneda,
    selector: selectorDeMes(mes, enCurso, ruta),
    vm: flujoIngresosV2(
      {
        mes,
        enCurso: esEnCurso,
        hoy: Number(hoyISO.slice(8, 10)),
        diasDelMes: Number(periodo.to.slice(8, 10)),
        real: datos.real,
        esperado: datos.esperado,
        fuentes: datos.fuentes,
        sinFuente: datos.sinFuente,
        estabilidad: datos.estabilidad,
        meses: datos.meses,
      },
      fmt,
    ),
  };
}
