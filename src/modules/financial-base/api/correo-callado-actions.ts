"use server";

import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/auth/session";
import { CR_BANKS } from "@/lib/ingestion/sources/common";
import { logger } from "@/lib/logger";
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";
import { cerrarBancoCallado } from "@/modules/financial-base/services/correo-callado-service";

const bancoSchema = z.string().refine((c) => CR_BANKS.some((b) => b.code === c));

/** «Cerrar» en «Puede que el correo de tu banco no esté llegando». */
export async function cerrarCorreoCalladoAction(banco: unknown): Promise<{ ok: boolean }> {
  const parsed = bancoSchema.safeParse(banco);
  if (!parsed.success || !isSupabaseConfigured()) return { ok: false };
  try {
    await cerrarBancoCallado(parsed.data);
    revalidarRuta("/transacciones");
    return { ok: true };
  } catch (err) {
    logger.error("cerrarCorreoCallado fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false };
  }
}
