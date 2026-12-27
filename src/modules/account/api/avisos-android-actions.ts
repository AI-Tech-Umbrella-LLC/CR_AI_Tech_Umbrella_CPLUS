"use server";

/** Acciones de los avisos de pago de Android. La llave en claro viaja solo al emitirla. */
import { z } from "zod";

import { isSupabaseConfigured } from "@/lib/auth/session";
import { androidAvisosEnabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";
import {
  emitirLlaveAvisos,
  planIncluyeAvisos,
  revocarLlaveAvisos,
} from "@/modules/account/services/avisos-android-service";

export type LlaveAvisosResult =
  { ok: true; llave: string; llaveId: string } | { ok: false; motivo: "sin-plan" | "error" };

const detalle = (err: unknown) => ({ message: err instanceof Error ? err.message : "?" });

export async function emitirLlaveAvisosAction(): Promise<LlaveAvisosResult> {
  if (!isSupabaseConfigured() || !androidAvisosEnabled()) return { ok: false, motivo: "error" };
  try {
    if (!(await planIncluyeAvisos())) return { ok: false, motivo: "sin-plan" };
    const emitida = await emitirLlaveAvisos();
    revalidarRuta("/configuracion");
    return { ok: true, ...emitida };
  } catch (err) {
    logger.error("avisos-android: emitir fallido", detalle(err));
    return { ok: false, motivo: "error" };
  }
}

/** Sin mirar la bandera: revocar tiene que servir siempre. */
export async function revocarLlaveAvisosAction(llaveId: unknown): Promise<{ ok: boolean }> {
  const id = z.uuid().safeParse(llaveId);
  if (!id.success || !isSupabaseConfigured()) return { ok: false };
  try {
    await revocarLlaveAvisos(id.data);
    revalidarRuta("/configuracion");
    return { ok: true };
  } catch (err) {
    logger.error("avisos-android: revocar fallido", detalle(err));
    return { ok: false };
  }
}
