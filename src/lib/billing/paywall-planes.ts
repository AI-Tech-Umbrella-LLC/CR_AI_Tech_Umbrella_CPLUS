/**
 * Piezas del paywall de la app que solo usa esa pantalla (no `purchases.ts`, que carga en todo
 * /m): el resumen de cada plan nuevo y la tarjeta que se ofrece al pagar. Puro, sin IO.
 *
 * Viven aparte de `store-offerings.ts` para que el contrato de los planes (textos y límites) no
 * se sume al JS de cada pantalla móvil.
 */
import { scanLimit } from "@/lib/ai/limits";
import { ofertaPara } from "@/lib/planes/oferta-al-pagar";
import { consultasAlMes } from "@/lib/planes/vitrina";
import {
  AGENT_LEVEL,
  can,
  PLAN_BENEFITS,
  PLAN_PRICE_REFERIDO,
  PLAN_SEATS,
  type PaidPlan,
} from "@/lib/plan";
import type { PruebaGratis, Tarjeta } from "@/lib/billing/store-offerings";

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
    `${scanLimit(plan)} escaneos de recibos al mes para todo el hogar`,
  ];
}

/**
 * Los beneficios que la tarjeta suma debajo del resumen: sin las cuentas ni los escaneos, que el
 * resumen ya dice. Los planes anteriores no tienen resumen y muestran los suyos.
 */
export function beneficiosSinResumen(plan: PaidPlan): string[] {
  const beneficios = PLAN_BENEFITS[plan];
  if (!PLANES_NUEVOS.has(plan)) return beneficios;
  return beneficios.filter((b) => !/^Hasta \d+ (cuentas|escaneos)/.test(b));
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

/**
 * Los dos renglones de la tarjeta de «Elegí tu plan»: lo que distingue a ese plan y de dónde
 * parte. Los números salen del contrato.
 */
export function renglonesDelPlan(plan: PaidPlan): string[] {
  const beneficios = PLAN_BENEFITS[plan];
  if (!PLANES_NUEVOS.has(plan)) return beneficios.slice(0, 2);
  // Max parte de Pro, que ya trae Crecimiento: lo que lo distingue es cuánto se puede usar.
  const distingue =
    plan === "wealth"
      ? `Unas ${consultasAlMes(plan)} consultas y ${scanLimit(plan)} recibos al mes`
      : can(plan, "crecimiento")
        ? "Suma inversiones, protección y patrimonio"
        : `Hasta ${PLAN_SEATS[plan]} cuentas y ${scanLimit(plan)} recibos al mes`;
  // El primero que «suma» dice «Todo lo de…»; Essential, que no parte de otro, dice qué trae.
  const base = beneficios.find((b) => b.startsWith("Todo lo de")) ?? beneficios.at(-1);
  return base ? [distingue, base] : [distingue];
}

/** «14 días», «1 mes»: cuánto dura la prueba que da la tienda. Las semanas se dicen en días. */
export function duracionDePrueba({ cantidad, unidad }: PruebaGratis): string {
  if (unidad === "dia" || unidad === "semana") {
    const dias = unidad === "semana" ? cantidad * 7 : cantidad;
    return dias === 1 ? "1 día" : `${dias} días`;
  }
  if (unidad === "mes") return cantidad === 1 ? "1 mes" : `${cantidad} meses`;
  return cantidad === 1 ? "1 año" : `${cantidad} años`;
}
