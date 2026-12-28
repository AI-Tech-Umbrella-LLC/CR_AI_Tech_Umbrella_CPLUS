import "server-only";

/**
 * Las insignias de la barra (doc 22, M6 · paso 16 · PR 2, H-3): cuántas acciones pendientes hay
 * en Hoy, cuántos movimientos esperan revisión en Flujo y cuántas metas necesitan más aporte en
 * Planes.
 *
 * La barra las pide DESPUÉS de pintar la pantalla, por GET /api/insignias y con una memoria de un
 * minuto (`insignias.ts`): así ninguna navegación espera estos tres cálculos. Cada número se calcula
 * aparte y, si uno falla, ese vuelve `null` y su insignia no se muestra; la barra se ve igual que
 * siempre.
 *
 * Los números salen de las mismas funciones que las pantallas (`accionesDeHoy`, el «Por revisar»
 * de Transacciones y las metas atrasadas de Planes · Metas): la insignia y la pantalla no pueden
 * contar distinto.
 */
import { formatMoney } from "@/lib/format";
import { getActionPlan } from "@/modules/actions";
import {
  listMisPagosSinMonto,
  listMyPendingProposals,
} from "@/modules/financial-base/services/ingest-proposals-view";

import { accionesDeHoy } from "./hoy-acciones-v2";
import type { Insignias } from "./insignias";
import { getPlanesMetasV2 } from "./planes-metas-datos";

/** Quien llama ya comprobó la sesión. */
export async function leerInsignias(): Promise<Insignias> {
  const [acciones, porRevisar, metasRiesgo] = await Promise.all([
    getActionPlan()
      .then((plan) => accionesDeHoy(plan).length)
      .catch(() => null),
    Promise.all([listMyPendingProposals(), listMisPagosSinMonto()])
      .then(([propuestas, sinMonto]) => propuestas.length + sinMonto.length)
      .catch(() => null),
    getPlanesMetasV2((moneda) => (n) => formatMoney(n, moneda, 0))
      .then((d) => d.vm.atrasadas)
      .catch(() => null),
  ]);
  return { acciones, porRevisar, metasRiesgo };
}
