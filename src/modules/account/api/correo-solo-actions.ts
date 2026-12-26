"use server";

/** Interruptor de «Correos del banco» (Configuración web y /m perfil). */
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";
import { setCorreoRegistraSolo } from "@/modules/account/services/correo-solo-service";

const MSG_ERROR = "No pudimos guardar el cambio. Probá de nuevo.";

export async function setCorreoRegistraSoloAction(
  on: unknown,
): Promise<{ ok: boolean; message?: string }> {
  const parsed = z.boolean().safeParse(on);
  if (!parsed.success || !isSupabaseConfigured()) return { ok: false, message: MSG_ERROR };
  try {
    await setCorreoRegistraSolo(parsed.data);
    revalidarRuta("/configuracion");
    return { ok: true };
  } catch (err) {
    logger.error("correo: guardar el registro automático falló", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: MSG_ERROR };
  }
}
