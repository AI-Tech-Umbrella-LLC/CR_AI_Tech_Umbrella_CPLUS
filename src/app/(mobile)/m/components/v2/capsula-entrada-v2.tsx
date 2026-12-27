import "server-only";

import type { ReactNode } from "react";

import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import {
  elegirCapsula,
  hayCandidata,
  type ContextoDeCapsula,
  type HistoriaDeCapsulas,
} from "@/lib/capsulas/motor";
import { logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { userToday } from "@/lib/time/user-time";

import { CapsulaPerezosa } from "./capsula-perezosa";

/** Lo que la persona ya vio, abrió o descartó. RLS deja leer solo lo propio. */
async function leerHistoria(userId: string): Promise<HistoriaDeCapsulas> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("product_events")
    .select("name, props, local_day")
    .eq("user_id", userId)
    .in("name", ["capsula_vista", "capsula_respondida"]);
  if (error) throw new Error(error.message);
  return data.map((e) => ({
    capsula: String((e.props as { capsula?: unknown } | null)?.capsula ?? ""),
    dia: e.local_day,
    que: e.name === "capsula_vista" ? "vista" : "respondida",
  }));
}

/**
 * El chip de la cápsula que toca hoy en esta pantalla, o nada. Va aparte de cada página para que
 * esta lo importe solo con `NEXT_PUBLIC_CAPSULAS` encendida. Si no se sabe qué vio la persona, no se
 * ofrece nada: repetirle una que ya descartó es peor que no mostrarla.
 */
export async function capsulaDe(
  contexto: ContextoDeCapsula,
  /** La clase del botón en una pantalla que no es del kit v2. */
  clase?: string,
): Promise<ReactNode> {
  try {
    const hoyISO = await userToday();
    if (!isSupabaseConfigured() || !hayCandidata(contexto, hoyISO)) return null;
    const user = await getUser();
    if (!user) return null;
    const capsula = elegirCapsula(contexto, await leerHistoria(user.id), hoyISO);
    return capsula ? <CapsulaPerezosa capsula={capsula} clase={clase} /> : null;
  } catch (err) {
    logger.warn("capsulaDe fallido", { message: err instanceof Error ? err.message : "?" });
    return null;
  }
}
