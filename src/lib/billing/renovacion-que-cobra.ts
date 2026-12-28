/**
 * Quien tiene la suscripción de la tienda activa y todavía conserva la de Stripe: ¿qué renovación
 * se le anuncia? Puro, sin IO.
 *
 * Con la tienda activa, `profiles.plan` puede seguir siendo el de Stripe («doble canal» en
 * `store-fulfillment.ts`): ponerle la fecha de la tienda decía que se renovaba un plan que se
 * estaba terminando. La regla: se anuncia la renovación del canal que cobra ese plan, y nunca la de
 * una suscripción de Stripe por terminar.
 */
import { isDowngrade, type PaidPlan, type Plan } from "@/lib/plan";
import { planDeProducto } from "@/lib/billing/store-products";
import { planMayor } from "@/lib/billing/plan-entre-canales";
import { pendienteEsDeLaTienda } from "@/lib/billing/subscription-source";

export type FilaDeCobro = {
  plan: Plan;
  plan_pending: Plan | null;
  plan_effective_at: string | null;
  stripe_subscription_id: string | null;
  store_subscription_active: boolean | null;
  store_product_id: string | null;
  store_product_pending: string | null;
  store_period_end: string | null;
};

/** Lo que dice Stripe de esa suscripción: sigue viva, ya terminó, o no se pudo leer. */
export type StripeLeida =
  | { viva: true; plan: Plan | null; baja: { cuando: string | null } | null }
  | { viva: false }
  | null;

export type Renovacion =
  /** La de la tienda, con lo que tiene pendiente. */
  | { manda: "tienda"; pendiente: Plan | null }
  /** La de Stripe: es la que cobra el plan que tiene la cuenta. */
  | { manda: "stripe"; pendiente: Plan | null }
  /** El plan de hoy no se renueva: ese día queda el de la tienda. */
  | { manda: "cambio"; a: PaidPlan; cuando: string | null }
  /** No se sabe qué se renueva (Stripe no contestó, o cobra otro plan): no se anuncia nada. */
  | { manda: "nadie" };

const vencio = (iso: string | null, ahora: number) => iso !== null && Date.parse(iso) <= ahora;

/** El plan que da el producto de la tienda, si no es el que tiene la cuenta. */
function otroPlanEnTienda(f: FilaDeCobro): PaidPlan | null {
  const plan = planDeProducto(f.store_product_id);
  return plan !== f.plan ? plan : null;
}

/**
 * ¿Hace falta leer Stripe? Solo si la tienda no alcanza para contestar: la cuenta tiene otro plan
 * que el de la tienda, o la tienda ya venció y falta su aviso. Lo pendiente de la tienda, y una
 * baja, se cuentan como siempre.
 */
export function hayQueLeerStripe(f: FilaDeCobro, ahora = Date.now()): boolean {
  if (f.store_subscription_active !== true || !f.stripe_subscription_id) return false;
  if (f.plan_pending === "ninguno" || pendienteEsDeLaTienda(f)) return false;
  return otroPlanEnTienda(f) !== null || vencio(f.store_period_end, ahora);
}

/**
 * La renovación de la tienda. Una bajada que quedó de Stripe no se anuncia: el plan lo da la tienda, y
 * con las dos vivas queda el mayor.
 */
function laDeLaTienda(f: FilaDeCobro): Renovacion {
  const deStripe =
    f.stripe_subscription_id !== null &&
    f.plan_pending !== "ninguno" &&
    f.plan_effective_at !== null &&
    f.store_period_end !== null &&
    !pendienteEsDeLaTienda(f);
  return { manda: "tienda", pendiente: deStripe ? null : f.plan_pending };
}

/**
 * La de Stripe. Si pidió bajar ahí, ese día queda el mayor entre ese plan y el de la tienda. Si la
 * tienda tiene que renovar antes, no se sabe: pudo cancelarla, y la fila no siempre lo dice.
 */
function laDeStripe(f: FilaDeCobro, tiendaVencida: boolean): Renovacion {
  if (!f.plan_pending) return { manda: "stripe", pendiente: null };
  const queda = tiendaVencida
    ? f.plan_pending
    : planMayor(f.plan_pending, planDeProducto(f.store_product_id));
  const llega =
    !!f.store_period_end &&
    !!f.plan_effective_at &&
    Date.parse(f.store_period_end) > Date.parse(f.plan_effective_at);
  if (queda !== f.plan_pending && !llega) return { manda: "nadie" };
  return { manda: "stripe", pendiente: queda === f.plan ? null : queda };
}

/** Con la tienda activa, qué se anuncia. `stripe` solo se mira si `hayQueLeerStripe`. */
export function renovacionQueCobra(
  f: FilaDeCobro,
  stripe: StripeLeida,
  ahora = Date.now(),
): Renovacion {
  if (!hayQueLeerStripe(f, ahora)) return laDeLaTienda(f);
  const enTienda = otroPlanEnTienda(f);
  if (!stripe) return enTienda ? { manda: "nadie" } : laDeLaTienda(f);
  if (!stripe.viva) return laDeLaTienda(f);

  // Con una bajada pedida en Stripe el precio ya es el menor, pero lo pagado es el plan que tiene la
  // cuenta. Es la misma cuenta que hace el webhook de la tienda al renovar.
  const pagado = f.plan_pending === stripe.plan ? f.plan : stripe.plan;
  // Sin baja, se anuncia lo que Stripe cobra por el plan de hoy. Aunque en la tienda haya uno mayor:
  // si lo canceló allá, la fila no lo dice, y anunciar que entra sería prometerlo.
  if (!stripe.baja)
    return pagado === f.plan
      ? laDeStripe(f, vencio(f.store_period_end, ahora))
      : { manda: "nadie" };
  if (!enTienda) return laDeLaTienda(f);

  // Stripe termina y queda la tienda. Si en Stripe se paga un plan mayor, el de la tienda espera a
  // que termine; si no, entra cuando renueve ahí o cuando termine Stripe, lo que pase primero.
  const esperaAStripe = !pagado || isDowngrade(pagado, enTienda);
  const renueva = f.store_period_end;
  const antes =
    !esperaAStripe &&
    renueva !== null &&
    !vencio(renueva, ahora) &&
    (stripe.baja.cuando === null || Date.parse(renueva) < Date.parse(stripe.baja.cuando));
  const cuando = antes ? renueva : stripe.baja.cuando;
  // Un cambio de producto pedido en la tienda entra al renovar: ese día ya es el otro plan.
  const yaRenovo = cuando !== null && renueva !== null && Date.parse(cuando) >= Date.parse(renueva);
  const a = (yaRenovo && planDeProducto(f.store_product_pending)) || enTienda;
  return a === f.plan ? { manda: "nadie" } : { manda: "cambio", a, cuando };
}
