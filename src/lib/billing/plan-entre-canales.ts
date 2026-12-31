/**
 * Quien paga a la vez por la web (Stripe) y en la tienda tiene el plan MAYOR de los dos que está
 * pagando; cuando una termina, el de la que sigue (David, 27-dic-2026). Puro, sin IO: lo usan los
 * dos webhooks y el cron de cambios vencidos.
 */
import type Stripe from "stripe";

import { planDeProducto } from "@/lib/billing/store-products";
import { planDeSuscripcion } from "@/lib/billing/stripe";
import { pendienteEsDeLaTienda } from "@/lib/billing/subscription-source";
import { can, isDowngrade, type Plan } from "@/lib/plan";

/** El mayor de los dos. `otro` es null si ese canal no da un plan nuestro. */
export function planMayor(plan: Plan, otro: Plan | null | undefined): Plan {
  return otro && isDowngrade(otro, plan) ? otro : plan;
}

/**
 * El plan de la cuenta, o el de la tienda si es mayor y entra ya, sin esperar una renovación.
 *
 * Los planes viejos Esencial+ y Pro+ van por encima de Essential y Essential+, y no traen hogar. Uno
 * de esos no entra de golpe sobre uno con hogar: sacar a la familia no se deshace solo.
 */
export function subirAlDeLaTienda(plan: Plan, tienda: Plan | null | undefined): Plan {
  const mayor = planMayor(plan, tienda);
  return can(plan, "household") && !can(mayor, "household") ? plan : mayor;
}

/**
 * El plan que está PAGADO en Stripe hoy, que no siempre es el del precio: con una bajada pedida, el
 * precio ya es el menor y lo pagado es el plan de la cuenta hasta que vence el período. La bajada es
 * de Stripe si su fecha es el fin de ese período; una pedida en la tienda lleva la suya.
 *
 * Límite: si la bajada se pidió con la tienda dando un plan igual o mayor, la fila no guarda cuál era
 * el pagado, y se cuenta el del precio.
 *
 * null si el precio no es de un plan nuestro.
 */
export function planPagadoEnStripe(
  sub: Pick<Stripe.Subscription, "items" | "metadata">,
  cuenta: {
    plan: Plan;
    plan_pending: Plan | null;
    plan_effective_at: string | null;
    store_subscription_active: boolean;
    store_product_id: string | null;
    store_period_end: string | null;
  },
): Plan | null {
  // Un plan mayor que el de la tienda no sale de ahí: lo paga Stripe.
  const deTienda = planDeProducto(cuenta.store_product_id);
  if (cuenta.store_subscription_active && deTienda && isDowngrade(cuenta.plan, deTienda))
    return cuenta.plan;
  const delPrecio = planDeSuscripcion(sub as Stripe.Subscription);
  if (!delPrecio || cuenta.plan_pending !== delPrecio || !cuenta.plan_effective_at)
    return delPrecio;
  const fin = sub.items?.data?.[0]?.current_period_end;
  const esDeStripe =
    fin != null &&
    Math.abs(Date.parse(cuenta.plan_effective_at) - fin * 1000) <= 60_000 &&
    !pendienteEsDeLaTienda(cuenta);
  return esDeStripe ? cuenta.plan : delPrecio;
}
