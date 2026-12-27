/**
 * «Tu ruta» (H-11) — de dónde sale cada dato. Solo lectura, con la sesión de la persona (RLS), y
 * solo composición: la etapa es la del plan de acciones, y lo demás es la fuente que la decide,
 * para confirmarla (ver `ruta-v2.ts`). Si algo no se pudo leer a tiempo, devuelve `null` y la
 * sección no aparece.
 */
import "server-only";

import { withTimeout } from "@/lib/async/with-timeout";
import { tieneCrecimiento } from "@/lib/auth/crecimiento";
import { nombreDelMes } from "@/lib/cierre-ritual/engine";
import { logger } from "@/lib/logger";
import { getActionPlan } from "@/modules/actions/services/actions-service";
import { getBaseSummary, getDisplayCurrency } from "@/modules/financial-base/services/base-service";
import { concentrationByAsset } from "@/modules/wealth/engine/portfolio-engine";
import { getDefenseFundsReport } from "@/modules/wealth/services/fund-sizing-service";
import { listHoldings } from "@/modules/wealth/services/holdings-service";
import { getPortfolioReport } from "@/modules/wealth/services/portfolio-service";

import { rutaV2, type LecturaDeLaRuta, type RutaV2 } from "./ruta-v2";

/** El plan espera hasta 8 s por fuente. Pasado esto, la pantalla queda sin la sección. */
const ESPERA_MS = 10_000;

async function contarAportes(): Promise<number> {
  const posiciones = await listHoldings();
  return posiciones.filter((h) => h.isRecurring && (h.monthlyContribution ?? 0) > 0).length;
}

/** El mismo reparto por activo que mira el aviso de concentración. `null` si no hay precios. */
async function leerPortafolio(): Promise<LecturaDeLaRuta["portafolio"]> {
  const { analytics } = await getPortfolioReport();
  if (analytics.totalPortfolioValue <= 0) return null;
  const partes = concentrationByAsset(analytics.holdingsWithPerformance);
  return { posiciones: partes.length, mayor: Math.max(0, ...partes.map((p) => p.pct)) };
}

async function leer(): Promise<RutaV2 | null> {
  const [plan, base, moneda, fondos, conCrecimiento] = await Promise.all([
    getActionPlan(),
    getBaseSummary(),
    getDisplayCurrency(),
    getDefenseFundsReport(),
    tieneCrecimiento(),
  ]);
  const { level } = plan.stage;
  const { estado, periodo } = base.indicadoresDe;
  return rutaV2({
    plan,
    base: {
      moneda,
      flujoLibre: base.indicators.freeCashflow,
      ingreso: base.indicators.incomeMonthly,
      mesCerrado: estado === "mes_cerrado" ? nombreDelMes(periodo.month) : null,
      incompleto: estado === "actual_incompleto",
    },
    fondos,
    posicionesConAporte: level === 4 ? await contarAportes() : null,
    portafolio: level === 5 ? await leerPortafolio() : null,
    conCrecimiento,
  });
}

export async function getRutaV2(): Promise<RutaV2 | null> {
  return withTimeout(
    leer().catch((err: unknown) => {
      logger.warn("ruta.no_disponible", { error: String(err) });
      return null;
    }),
    ESPERA_MS,
    null,
  );
}
