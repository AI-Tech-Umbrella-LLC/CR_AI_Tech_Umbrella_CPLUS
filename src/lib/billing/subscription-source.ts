/**
 * ¿Por dónde paga esta cuenta? Puro, sin IO.
 *
 * La tienda gana sobre Stripe: si hay una suscripción viva en App Store / Google Play, ésa es
 * la que se gestiona (y la que no se puede cancelar desde la web). Stripe cuenta solo si hay
 * suscripción y un plan pagado; un `stripe_subscription_id` de una suscripción ya muerta queda
 * en la fila con `plan = 'ninguno'` y no dice nada.
 */
import type { Plan } from "@/lib/plan";

export type OrigenSuscripcion = "stripe" | "store" | "ninguna";

export function origenDeSuscripcion(p: {
  plan: Plan | string | null | undefined;
  store_subscription_active?: boolean | null;
  stripe_subscription_id?: string | null;
}): OrigenSuscripcion {
  if (p.store_subscription_active === true) return "store";
  if (p.stripe_subscription_id && p.plan && p.plan !== "ninguno") return "stripe";
  return "ninguna";
}

/**
 * ¿El cambio pendiente lo pidió la tienda? Una baja o bajada de la tienda se programa para el fin
 * de lo que se pagó ahí (`store_period_end`), así que las dos fechas coinciden; una de Stripe va
 * con la suya. Un minuto de holgura por el redondeo.
 */
export function pendienteEsDeLaTienda(p: {
  store_subscription_active?: boolean | null;
  store_period_end?: string | null;
  plan_effective_at?: string | null;
}): boolean {
  if (p.store_subscription_active !== true || !p.store_period_end || !p.plan_effective_at)
    return false;
  return Math.abs(Date.parse(p.plan_effective_at) - Date.parse(p.store_period_end)) <= 60_000;
}
