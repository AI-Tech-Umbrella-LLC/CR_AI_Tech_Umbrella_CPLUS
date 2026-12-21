/**
 * Piezas del paywall de la app que solo usa esa pantalla (no `purchases.ts`, que carga en todo
 * /m): el resumen de cada plan nuevo y la tarjeta que se ofrece al pagar. Puro, sin IO.
 *
 * Viven aparte de `store-offerings.ts` para que el contrato de los planes (textos y límites) no
 * se sume al JS de cada pantalla móvil.
 */
import { scanLimit } from "@/lib/ai/limits";
import { ofertaPara } from "@/lib/planes/oferta-al-pagar";
import { AGENT_LEVEL, PLAN_PRICE_REFERIDO, PLAN_SEATS, type PaidPlan } from "@/lib/plan";
import type { Tarjeta } from "@/lib/billing/store-offerings";

const PLANES_NUEVOS = new Set(Object.keys(PLAN_PRICE_REFERIDO));

/**
 * Lo que incluye un plan nuevo, para su tarjeta: cuentas, consultas y escaneos del mes, tomados
 * del contrato (`PLAN_SEATS`, `AGENT_LEVEL`, `PLAN_SCAN_LIMITS`). Los planes anteriores no
 * tienen resumen: su tarjeta queda como siempre.
 */
export function resumenDelPlan(plan: PaidPlan): string[] {
  if (!PLANES_NUEVOS.has(plan)) return [];
  const consultas = AGENT_LEVEL[plan].detalle.split(" · ")[0] ?? AGENT_LEVEL[plan].detalle;
  return [
    `Hasta ${PLAN_SEATS[plan]} cuentas`,
    consultas,
    `${scanLimit(plan)} escaneos de recibos al mes para todo el grupo`,
  ];
}

/**
 * La tarjeta que se ofrece antes de comprar `plan` (Essential → Essential+, Essential+ → Pro),
 * del mismo período, o null si no hay oferta o la tienda no trae ese plan.
 */
export function tarjetaOfrecida<P>(
  plan: PaidPlan,
  tarjetas: readonly Tarjeta<P>[],
): Tarjeta<P> | null {
  const ofrecido = ofertaPara(plan);
  if (!ofrecido) return null;
  return tarjetas.find((t) => t.plan === ofrecido) ?? null;
}
