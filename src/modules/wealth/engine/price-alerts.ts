/**
 * Lógica pura de las alertas de inversión (sin IO). El servicio/cron hacen los
 * SELECT/UPDATE, el fetch de precios y la lectura de purchaseDate; acá vive lo
 * testeable: si una alerta (de cualquier tipo) debe dispararse. Extensible: agregar
 * un tipo nuevo = un `case` en alertFires + su helper puro.
 */

export type AlertDirection = "above" | "below";
export type AlertKind = "price" | "time_held" | "vesting";

/**
 * Mapea el parámetro `?kinds` del cron a los tipos a evaluar:
 *   price → solo precio (la única corrida que llama getMarketPrice).
 *   date  → time_held + vesting (comparado de fechas, sin llamadas de mercado).
 *   all / vacío / desconocido → undefined = todos (retrocompatible).
 */
export function kindsFromParam(param: string | null | undefined): AlertKind[] | undefined {
  if (param === "price") return ["price"];
  if (param === "date") return ["time_held", "vesting"];
  return undefined;
}

/** Lo que dicen el servidor y los formularios cuando no hay un precio en vivo contra el cual decidir. */
export const SIN_PRECIO_EN_VIVO = "No pudimos leer el precio ahora. Probá de nuevo en un momento.";

/**
 * ¿Es un precio en vivo? Con los proveedores caídos llega el último guardado, marcado con `asOf`: no
 * sirve para una alerta, porque si el real ya cruzó el objetivo quedaría al revés y se dispararía
 * sola al volver.
 */
export function esPrecioEnVivo<T extends { price: number; asOf?: string }>(
  quote: T | null | undefined,
): quote is T {
  return !!quote && valido(quote.price) && !quote.asOf;
}

/**
 * Moneda en la que está escrito el objetivo de una alerta de precio, para no compararlo crudo con el
 * precio del proveedor (casi siempre en dólares). El formulario lo pide en la moneda de la inversión.
 * Las del Asesor no nacen de una inversión (`holdingId` null) y su moneda es una suposición del chat:
 * se leen, como siempre, en la moneda del precio.
 */
export function monedaDelObjetivo(
  alerta: { holdingId?: string | null; currency: string | null },
  monedaPrecio: string,
): string {
  return alerta.holdingId && alerta.currency ? alerta.currency : monedaPrecio;
}

/** Máximo y mínimo que tocó el precio en una ventana (velas de 1 minuto). */
export type RangoPrecio = { high: number; low: number };

/**
 * Vela de 1 minuto, redeclarada acá (misma forma que `Vela` de `@/lib/market-data/providers`)
 * para que el motor siga puro: providers lee la env del servidor.
 */
export type VelaMinuto = { openTime: number; high: number; low: number; close: number };

const valido = (n: number): boolean => Number.isFinite(n) && n > 0;

/**
 * Máximo y mínimo de las velas que abrieron en `desdeMs` o después. Así un pico anterior a la
 * última edición (o creación) de la alerta no la dispara. Sin velas en ese tramo → null.
 */
export function rangoDesde(velas: readonly VelaMinuto[], desdeMs: number): RangoPrecio | null {
  let high = -Infinity;
  let low = Infinity;
  for (const v of velas) {
    if (!(v.openTime >= desdeMs) || !valido(v.high) || !valido(v.low)) continue;
    if (v.high > high) high = v.high;
    if (v.low < low) low = v.low;
  }
  return high === -Infinity ? null : { high, low };
}

/**
 * ¿El precio cruzó el objetivo en la dirección pedida?
 *   above → el precio subió A o por encima del objetivo (price >= target).
 *   below → el precio bajó A o por debajo del objetivo (price <= target).
 * Con `rango` (máximo/mínimo de la ventana desde la última revisión) también cuenta un TOQUE que
 * se devolvió: above mira max(price, rango.high); below, min(price, rango.low).
 * Precio no válido (≤0, NaN) → false (nunca dispara con datos malos). Rango inválido → se ignora.
 */
export function crossed(
  direction: AlertDirection,
  price: number,
  target: number,
  rango?: RangoPrecio | null,
): boolean {
  if (!valido(price)) return false;
  if (direction === "above") {
    const high = rango && valido(rango.high) ? Math.max(price, rango.high) : price;
    return high >= target;
  }
  const low = rango && valido(rango.low) ? Math.min(price, rango.low) : price;
  return low <= target;
}

/**
 * Infiere la dirección de una alerta de precio a partir del objetivo y el precio ACTUAL:
 *   target por ENCIMA del actual → 'above' (avisar cuando suba a ese precio).
 *   target por DEBAJO del actual → 'below' (avisar cuando baje a ese precio).
 * Si el objetivo cae dentro de un epsilon relativo del actual (o los datos son inválidos),
 * la dirección es AMBIGUA → devuelve null y el llamador debe rechazar (no guardar ambiguo).
 * `epsRel` por defecto 0,01% del precio actual.
 */
