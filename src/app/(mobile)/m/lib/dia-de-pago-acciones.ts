"use server";

/**
 * Día de pago (H-08): las dos LECTURAS que la hoja pide al abrirse y al reintentar. No escriben
 * nada: los aportes se guardan con `addGoalContributionAction`, la acción de siempre.
 *
 * Con la bandera apagada no consultan nada, aunque alguien las llame a mano.
 */
import { requireUser } from "@/lib/auth/session";
import type { AporteHecho } from "@/lib/dia-de-pago/reparto";
import { diaDePagoEnabled } from "@/lib/flags";
import { logger } from "@/lib/logger";

import type { DatosDelReparto } from "./dia-de-pago-datos";

/** `null` si no se pudo leer: la hoja lo dice y ofrece reintentar. */
export async function getDatosDelRepartoAction(): Promise<DatosDelReparto | null> {
  if (!diaDePagoEnabled()) return null;
  try {
    await requireUser();
    const { getDatosDelReparto } = await import("./dia-de-pago-datos");
    return await getDatosDelReparto();
  } catch (err) {
    logger.warn("getDatosDelReparto fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
}

/**
 * Los aportes por fondo o meta en el mes de `fecha` (la que llevan los aportes que se mandaron), para
 * saber si uno sin respuesta quedó guardado. `null` si no se pudo leer: entonces no se reintenta.
 */
export async function getAportesDelMesAction(
  fecha: unknown,
): Promise<[string, AporteHecho[]][] | null> {
  if (!diaDePagoEnabled()) return null;
  if (typeof fecha !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(fecha)) return null;
  try {
    await requireUser();
    const { getAportesDelMes } = await import("./dia-de-pago-datos");
    return [...(await getAportesDelMes(fecha))];
  } catch (err) {
    logger.warn("getAportesDelMes fallido", { message: err instanceof Error ? err.message : "?" });
    return null;
  }
}
