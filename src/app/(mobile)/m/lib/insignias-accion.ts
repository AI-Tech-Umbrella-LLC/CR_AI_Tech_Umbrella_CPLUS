"use server";

/**
 * Las insignias de la barra (doc 22, M6 · paso 16 · PR 2, H-3): cuántas acciones pendientes hay
 * en Hoy, cuántos movimientos esperan revisión en Flujo y cuántas metas necesitan más aporte en
 * Planes.
 *
 * La barra las pide DESPUÉS de pintar la pantalla, con una memoria de un minuto (`barra-inferior-
 * movil.tsx`): así ninguna navegación espera estos tres cálculos. Cada número se calcula aparte y,
 * si uno falla, ese vuelve `null` y su insignia no se muestra; la barra se ve igual que siempre.
 *
 * Los números salen de las mismas funciones que las pantallas (`accionesDeHoy`, el «Por revisar»
 * de Transacciones y las metas atrasadas de Planes · Metas): la insignia y la pantalla no pueden
 * contar distinto.
 */
import { getUser } from "@/lib/auth/session";
import { formatMoney } from "@/lib/format";
import { getActionPlan } from "@/modules/actions";
import {
  listMisPagosSinMonto,
  listMyPendingProposals,
} from "@/modules/financial-base/services/ingest-proposals-view";

import { accionesDeHoy } from "./hoy-acciones-v2";
import { getPlanesMetasV2 } from "./planes-metas-datos";

export type Insignias = {
  acciones: number | null;
  porRevisar: number | null;
  metasRiesgo: number | null;
};

const SIN_INSIGNIAS: Insignias = { acciones: null, porRevisar: null, metasRiesgo: null };

export async function contarInsignias(): Promise<Insignias> {
  const user = await getUser().catch(() => null);
  if (!user) return SIN_INSIGNIAS;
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
