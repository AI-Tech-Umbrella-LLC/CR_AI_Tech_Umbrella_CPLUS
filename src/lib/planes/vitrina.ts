/**
 * Lo que comparten las pantallas de precios de la web (landing, FAQ, /empezar, /suscripcion):
 * cuál plan se destaca, cuánto ahorra el anual y el resumen de cada tarjeta. Los números salen
 * de `plan.ts` y `limits.ts`; acá no se escribe ninguno a mano.
 *
 * Puro y client-safe. `v2` es `tiersV2Enabled()` (@/lib/flags).
 */
import { scanLimit } from "@/lib/ai/limits";
import { ahorroAnual } from "@/lib/billing/store-offerings";
import { AGENT_LEVEL, can, PLAN_SEATS, precioPara, type PaidPlan } from "@/lib/plan";

/** El plan recomendado: el que se marca si la URL no trae ninguno. */
export function planDestacado(v2: boolean): PaidPlan {
  return v2 ? "essplus" : "pro";
}

/** A dónde llevan los botones de «probar» que no son de un plan en particular. */
export function hrefEmpezar(v2: boolean): string {
  return `/empezar?plan=${planDestacado(v2)}`;
}

/**
 * Cuánto se ahorra, en %, pagando el año. Es la misma regla del paywall de las tiendas
 * (`ahorroAnual`: redondea hacia abajo, y null si no llega al 1 %).
 */
export function ahorroDelPlan(plan: PaidPlan, conCodigo = false): number | null {
  return ahorroAnual(
    { product: { price: precioPara(plan, "mensual", conCodigo) } },
    { product: { price: precioPara(plan, "anual", conCodigo) } },
  );
}

/** Las consultas aproximadas del mes, leídas del texto de `AGENT_LEVEL`. */
export function consultasAlMes(plan: PaidPlan): string {
  return /\d+/.exec(AGENT_LEVEL[plan].detalle)?.[0] ?? "";
}

/** «Hasta 2 cuentas · 150 escaneos al mes para todo el hogar · Sin Crecimiento». */
export function resumenDelPlan(plan: PaidPlan): string {
  return [
    `Hasta ${PLAN_SEATS[plan]} cuentas`,
    `${scanLimit(plan)} escaneos al mes para todo el hogar`,
    can(plan, "crecimiento") ? "Con Crecimiento" : "Sin Crecimiento",
  ].join(" · ");
}

/** Lo que la tarjeta aclara cuando el plan no trae Crecimiento; null si lo trae. */
export function notaSinCrecimiento(plan: PaidPlan): string | null {
  return can(plan, "crecimiento")
    ? null
    : "No incluye Crecimiento: inversiones, protección y patrimonio.";
}
