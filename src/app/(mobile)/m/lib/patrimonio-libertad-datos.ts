/**
 * Patrimonio · Libertad de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - el capital objetivo (el de libertad si hay estilo de vida definido; si no, el de
 *    independencia), el capital que trabaja, el avance y el aporte mensual a ahorro e inversión:
 *    el reporte de patrimonio de siempre (`getPatrimonioReport`);
 *  - el dato real del camino: el capital que trabajaba en cada cierre mensual
 *    (`getCapitalHistory`, `net_worth_snapshots.breakdown.capital`);
 *  - los años para llegar con el aporte actual y con más aporte: la proyección que ya usa el
 *    asesor (`yearsToFreedom`), con su rendimiento supuesto. Es una función pura: no llama a
 *    ningún modelo.
 *
 * Si el reporte no se puede leer, la pantalla dice que falta con qué calcular.
 */
import "server-only";

import { yearsToFreedom } from "@/lib/ai/tools";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { formatCompact, formatDecimal, formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
import { TASA_RETIRO } from "@/modules/wealth/engine/patrimonio-engine";
// Rutas directas y NO los barrels de wealth y rich-life: re-exportan componentes con gráficos.
import { getCapitalHistory } from "@/modules/rich-life/services/net-worth-snapshot-service";
import { getPatrimonioReport } from "@/modules/wealth/services/patrimonio-service";

import { escaleraDe, type EscaleraV2 } from "./escalera-v2";
import { patrimonioLibertadV2, type PatrimonioLibertadV2 } from "./patrimonio-libertad-v2";

/** `escalera`: los tres hitos (ola 1 del doc 24); null si el reporte no se pudo calcular. */
export type PatrimonioLibertadDatos = { vm: PatrimonioLibertadV2; escalera: EscaleraV2 | null };

/** Cuánto más aporte se prueba en las otras dos píldoras, de los escenarios de la proyección. */
const MAS_APORTE = [50, 100];

export async function getPatrimonioLibertadV2(): Promise<PatrimonioLibertadDatos> {
  const [resultado, hoyISO, cierres, tasas] = await Promise.all([
    getPatrimonioReport().catch(() => null),
    userToday(),
    getCapitalHistory().catch(() => []),
    getFxRates().catch(() => null),
  ]);
  const moneda = resultado?.currency ?? "CRC";
  // Cada cierre en su moneda; a la de la pantalla con las tasas de hoy (un cierre sin moneda se
  // escribió en la principal, que es la del reporte). Sin tasas, solo los de la misma moneda.
  const historia = cierres.flatMap((c) => {
    const de = c.currency ?? moneda;
    if (de === moneda) return [{ periodo: c.period, capital: c.capital }];
    return tasas
      ? [{ periodo: c.period, capital: convertCurrency(c.capital, de, moneda, tasas) }]
      : [];
  });
  const r = resultado?.report;
  const proyeccion = r
    ? yearsToFreedom(
        { aporte_mensual: resultado.monthlyInvested },
        {
          libertyNumber: r.numeroDeLibertad ?? undefined,
          independenceNumber: r.numeroDeIndependencia,
          investableWealth: r.investableWealth,
          currency: moneda,
        },
      )
    : null;
  const hay = r && proyeccion?.disponible ? { r, p: proyeccion } : null;
  const conLibertad = (hay?.r.numeroDeLibertad ?? 0) > 0;

  return {
    vm: patrimonioLibertadV2(
      {
        hoyISO,
        objetivo: hay?.p.numero_de_libertad ?? 0,
        capital: hay?.p.patrimonio_invertible_actual ?? 0,
        progreso: hay ? (conLibertad ? hay.r.progresoLibertad : hay.r.progresoIndependencia) : 0,
        // El gasto que ese capital sostiene: la misma cuenta del motor, al revés.
        gastoMensual: hay ? (hay.p.numero_de_libertad * TASA_RETIRO) / 12 : 0,
        tasaDelObjetivo: TASA_RETIRO * 100,
        rendimiento: hay?.p.rendimiento_supuesto_pct ?? 0,
        historia,
        escenarios: hay
          ? [
              { aporte: hay.p.aporte_mensual, anios: hay.p.anios_para_libertad },
              ...hay.p.sensibilidad
                .filter((s) => MAS_APORTE.includes(s.incremento_pct))
                .map((s) => ({ aporte: s.aporte_mensual, anios: s.anios })),
            ]
          : [],
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatCompact(n, moneda),
      (n) => formatDecimal(n, 1),
    ),
    escalera: resultado ? escaleraDe(resultado) : null,
  };
}
