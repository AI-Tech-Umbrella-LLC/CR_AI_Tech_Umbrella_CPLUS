/**
 * ¿Hasta cuándo sirve un precio guardado para VALORAR una inversión? Puro: vale en servidor y en
 * cliente.
 *
 * Cripto cotiza siempre: a las 24 h su precio ya no dice nada. Una acción o un ETF, en cambio, no se
 * mueve con el mercado cerrado: el cierre del viernes sigue siendo su precio el domingo. Por eso el
 * suyo vale mientras sea de la última sesión que cerró, o más nuevo.
 *
 * «De la última sesión» incluye los 90 minutos anteriores a su cierre. La hora guardada es la del
 * pedido, no la de la operación: sin ese margen, al dar las 16:00 un precio de las 15:55 se
 * descartaba, y la posición quedaba sin precio hasta la siguiente recolección.
 *
 * Sin calendario de feriados: las sesiones son de lunes a viernes y cierran a las 16:00 de Nueva
 * York. Un feriado cuenta como sesión, así que el error es del lado prudente (se deja de usar un
 * precio que todavía valía), nunca al revés. Lo mismo con las bolsas que cierran antes que Nueva
 * York.
 */
export type TipoMercado = "stock" | "etf" | "crypto";

const HORA_MS = 3600_000;
export const VIGENCIA_CRIPTO_MS = 24 * HORA_MS;
/** Tope duro de acciones y ETF, pase lo que pase con el calendario. */
export const VIGENCIA_MAX_ACCIONES_MS = 96 * HORA_MS;
/**
 * Cuánto antes del cierre un precio todavía cuenta como el de esa sesión: lo que puede tardar en
 * llegar el siguiente del colector, que corre cada hora. El mismo criterio de los 90 minutos de cripto.
 */
export const MARGEN_CIERRE_MS = 90 * 60_000;

const CIERRE_NY = 16;
const nuevaYork = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
});

function partesNY(ms: number): { y: number; m: number; d: number; h: number } {
  const p = Object.fromEntries(nuevaYork.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return { y: p.year!, m: p.month!, d: p.day!, h: p.hour! };
}

/** Instante (ms epoch) del último cierre de mercado en o antes de `ahora`. */
export function ultimoCierre(ahora: number): number {
  const hoy = partesNY(ahora);
  for (let atras = 0; ; atras++) {
    // Las 16:00 de Nueva York son las 20:00 UTC en verano y las 21:00 en invierno.
    const verano = Date.UTC(hoy.y, hoy.m - 1, hoy.d - atras, CIERRE_NY + 4);
    const cierre = partesNY(verano).h === CIERRE_NY ? verano : verano + HORA_MS;
    const diaSemana = new Date(cierre).getUTCDay();
    if (diaSemana !== 0 && diaSemana !== 6 && cierre <= ahora) return cierre;
  }
}

/** ¿Un precio de acción o ETF tomado en `t` es de la última sesión que cerró, o más nuevo? */
export function esDeLaUltimaSesion(t: number, ahora: number): boolean {
  return t >= ultimoCierre(ahora) - MARGEN_CIERRE_MS;
}

/** true si un precio guardado en `fetchedAt` (ISO) todavía sirve para valorar en `ahora`. */
export function precioGuardadoVigente(
  tipo: TipoMercado,
  fetchedAt: string,
  ahora: number,
  maxCriptoMs = VIGENCIA_CRIPTO_MS,
): boolean {
  const t = Date.parse(fetchedAt);
  if (!Number.isFinite(t)) return false;
  if (tipo === "crypto") return ahora - t <= maxCriptoMs;
  return ahora - t <= VIGENCIA_MAX_ACCIONES_MS && esDeLaUltimaSesion(t, ahora);
}
