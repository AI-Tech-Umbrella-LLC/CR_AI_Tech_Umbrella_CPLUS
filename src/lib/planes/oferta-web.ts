/**
 * La oferta antes de pagar, en la web (/empezar/mejorar): a quién se le muestra, cuánto más
 * cuesta y las direcciones que usa. Qué plan se ofrece y sus textos salen de `oferta-al-pagar.ts`;
 * los montos, de `precioPara`.
 *
 * Puro y client-safe. `v2` es `tiersV2Enabled()` (@/lib/flags).
 */
import { esPlanEnVenta, precioPara, type PaidPlan, type Periodo } from "@/lib/plan";
import { ofertaPara, type PlanOfertado } from "@/lib/planes/oferta-al-pagar";

/** El plan que se ofrece antes de pagar `plan`, o null si va directo al pago. */
export function ofertaAntesDePagar(plan: PaidPlan, v2: boolean): PlanOfertado | null {
  if (!esPlanEnVenta(plan, v2)) return null;
  const ofertado = ofertaPara(plan);
  return ofertado && esPlanEnVenta(ofertado, v2) ? ofertado : null;
}

/** Cuánto más cuesta `a` que `de` en ese período, en dólares y sin error de coma flotante. */
export function diferenciaDePrecio(
  de: PaidPlan,
  a: PaidPlan,
  periodo: Periodo,
  conCodigo: boolean,
): number {
  const centavos = (p: PaidPlan) => Math.round(precioPara(p, periodo, conCodigo) * 100);
  return (centavos(a) - centavos(de)) / 100;
}

/** «$5», «$4.50», «$19.99»: sin decimales si es un monto redondo. */
export function montoUsd(n: number): string {
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

export function hrefOferta(plan: PaidPlan, periodo: Periodo): string {
  return `/empezar/mejorar?plan=${plan}&periodo=${periodo}`;
}

/** Al pago con la oferta ya respondida: /empezar/pagar no la vuelve a mostrar. */
export function hrefPagarOfertaVista(plan: PaidPlan, periodo: Periodo): string {
  return `/empezar/pagar?plan=${plan}&periodo=${periodo}&oferta=vista`;
}
