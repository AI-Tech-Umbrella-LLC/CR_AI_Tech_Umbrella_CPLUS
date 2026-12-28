import "server-only";

import { logger } from "@/lib/logger";
import type { RhythmSnapshot } from "@/lib/rhythm/actions";

/**
 * Estado en vivo del ritmo para el pop-up. Nunca lanza. Quien llama ya comprobó la sesión.
 *
 * `reanudacion` lo manda el pop-up SOLO cuando vuelve a consultar porque la persona regresó a la
 * app tras un rato fuera, con la superficie desde la que volvió. Lista blanca "m" | "web": otro
 * valor se ignora. La consulta de montaje va sin él, porque ese día ya lo registró el layout.
 */
export async function leerEstadoDelRitmo(
  userId: string,
  reanudacion?: string | null,
): Promise<RhythmSnapshot> {
  try {
    // Métrica: volver a la app cuenta como día activo, igual que abrirla. Va ANTES de la puerta de
    // in-app: quien apagó los avisos igual usó la app.
    if (reanudacion === "m" || reanudacion === "web") {
      await programarDiaActivoAlReanudar(userId, reanudacion);
    }

    // La misma puerta que respeta la campana: apagar los avisos in-app los apaga TODOS,
    // no solo los de la campana. Un pop-up que sobrevive al interruptor es un bug.
    const { getNotificationPrefs } = await import("@/lib/notifications/preferences");
    const prefs = await getNotificationPrefs(userId);
    if (!prefs.inApp) return { state: null, inApp: false };

    const { getRhythmState } = await import("@/lib/rhythm/rhythm-service");
    const state = await getRhythmState();

    // Métrica: qué aviso le tocó ver. Sale de la MISMA prioridad que usa el cliente para elegir
    // (`avisoElegido`), así que lo registrado es lo que se pintó. Con in-app apagado ya se volvió
    // arriba: no se mostró nada, no se registra nada. Best-effort y después de responder.
    const { avisoElegido, avisosDisponibles } = await import("@/lib/rhythm/nudge-copy");
    const aviso = avisoElegido(avisosDisponibles(state));
    if (aviso) {
      const { programarEventoDeSesion } = await import("@/lib/product-events");
      programarEventoDeSesion({ kind: "aviso_mostrado", aviso });
    }
    return { state, inApp: true };
  } catch (err) {
    logger.warn("leerEstadoDelRitmo fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { state: null, inApp: true };
  }
}

/**
 * `dia_activo` de una reanudación, con la misma regla que el layout de /m: sin plan («ninguno») no
 * cuenta, y si el plan no se puede leer se registra. La lectura también es la de /m,
 * `readEffectivePlan`. El layout web usa `getEffectivePlan`, que ante un fallo cae a «ninguno»: con
 * el plan ilegible, abrir la web no cuenta y volver a ella sí. Best-effort: un fallo acá no cambia
 * lo que devuelve la acción.
 */
async function programarDiaActivoAlReanudar(
  userId: string,
  superficie: "m" | "web",
): Promise<void> {
  try {
    const { readEffectivePlan } = await import("@/lib/auth/effective-plan");
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const plan = await readEffectivePlan(await createSupabaseServerClient(), userId);
    if (plan === "ninguno") return;
    const { programarEventoDeSesion } = await import("@/lib/product-events");
    programarEventoDeSesion({ kind: "dia_activo", superficie });
  } catch {
    // Sin evento.
  }
}
