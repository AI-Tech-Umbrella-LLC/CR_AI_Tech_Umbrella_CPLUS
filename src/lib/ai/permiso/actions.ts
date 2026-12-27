"use server";

/** Lo que la pantalla del permiso y el interruptor de Configuración hacen contra el servidor. */
import { logger } from "@/lib/logger";
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";

import { miPermisoIA, registrarDecisionIA } from "./servicio";
import {
  DECISIONES_IA,
  PERMISO_IA_VERSION,
  type DecisionIA,
  type EstadoPermisoIA,
} from "./version";

export async function estadoPermisoIAAction(): Promise<EstadoPermisoIA> {
  return (await miPermisoIA()).estado;
}

/**
 * Guarda la decisión. `version` es la del texto que la persona tuvo a la vista: si la app cambió
 * con la pestaña abierta, permitir lo viejo no vale por lo nuevo. Retirar vale siempre.
 */
export async function decidirPermisoIAAction(
  decision: DecisionIA,
  version: string,
): Promise<{ ok: boolean; message?: string }> {
  if (!DECISIONES_IA.includes(decision)) return { ok: false, message: "Decisión inválida." };
  if (decision === "permitido" && version !== PERMISO_IA_VERSION)
    return { ok: false, message: "Este texto cambió. Recargá la pantalla y volvé a leerlo." };
  try {
    await registrarDecisionIA(decision);
  } catch (e) {
    logger.error("permiso-ia: no se pudo guardar la decisión", {
      decision,
      cause: e instanceof Error ? e.message : "?",
    });
    return { ok: false, message: "No pudimos guardar tu decisión. Probá de nuevo." };
  }
  revalidarRuta("/configuracion");
  return { ok: true };
}
