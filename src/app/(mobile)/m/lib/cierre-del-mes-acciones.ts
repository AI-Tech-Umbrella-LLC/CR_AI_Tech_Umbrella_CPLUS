"use server";

/**
 * Las dos llamadas de la hoja «Cerrá tu mes». Ninguna escribe datos de la persona: una lee el
 * ritual con su sesión y la otra anota, sin contenido, que lo terminó. Nunca lanzan.
 *
 * Con la bandera apagada no consultan nada: la acción existe en el servidor aunque nadie la llame.
 */
import type { RitualDeCierre } from "@/lib/cierre-ritual/engine";
import { ritualCierreEnabled } from "@/lib/flags";
import { logger } from "@/lib/logger";

/** El ritual de hoy. `ok: false` si no se pudo leer o si hoy no es día de cierre. */
export async function cargarRitualDeCierre(): Promise<
  { ok: true; ritual: RitualDeCierre } | { ok: false }
> {
  if (!ritualCierreEnabled()) return { ok: false };
  try {
    const { requireUser } = await import("@/lib/auth/session");
    await requireUser();
    const { getRitualDeCierre } = await import("./cierre-del-mes-datos");
    const ritual = await getRitualDeCierre();
    return ritual ? { ok: true, ritual } : { ok: false };
  } catch (err) {
    logger.warn("cargarRitualDeCierre fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false };
  }
}

/** La persona llegó al último paso. Best-effort: si no se registra, no pasa nada. */
export async function terminarRitualDeCierre(): Promise<void> {
  if (!ritualCierreEnabled()) return;
  try {
    const { programarEventoDeSesion } = await import("@/lib/product-events");
    programarEventoDeSesion({ kind: "cierre_terminado" });
  } catch {
    // Sin evento.
  }
}