export function inferDirection(
  target: number,
  current: number,
  epsRel = 1e-4,
): AlertDirection | null {
  if (!Number.isFinite(target) || !Number.isFinite(current) || target <= 0 || current <= 0)
    return null;
  const band = current * epsRel;
  if (target > current + band) return "above";
  if (target < current - band) return "below";
  return null; // target ≈ actual → ambiguo
}

/**
 * Símbolos distintos a consultar (un getMarketPrice por símbolo, no por alerta).
 * Normaliza a MAYÚSCULAS y guarda el asset_type para el fetch. Si el mismo símbolo
 * aparece con tipos distintos, se consulta cada par (symbol, type) una vez.
 */
export function distinctSymbolFetches<T extends { symbol: string; assetType: string }>(
  alerts: T[],
): { symbol: string; assetType: string }[] {
  const seen = new Set<string>();
  const out: { symbol: string; assetType: string }[] = [];
  for (const a of alerts) {
    const symbol = a.symbol.toUpperCase();
    const key = `${symbol}|${a.assetType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ symbol, assetType: a.assetType });
  }
  return out;
}

/** Clave del mapa de precios: símbolo (MAYÚS) + tipo, para no cruzar el mismo ticker de tipos distintos. */
export function priceKey(symbol: string, assetType: string): string {
  return `${symbol.toUpperCase()}|${assetType}`;
}

/** Años transcurridos (fraccionarios) desde purchaseDate hasta nowIso. 0 si datos malos o futuro. */
export function yearsHeld(purchaseDate: string, nowIso: string): number {
  const start = Date.parse(purchaseDate);
  const now = Date.parse(nowIso);
  if (!Number.isFinite(start) || !Number.isFinite(now) || now <= start) return 0;
  return (now - start) / (365.25 * 24 * 3600 * 1000);
}

/** time_held: dispara cuando los años invertidos alcanzan el umbral. Sin purchaseDate → no dispara. */
export function timeHeldFires(
  purchaseDate: string | null | undefined,
  yearsThreshold: number,
  nowIso: string,
): boolean {
  if (!purchaseDate || !(yearsThreshold > 0)) return false;
  return yearsHeld(purchaseDate, nowIso) >= yearsThreshold;
}

/** vesting: dispara cuando la fecha de hoy alcanzó o pasó la fecha objetivo (comparación ISO). */
export function vestingFires(triggerDate: string | null | undefined, nowIso: string): boolean {
  if (!triggerDate) return false;
  return nowIso.slice(0, 10) >= triggerDate.slice(0, 10);
}

/** Datos externos que necesitan los evaluadores: precios (por símbolo) y purchaseDate (por holding). */
export type AlertEvalContext = {
  nowIso: string;
  priceByKey: ReadonlyMap<string, { price: number }>;
  purchaseDateByHolding: ReadonlyMap<string, string | null>;
  /** Rango tocado por alerta de precio (id → máximo/mínimo desde su última edición, en la ventana). */
  rangoByAlertId?: ReadonlyMap<string, RangoPrecio>;
};

/** Campos mínimos que una alerta expone para evaluarse (subconjunto del row). */
export type EvaluableAlert = {
  id: string;
  kind: AlertKind;
  symbol: string | null;
  assetType: string | null;
  direction: AlertDirection | null;
  targetPrice: number | null;
  holdingId: string | null;
  yearsThreshold: number | null;
  triggerDate: string | null;
};

/**
 * ¿La alerta debe dispararse AHORA? Un `case` por tipo → un tipo nuevo se agrega acá + su helper.
 * Datos faltantes (sin precio / sin purchaseDate / sin fecha) → false: nunca rompe el barrido.
 * El llamador solo pasa alertas ACTIVAS, así que una one_shot ya disparada no llega → no re-dispara.
 */
export function alertFires(a: EvaluableAlert, ctx: AlertEvalContext): boolean {
  switch (a.kind) {
    case "price": {
      if (!a.symbol || !a.assetType || a.direction === null || a.targetPrice === null) return false;
      const quote = ctx.priceByKey.get(priceKey(a.symbol, a.assetType));
      return (
        quote !== undefined &&
        crossed(a.direction, quote.price, a.targetPrice, ctx.rangoByAlertId?.get(a.id))
      );
    }
    case "time_held":
      return (
        a.holdingId !== null &&
        a.yearsThreshold !== null &&
        timeHeldFires(ctx.purchaseDateByHolding.get(a.holdingId), a.yearsThreshold, ctx.nowIso)
      );
    case "vesting":
      return vestingFires(a.triggerDate, ctx.nowIso);
    default:
      return false;
  }
}

/** Alertas que deben dispararse (best-effort: las que no cumplen o no tienen datos se descartan). */
export function selectFiringAlerts<T extends EvaluableAlert>(
  alerts: T[],
  ctx: AlertEvalContext,
): T[] {
  return alerts.filter((a) => alertFires(a, ctx));
}
