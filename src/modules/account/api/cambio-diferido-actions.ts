"use server";

/**
 * Anota un cambio de producto DIFERIDO que la app acaba de pedirle a la tienda.
 *
 * RevenueCat no entrega el PRODUCT_CHANGE de un reemplazo DEFERRED de Google Play: lo marca
 * como «historical change» y el webhook nunca se entera (evento 8207c272… en sandbox). Sin
 * esto, `store_product_pending` y `plan_pending` quedan vacíos: /m/perfil/plan deja pedir un
 * segundo cambio que Play rechaza, y la cuenta no dice «Cambia a …».
 *
 * La app llama acá cuando la compra con DEFERRED vuelve bien. Escribe lo mismo que el webhook
 * escribiría con el PRODUCT_CHANGE, y la compra o renovación que confirma el cambio lo promueve
 * igual que siempre. Usa service-role como el webhook: el trigger protect_profile_store_billing
 * no deja a la sesión tocar las columnas de tienda. Por eso valida todo antes de escribir; lo
 * peor que alguien puede hacer llamándola a mano es programarse su propia bajada.
 *
 * Idempotente: repetirla con el mismo producto escribe los mismos valores.
 */
import { getUser } from "@/lib/auth/session";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logger } from "@/lib/logger";
import { isDowngrade, type Plan } from "@/lib/plan";
import { cambioDiferido, productoDeTienda } from "@/lib/billing/store-products";
import { planConLoDeStripe } from "@/modules/account/services/store-fulfillment";
import {
  getEstadoSuscripcion,
  programarBajada,
} from "@/modules/account/services/subscription-service";

export async function registrarCambioDiferido(productoNuevo: string): Promise<{ ok: boolean }> {
  const user = await getUser();
  if (!user) {
    logger.warn("cambio diferido: sin sesión");
    return { ok: false };
  }

  const estado = await getEstadoSuscripcion(user.id);
  if (estado.origen !== "store") {
    logger.warn("cambio diferido: el plan no viene de la tienda", { origen: estado.origen });
    return { ok: false };
  }
  const nuevo = productoDeTienda(productoNuevo);
  if (!nuevo) {
    logger.warn("cambio diferido: producto desconocido", { producto: productoNuevo });
    return { ok: false };
  }

  const db = createServiceRoleClient();
  const { data } = await db
    .from("profiles")
    .select("store_product_id")
    .eq("id", user.id)
    .maybeSingle();
  const actual = (data?.store_product_id as string | null | undefined) ?? null;
  if (!cambioDiferido(actual, productoNuevo)) {
    logger.warn("cambio diferido: el cambio no es diferido", {
      actual,
      producto: productoNuevo,
    });
    return { ok: false };
  }

  // Bajar de plan, además, se programa para cuando vence lo pagado: lo cobra la tienda recién
  // al renovar, igual que en el webhook. El mismo plan con otro período no toca el plan. Va
  // primero: si no hay fecha de fin, no se anota nada.
  // Si además paga por la web, ese día queda el mayor de los dos.
  let queda: Plan | null = nuevo.plan;
  if (estado.stripeSubscriptionId) {
    // Sin saber qué paga por la web no se programa la bajada; el cambio se anota igual, y el plan lo
    // resuelve la renovación de la tienda.
    queda = await planConLoDeStripe(user.id, nuevo.plan).catch((err: unknown) => {
      logger.warn("cambio diferido: no se pudo leer Stripe", {
        message: err instanceof Error ? err.message : "?",
      });
      return null;
    });
  }
  if (queda && isDowngrade(estado.plan, queda)) {
    // Solo el fin del período de la tienda. Sin él no se programa: `programarBajada` caería a
    // las fechas de Stripe (`period_end`, `trial_ends_at`), que no saben cuándo vence lo pagado
    // en la tienda.
    const fin = estado.tienda?.finDePeriodo ?? null;
    if (!fin) {
      logger.warn("cambio diferido: bajada sin fin de período de la tienda", { a: queda });
      return { ok: false };
    }
    const r = await programarBajada(user.id, queda, fin);
    if (!r.ok) {
      logger.warn("cambio diferido: no se pudo programar la bajada", { a: queda });
      return { ok: false };
    }
  }

  const { error } = await db
    .from("profiles")
    .update({ store_product_pending: productoNuevo })
    .eq("id", user.id);
  if (error) {
    logger.error("cambio diferido: no se pudo anotar", { message: error.message });
    return { ok: false };
  }
  logger.info("cambio diferido anotado", { producto: productoNuevo });
  return { ok: true };
}
