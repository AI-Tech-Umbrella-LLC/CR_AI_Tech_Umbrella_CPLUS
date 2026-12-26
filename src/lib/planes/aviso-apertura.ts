import "server-only";

/**
 * «Avisame cuando abra»: quién pidió un correo para el día en que se abran las suscripciones.
 *
 * Se guarda en `product_events` (`apertura_pedida`), sin tabla nueva. A diferencia de una métrica,
 * acá el fallo SÍ se dice: a la persona se le promete un correo, y no se puede prometer lo que no
 * quedó guardado. Cómo sacar la lista: docs/metricas-de-producto.md.
 */
import { filaDeEvento } from "@/lib/product-events";
import { logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** ¿Ya lo pidió? Con la sesión de la persona (RLS). Si no se puede leer, `false`: puede repetirlo. */
export async function yaPidioLaApertura(userId: string): Promise<boolean> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("product_events")
      .select("id")
      .eq("user_id", userId)
      .eq("name", "apertura_pedida")
      .limit(1)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

/** Guarda el pedido. `true` solo si quedó guardado (o ya lo estaba). */
export async function guardarPedidoDeApertura(userId: string, dia: string): Promise<boolean> {
  try {
    const { error } = await createServiceRoleClient()
      .from("product_events")
      .insert(filaDeEvento(userId, dia, { kind: "apertura_pedida" }));
    // 23505: ya lo había pedido hoy.
    if (error && error.code !== "23505") throw new Error(error.message);
    return true;
  } catch (e) {
    logger.error("no se pudo guardar el pedido de aviso de apertura", {
      message: e instanceof Error ? e.message : "?",
    });
    return false;
  }
}
