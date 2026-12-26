import type Stripe from "stripe";

import { aIso } from "@/lib/billing/stripe";

/**
 * ¿La suscripción de Stripe tiene una baja programada, y para cuándo? `null` si no la tiene.
 *
 * Es el único lugar que mira estos campos, porque el portal la guarda distinto según el modo de
 * cobro (docs.stripe.com/billing/subscriptions/billing-mode/compare):
 *  · flexible: `cancel_at` con la fecha y `cancel_at_period_end` en FALSE;
 *  · clásico: `cancel_at_period_end` en true, y termina con el período.
 * Al reactivar, los dos vuelven a su valor vacío.
 *
 * `cuando` es null solo si Stripe no mandó el fin del período: la baja existe igual.
 */
export function bajaProgramada(
  sub: Pick<Stripe.Subscription, "cancel_at" | "cancel_at_period_end" | "items">,
): { cuando: string | null } | null {
  if (sub.cancel_at) return { cuando: aIso(sub.cancel_at) };
  // En esta versión de la API el fin de período vive en el item, no en la suscripción.
  if (sub.cancel_at_period_end) return { cuando: aIso(sub.items?.data?.[0]?.current_period_end) };
  return null;
}
