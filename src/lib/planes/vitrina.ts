/**
 * Lo que comparten las pantallas de precios de la web (landing, FAQ, /empezar, /suscripcion):
 * cuál plan se destaca, cuánto ahorra el anual y el resumen de cada tarjeta. Los números salen
 * de `plan.ts` y `limits.ts`; acá no se escribe ninguno a mano.
 *
 * Puro y client-safe. `v2` es `tiersV2Enabled()` (@/lib/flags).
 */
import { scanLimit } from "@/lib/ai/limits";
import { ahorroAnual } from "@/lib/billing/store-offerings";
import {
  AGENT_LEVEL,
  can,
  PLAN_LABEL,
  PLAN_SEATS,
  precioPara,
  type PaidPlan,
  type Periodo,
  type Plan,
} from "@/lib/plan";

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

/** Con qué condiciones cobra `/suscripcion` a esta cuenta. Lo arma `getCobroEnPantalla`. */
export type CobroEnPantalla = {
  /** El período de su suscripción; mensual si no tiene, porque ese abre el checkout. */
  periodo: Periodo;
  /** Al elegir un plan, Stripe cobra el precio con código de referido. */
  conCodigo: boolean;
  /** Lo que Stripe le cobra hoy por su plan, en dólares; null si no se sabe. */
  montoActual: number | null;
};

/** Sin suscripción conocida ni código: el precio mensual de lista. */
export const COBRO_DE_LISTA: CobroEnPantalla = {
  periodo: "mensual",
  conCodigo: false,
  montoActual: null,
};

function precioEnTarjeta(plan: PaidPlan, actual: Plan, c: CobroEnPantalla): number {
  return plan === actual && c.montoActual != null
    ? c.montoActual
    : precioPara(plan, c.periodo, c.conCodigo);
}

/** Dólares con centavos solo si los hay: «13», «152.99», «29.90». */
function monto(usd: number): string {
  return usd.toFixed(2).replace(/\.00$/, "");
}

/** Lo que una tarjeta de `/suscripcion` dice del precio: «999.99» y «/ año». */
export function precioDeTarjeta(
  plan: PaidPlan,
  actual: Plan,
  c: CobroEnPantalla,
): { precio: string; cada: string } {
  return {
    precio: monto(precioEnTarjeta(plan, actual, c)),
    cada: c.periodo === "anual" ? "/ año" : "/ mes",
  };
}

/** «Solo $13 más que Pro+», con los dos precios que se ven. Null si no es Max+ o no cuesta más. */
export function notaDeMaxPlus(plan: PaidPlan, actual: Plan, c: CobroEnPantalla): string | null {
  if (plan !== "max") return null;
  const dif = precioEnTarjeta("max", actual, c) - precioEnTarjeta("pro", actual, c);
  return dif > 0 ? `Solo $${monto(dif)} más que ${PLAN_LABEL.pro}` : null;
}
