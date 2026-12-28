import "server-only";

/**
 * Período y fecha de renovación de la suscripción PROPIA, para Ajustes web y /m/perfil.
 *
 * Tienda: sale del perfil (`store_product_id`, `store_period_end`), que escribe el webhook de
 * RevenueCat. Stripe: se lee la suscripción en vivo; no hay columna con el período y no se
 * agrega una (el webhook no cambia). Con las dos, qué se anuncia lo decide
 * `renovacion-que-cobra.ts`. Todo es best-effort: si algo falla devuelve null y la
 * pantalla muestra solo el plan.
 */
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import type { Plan } from "@/lib/plan";
import {
  aIso,
  getStripe,
  periodoDeSuscripcion,
  planDeSuscripcion,
  suscripcionDaAcceso,
} from "@/lib/billing/stripe";
import { bajaProgramada } from "@/lib/billing/baja-programada";
import {
  hayQueLeerStripe,
  renovacionQueCobra,
  type FilaDeCobro,
  type Renovacion,
} from "@/lib/billing/renovacion-que-cobra";
import { origenDeSuscripcion } from "@/lib/billing/subscription-source";
import {
  detalleDeStripe,
  detalleDeTienda,
  fuenteDelDetalle,
  type DetalleSuscripcion,
} from "@/lib/billing/subscription-detail-rules";

export type { DetalleSuscripcion } from "@/lib/billing/subscription-detail-rules";

/** Una lectura de Stripe por request, aunque la pidan varios componentes. */
export const leerSuscripcionStripe = cache(async (id: string) => {
  const stripe = getStripe();
  if (!stripe) return null;
  // Con el límite de la librería (80 s y dos reintentos), un Stripe lento dejaría la página sin abrir.
  return stripe.subscriptions.retrieve(id, {}, { timeout: 5_000, maxNetworkRetries: 0 });
});

/** Qué renovación anunciar con la tienda activa. Lee Stripe solo si hace falta. */
export async function leerRenovacion(fila: FilaDeCobro): Promise<Renovacion> {
  if (!hayQueLeerStripe(fila)) return renovacionQueCobra(fila, null);
  const sub = await leerSuscripcionStripe(fila.stripe_subscription_id!).catch((err: unknown) => {
    logger.warn("renovación: no se pudo leer Stripe", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  });
  if (!sub) return renovacionQueCobra(fila, null);
  return renovacionQueCobra(
    fila,
    suscripcionDaAcceso(sub.status)
      ? { viva: true, plan: planDeSuscripcion(sub), baja: bajaProgramada(sub) }
      : { viva: false },
  );
}

async function detalleStripe(
  subscriptionId: string,
  plan: Plan,
  planPendiente: Plan | null,
): Promise<DetalleSuscripcion | null> {
  const sub = await leerSuscripcionStripe(subscriptionId);
  // Una que ya terminó no se renueva, aunque su aviso no haya llegado.
  if (!sub || !suscripcionDaAcceso(sub.status)) return null;
  const baja = bajaProgramada(sub);
  return detalleDeStripe({
    plan,
    plan_pending: planPendiente,
    periodo: periodoDeSuscripcion(sub),
    // Con una baja programada, la fecha es la de la baja. Sin ella, el fin del período (que en
    // esta versión de la API vive en el item, no en la suscripción).
    finDePeriodo: baja ? baja.cuando : aIso(sub.items?.data?.[0]?.current_period_end),
    cancelaAlFinal: baja !== null,
  });
}

/**
 * El detalle de la suscripción de quien tiene la sesión, o null si no hay nada que mostrar.
 * `plan` (el propio) y `planEfectivo` son los de `getAccountInfo`, que la pantalla ya leyó.
 */
export async function getDetalleSuscripcion({
  plan,
  planEfectivo,
}: {
  plan: Plan;
  planEfectivo: Plan;
}): Promise<DetalleSuscripcion | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const user = await getUser();
    if (!user) return null;
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("profiles")
      .select(
        "plan_pending, plan_effective_at, stripe_subscription_id, store_subscription_active, store_product_id, store_product_pending, store_period_end",
      )
      .eq("id", user.id)
      .maybeSingle();
    if (!data) return null;

    const origen = origenDeSuscripcion({ ...data, plan });
    const fuente = fuenteDelDetalle({ origen, plan, planEfectivo });
    const planPendiente = (data.plan_pending ?? null) as Plan | null;
    if (fuente === "store") {
      const r = await leerRenovacion({ ...data, plan, plan_pending: planPendiente });
      if (r.manda === "nadie") return null;
      if (r.manda === "tienda") {
        return detalleDeTienda({
          plan,
          store_product_id: data.store_product_id,
          store_period_end: data.store_period_end,
          plan_pending: r.pendiente,
        });
      }
      if (r.manda === "cambio") {
        // El plan de hoy es el de Stripe, así que el período también.
        const sub = await leerSuscripcionStripe(data.stripe_subscription_id!);
        const periodo = sub && periodoDeSuscripcion(sub);
        return periodo
          ? { origen: "store", periodo, renuevaEl: r.cuando, alVencer: { tipo: "cambia", a: r.a } }
          : null;
      }
      return await detalleStripe(data.stripe_subscription_id!, plan, r.pendiente);
    }
    if (fuente === "stripe" && data.stripe_subscription_id) {
      return await detalleStripe(data.stripe_subscription_id, plan, planPendiente);
    }
    return null;
  } catch (err) {
    logger.warn("detalle de suscripción no disponible", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
}
