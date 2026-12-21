/**
 * Productos de las tiendas (App Store / Google Play) → nuestro plan y su período. Puro, sin IO.
 *
 * Los ids los da de alta cada tienda y RevenueCat los manda tal cual en el webhook. Google
 * Play los manda con el base plan pegado («cartera_proplus_mensual:mensual»): el plan sale de
 * lo de antes de los dos puntos y el período del base plan (`:anual` es anual). Apple no tiene
 * base plans: el anual es otro producto (`cartera_proplus_anual`).
 *
 * Los planes nuevos (Essential, Essential+, Pro y Wealth) siguen otra convención en Play: el
 * producto no lleva período (`cartera_ess`) y adentro están los base plans `mensual` y `anual`,
 * así que llega como `cartera_ess:mensual` o `cartera_ess:anual`. En Apple son dos productos,
 * `cartera_ess_mensual` y `cartera_ess_anual`. Wealth se vende en las tiendas solo mensual (las
 * dos topan en 999,99 y el anual cuesta 1.999,99); su anual de Apple queda mapeado igual, por si
 * algún día se crea.
 */
import { isDowngrade, type PaidPlan, type Periodo } from "@/lib/plan";

export type { Periodo } from "@/lib/plan";

export type ProductoTienda = { plan: PaidPlan; periodo: Periodo };

export const PRODUCTOS_TIENDA: Record<string, ProductoTienda> = {
  cartera_esencial_mensual: { plan: "esencial", periodo: "mensual" },
  cartera_proplus_mensual: { plan: "pro", periodo: "mensual" },
  cartera_maxplus_mensual: { plan: "max", periodo: "mensual" },
  // Solo Apple: en Play el anual es el base plan `anual` del producto mensual.
  cartera_esencial_anual: { plan: "esencial", periodo: "anual" },
  cartera_proplus_anual: { plan: "pro", periodo: "anual" },
  cartera_maxplus_anual: { plan: "max", periodo: "anual" },

  // Planes nuevos · Play: sin período en el id; el período sale del base plan.
  cartera_ess: { plan: "ess", periodo: "mensual" },
  cartera_essplus: { plan: "essplus", periodo: "mensual" },
  cartera_progrupo: { plan: "progrupo", periodo: "mensual" },
  cartera_wealth: { plan: "wealth", periodo: "mensual" },
  // Planes nuevos · Apple: un producto por período.
  cartera_ess_mensual: { plan: "ess", periodo: "mensual" },
  cartera_ess_anual: { plan: "ess", periodo: "anual" },
  cartera_essplus_mensual: { plan: "essplus", periodo: "mensual" },
  cartera_essplus_anual: { plan: "essplus", periodo: "anual" },
  cartera_progrupo_mensual: { plan: "progrupo", periodo: "mensual" },
  cartera_progrupo_anual: { plan: "progrupo", periodo: "anual" },
  cartera_wealth_mensual: { plan: "wealth", periodo: "mensual" },
  cartera_wealth_anual: { plan: "wealth", periodo: "anual" },
};

/** Entitlements de RevenueCat, por nombre. En RevenueCat cada entitlement se llama como el plan. */
export const ENTITLEMENT_TO_PLAN: Record<string, PaidPlan> = {
  esencial: "esencial",
  pro: "pro",
  max: "max",
  ess: "ess",
  essplus: "essplus",
  progrupo: "progrupo",
  wealth: "wealth",
};

/** Plan y período de un producto de tienda, o null si no es nuestro. */
export function productoDeTienda(productId: string | null | undefined): ProductoTienda | null {
  if (!productId) return null;
  const [base = "", basePlan] = productId.split(":");
  const producto = PRODUCTOS_TIENDA[base];
  if (!producto) return null;
  if (basePlan === "anual") return { plan: producto.plan, periodo: "anual" };
  return producto;
}

/** Plan de un producto de tienda, o null si no es nuestro. */
export function planDeProducto(productId: string | null | undefined): PaidPlan | null {
  return productoDeTienda(productId)?.plan ?? null;
}

/**
 * ¿Un cambio de producto entra recién al renovar? Bajar de plan, o quedarse en el mismo plan con
 * otro período: es la regla de `modoDeCambio` en la app y la que aplica Apple dentro del grupo.
 * Subir de plan entra ya. Si alguno de los dos productos no es nuestro, no se puede saber: false
 * (quien llama sigue con el comportamiento de siempre).
 */
export function cambioDiferido(actual: string | null | undefined, nuevo: string): boolean {
  const desde = productoDeTienda(actual);
  const hacia = productoDeTienda(nuevo);
  if (!desde || !hacia) return false;
  if (isDowngrade(desde.plan, hacia.plan)) return true;
  return desde.plan === hacia.plan && desde.periodo !== hacia.periodo;
}

/** Plan de una lista de entitlements: el primero que reconocemos. */
export function planDeEntitlements(ids: readonly string[] | null | undefined): PaidPlan | null {
  for (const id of ids ?? []) {
    const plan = ENTITLEMENT_TO_PLAN[id];
    if (plan) return plan;
  }
  return null;
}
