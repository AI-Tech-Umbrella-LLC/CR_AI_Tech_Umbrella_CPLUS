import "server-only";

/**
 * ¿Quien tiene la sesión paga a la vez por la web y en la tienda? Devuelve las dos solo si Stripe y
 * RevenueCat confirman, en vivo, que las dos se renuevan. Con una baja, un cobro que falla o
 * alguien que no contesta, `null`: la pantalla queda como siempre.
 *
 * `plan` es el propio, el que la pantalla ya leyó.
 *
 * Sin las dos anotadas en la cuenta no se consulta a nadie: ni a Stripe ni a RevenueCat.
 */
import { cache } from "react";

import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { bajaProgramada } from "@/lib/billing/baja-programada";
import type { DosSuscripciones } from "@/lib/billing/dos-suscripciones";
import { renovacionEnLaTienda } from "@/lib/billing/revenuecat";
import { planDeProducto } from "@/lib/billing/store-products";
import { planDeSuscripcion } from "@/lib/billing/stripe";
import { pendienteEsDeLaTienda } from "@/lib/billing/subscription-source";
import { logger } from "@/lib/logger";
import { isPaidPlan, type Plan } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { leerSuscripcionStripe } from "@/modules/account/services/subscription-detail";

export const getDosSuscripciones = cache(async (plan: Plan): Promise<DosSuscripciones | null> => {
  if (!isSupabaseConfigured()) return null;
  try {
    const user = await getUser();
    if (!user) return null;
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("profiles")
      .select(
        "plan_pending, plan_effective_at, stripe_subscription_id, store_subscription_active, store_platform, store_product_id, store_period_end, revenuecat_app_user_id",
      )
      .eq("id", user.id)
      .maybeSingle();
    if (!data?.store_subscription_active || !data.stripe_subscription_id) return null;
    // Lo pendiente es quedarse sin plan: una de las dos ya se canceló.
    if (data.plan_pending === "ninguno") return null;
    const tienda = planDeProducto(data.store_product_id);
    const plataforma = data.store_platform;
    if (!tienda || !plataforma || !data.revenuecat_app_user_id) return null;

    const sub = await leerSuscripcionStripe(data.stripe_subscription_id);
    if (!sub || (sub.status !== "active" && sub.status !== "trialing")) return null;
    if (bajaProgramada(sub) || sub.pause_collection) return null;
    // Con una bajada pedida en Stripe, el precio ya es el del plan que sigue; el pagado es el de hoy.
    // Una pedida en la tienda no dice nada de lo que se paga por la web.
    const enStripe = planDeSuscripcion(sub);
    const bajaDePlan = enStripe === data.plan_pending && !pendienteEsDeLaTienda(data);
    const web = enStripe && bajaDePlan ? plan : enStripe;
    if (!web || !isPaidPlan(web)) return null;

    const enLaTienda = await renovacionEnLaTienda({
      appUserId: data.revenuecat_app_user_id,
      plataforma,
      plan: tienda,
    });
    if (!enLaTienda) return null;
    const enPrueba = sub.status === "trialing" || enLaTienda.enPrueba;
    return { web, tienda, plataforma, enPrueba };
  } catch (err) {
    logger.warn("dos suscripciones: no se pudo confirmar", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
});
