import "server-only";

/**
 * Cliente de Stripe y el puente entre nuestros planes y sus precios.
 *
 * Los precios se resuelven por `lookup_key`, no por un id pegado en el código:
 * un id de precio cambia cada vez que se toca el monto, y un id viejo en una
 * variable de entorno cobra el precio anterior sin avisar. El lookup_key
 * sobrevive a los cambios de precio.
 *
 * Si no hay `STRIPE_SECRET_KEY`, `getStripe()` devuelve null y quien llama lo
 * maneja: la app corre sin cobro en vez de reventar.
 */
import Stripe from "stripe";
import {
  PAID_PLANS,
  PERIODOS,
  PLAN_PRICE_REFERIDO,
  type PaidPlan,
  type Periodo,
  type Plan,
  type PlanConReferido,
} from "@/lib/plan";

let cliente: Stripe | null = null;

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!cliente) cliente = new Stripe(key);
  return cliente;
}

export function stripeConfigurado(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export const LOOKUP_KEY: Record<PaidPlan, Record<Periodo, string>> = {
  esencial: { mensual: "carteraplus_esencial_mensual", anual: "carteraplus_esencial_anual" },
  pro: { mensual: "carteraplus_pro_mensual", anual: "carteraplus_pro_anual" },
  max: { mensual: "carteraplus_max_mensual", anual: "carteraplus_max_anual" },
  ess: { mensual: "carteraplus_ess_mensual", anual: "carteraplus_ess_anual" },
  essplus: { mensual: "carteraplus_essplus_mensual", anual: "carteraplus_essplus_anual" },
  progrupo: { mensual: "carteraplus_progrupo_mensual", anual: "carteraplus_progrupo_anual" },
  wealth: { mensual: "carteraplus_wealth_mensual", anual: "carteraplus_wealth_anual" },
};

/**
 * Precio con código de referido (solo planes nuevos, solo web): la misma key con `_ref` al
 * final. El checkout con código lo abre M5; acá alcanza con que el webhook lo reconozca.
 */
export const SUFIJO_REFERIDO = "_ref";

const PLANES_CON_REFERIDO = Object.keys(PLAN_PRICE_REFERIDO) as PlanConReferido[];

export const LOOKUP_KEY_REFERIDO: Record<
  PlanConReferido,
  Record<Periodo, string>
> = Object.fromEntries(
  PLANES_CON_REFERIDO.map((p) => [
    p,
    Object.fromEntries(PERIODOS.map((per) => [per, LOOKUP_KEY[p][per] + SUFIJO_REFERIDO])),
  ]),
) as Record<PlanConReferido, Record<Periodo, string>>;

/** Todas las keys que cobran algo, con su plan y período: lista y con código. */
const TODAS_LAS_KEYS: readonly (readonly [string, PaidPlan, Periodo])[] = [
  ...PAID_PLANS.flatMap((p) => PERIODOS.map((per) => [LOOKUP_KEY[p][per], p, per] as const)),
  ...PLANES_CON_REFERIDO.flatMap((p) =>
    PERIODOS.map((per) => [LOOKUP_KEY_REFERIDO[p][per], p, per] as const),
  ),
];

/**
 * Todas las keys → plan. Tienen que estar TODAS: el webhook resuelve el plan por acá, y un
 * precio que no reconoce deja la suscripción cobrando sin dar el plan.
 */
const PLAN_POR_LOOKUP: Record<string, PaidPlan> = Object.fromEntries(
  TODAS_LAS_KEYS.map(([key, plan]) => [key, plan]),
);

const PERIODO_POR_LOOKUP: Record<string, Periodo> = Object.fromEntries(
  TODAS_LAS_KEYS.map(([key, , periodo]) => [key, periodo]),
);

/**
 * El precio de ese plan y período no existe (o no está activo) en la cuenta de Stripe. Quien
 * llama NO debe caer a otro período: cobrar el mensual a quien eligió el anual es peor que no
 * abrir el pago.
 */
export class PrecioNoDisponible extends Error {
  constructor(
    readonly plan: PaidPlan,
    readonly periodo: Periodo,
    readonly referido = false,
  ) {
    super(
      `No hay precio activo para ${plan} ${periodo} (${lookupKeyDe(plan, periodo, referido)}).`,
    );
    this.name = "PrecioNoDisponible";
  }
}

/** ¿Ese plan tiene precio con código de referido? Solo los planes nuevos. */
export function tienePrecioReferido(plan: PaidPlan): plan is PlanConReferido {
  return (PLANES_CON_REFERIDO as readonly string[]).includes(plan);
}

/** La lookup_key del precio a cobrar: con código si se pide y el plan lo tiene. */
export function lookupKeyDe(plan: PaidPlan, periodo: Periodo, referido = false): string {
  return referido && tienePrecioReferido(plan)
    ? LOOKUP_KEY_REFERIDO[plan][periodo]
    : LOOKUP_KEY[plan][periodo];
}

/** ¿El precio de esta suscripción es uno con código de referido? */
export function esPrecioReferido(sub: Stripe.Subscription): boolean {
  const key = sub.items?.data?.[0]?.price?.lookup_key;
  return Boolean(key && key.endsWith(SUFIJO_REFERIDO) && PLAN_POR_LOOKUP[key]);
}

/**
 * Precio vigente de un plan en un período (con código de referido si `referido` y el plan lo
 * tiene). Lanza `PrecioNoDisponible` si no existe: quien llama no cae a otro precio.
 */
export async function precioDe(
  plan: PaidPlan,
  periodo: Periodo,
  referido = false,
): Promise<string> {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe no está configurado.");
  const { data } = await stripe.prices.list({
    lookup_keys: [lookupKeyDe(plan, periodo, referido)],
    active: true,
    limit: 1,
  });
  const precio = data[0];
  if (!precio) throw new PrecioNoDisponible(plan, periodo, referido && tienePrecioReferido(plan));
  return precio.id;
}

/**
 * De una suscripción de Stripe al plan nuestro.
 *
 * Se resuelve por `lookup_key` y, si falta, por la metadata del precio. Si no se
 * puede identificar, devuelve null y quien llama NO toca el plan: es preferible
 * dejar la cuenta como está que degradarla por un evento que no entendimos.
 */
export function planDeSuscripcion(sub: Stripe.Subscription): Plan | null {
  const item = sub.items?.data?.[0];
  const precio = item?.price;
  if (!precio) return null;

  const porLookup = precio.lookup_key ? PLAN_POR_LOOKUP[precio.lookup_key] : undefined;
  if (porLookup) return porLookup;

  const meta = precio.metadata?.plan;
  if (meta && (PAID_PLANS as readonly string[]).includes(meta)) return meta as PaidPlan;
  return null;
}

/**
 * Cada cuánto cobra una suscripción de Stripe. Manda el intervalo del precio (sirve aunque
 * falte el lookup_key); si no viene, el lookup_key. null si no se puede saber.
 */
export function periodoDeSuscripcion(sub: Stripe.Subscription): Periodo | null {
  const precio = sub.items?.data?.[0]?.price;
  if (!precio) return null;
  const intervalo = precio.recurring?.interval;
  if (intervalo === "year") return "anual";
  if (intervalo === "month") return "mensual";
  return (precio.lookup_key ? PERIODO_POR_LOOKUP[precio.lookup_key] : undefined) ?? null;
}

/** Los estados en los que la suscripción da acceso. El resto deja la cuenta sin plan. */
export function suscripcionDaAcceso(estado: Stripe.Subscription.Status): boolean {
  return estado === "active" || estado === "trialing" || estado === "past_due";
}

/** Segundos de época → ISO, o null. Stripe manda epoch; nosotros guardamos timestamptz. */
export function aIso(epoch: number | null | undefined): string | null {
  return epoch ? new Date(epoch * 1000).toISOString() : null;
}
