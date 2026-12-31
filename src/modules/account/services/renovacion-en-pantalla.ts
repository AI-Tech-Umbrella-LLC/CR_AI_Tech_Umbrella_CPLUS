import "server-only";

/**
 * El estado que cuenta `/suscripcion`. Es el de `getEstadoSuscripcion`, salvo para quien tiene la
 * suscripción de la tienda activa y todavía conserva la de Stripe: ahí la fecha, el cambio y el
 * canal son los de `renovacion-que-cobra.ts`.
 *
 * Solo para mostrar. Lo que se puede hacer (elegir plan, deshacer) se decide con el estado original.
 */
import { aIso } from "@/lib/billing/stripe";
import {
  leerRenovacion,
  leerSuscripcionStripe,
} from "@/modules/account/services/subscription-detail";
import type { EstadoSuscripcion } from "@/modules/account/services/subscription-service";

export async function estadoEnPantalla(e: EstadoSuscripcion): Promise<EstadoSuscripcion> {
  if (e.origen !== "store" || !e.tienda) return e;
  const r = await leerRenovacion({
    plan: e.plan,
    plan_pending: e.planPendiente,
    plan_effective_at: e.cambiaEl,
    stripe_subscription_id: e.stripeSubscriptionId ?? null,
    store_subscription_active: true,
    store_product_id: e.tienda.productoId ?? null,
    store_product_pending: e.tienda.productoPendiente ?? null,
    store_period_end: e.tienda.finDePeriodo,
  });
  const sinFecha = { ...e.tienda, finDePeriodo: null };
  switch (r.manda) {
    case "tienda":
      return r.pendiente === e.planPendiente ? e : { ...e, planPendiente: null, cambiaEl: null };
    case "nadie":
      return { ...e, tienda: sinFecha, planPendiente: null, cambiaEl: null };
    case "cambio":
      return { ...e, tienda: sinFecha, planPendiente: r.a, cambiaEl: r.cuando };
    case "stripe": {
      // Ya se leyó en este request: `leerSuscripcionStripe` está en caché.
      const sub = await leerSuscripcionStripe(e.stripeSubscriptionId!);
      return {
        ...e,
        origen: "stripe",
        tienda: null,
        planPendiente: r.pendiente,
        cambiaEl: r.pendiente ? e.cambiaEl : null,
        finDePeriodo: aIso(sub?.items?.data?.[0]?.current_period_end),
      };
    }
  }
}
