/**
 * Aviso de suscripción de tienda al borrar la cuenta (Apple 5.1.1(v)). Puro, sin IO.
 *
 * Una suscripción de App Store o Google Play la cobra la tienda, no nosotros: borrar la cuenta
 * corta Stripe (`account-deletion-service.ts`) pero no puede tocar la de la tienda. Apple exige
 * decírselo a la persona antes de borrar, con un camino a la gestión de suscripciones.
 *
 * El aviso NO bloquea el borrado: solo informa.
 */
import { origenDeSuscripcion } from "./subscription-source";
import type { Plan } from "@/lib/plan";

export type Tienda = "ios" | "android";

/** Las páginas de suscripciones de cada tienda, por si RevenueCat no da `managementURL`. */
export const GESTION_TIENDA: Record<Tienda, string> = {
  ios: "https://apps.apple.com/account/subscriptions",
  android: "https://play.google.com/store/account/subscriptions?package=com.compoundascend.cartera",
};

export const NOMBRE_TIENDA: Record<Tienda, string> = {
  ios: "App Store",
  android: "Google Play",
};

/**
 * ¿Qué tienda le sigue cobrando a esta cuenta si la borra? `null` = ninguna, no hay aviso.
 *
 * Hace falta las tres cosas: origen `store` (la suscripción está viva en la tienda), un
 * `store_product_id` (hay un producto que se renueva) y la plataforma, que dice a qué tienda
 * mandarla. Sin plataforma no se puede nombrar la tienda ni abrir su página, así que no se
 * inventa una.
 */
export function tiendaQueSigueCobrando(p: {
  /** No hace falta para la tienda (con la suscripción de tienda viva, el origen es `store`). */
  plan?: Plan | string | null;
  stripe_subscription_id?: string | null;
  store_subscription_active?: boolean | null;
  store_product_id?: string | null;
  store_platform?: string | null;
}): Tienda | null {
  if (origenDeSuscripcion({ ...p, plan: p.plan ?? null }) !== "store") return null;
  if (!p.store_product_id) return null;
  return p.store_platform === "ios" || p.store_platform === "android" ? p.store_platform : null;
}

/** El texto del aviso, en voseo. */
export function avisoTiendaAlBorrar(tienda: Tienda): string {
  return `Tu suscripción la cobra ${NOMBRE_TIENDA[tienda]}. Borrar la cuenta no la cancela: cancelala en los ajustes de tu teléfono.`;
}
