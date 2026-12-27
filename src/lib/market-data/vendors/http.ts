import type { VendorDeps, VendorId } from "./types.ts";

/**
 * Límite que comparten los proveedores de UNA consulta: la hora tope (ms epoch) y, si van en
 * paralelo, la señal que corta a los que sobran cuando otro ya contestó.
 */
export type Limite = { hasta: number; corte?: AbortSignal };

/**
 * `timeout` = el proveedor no contestó dentro del tope. `suspendida` = el reloj venció, pero mucho
 * después del tope: la función estuvo congelada en el medio y eso no dice nada del proveedor.
 * `cancelada` = otro proveedor contestó antes; `omitida` = no se llamó, porque ya no quedaba tiempo
 * o porque ya había ganador (no se registra: no hubo llamada).
 */
export type EstadoPedido = number | "timeout" | "suspendida" | "network" | "cancelada" | "omitida";
export type Pedido = { ok: boolean; status: EstadoPedido; ms: number; body: unknown | null };

/** Atraso del reloj, por encima del tope, a partir del cual la función estuvo congelada. */
const ATRASO_SUSPENDIDA_MS = 1500;

/**
 * Fetch con tope propio que SIEMPRE termina: al vencer el tope o cortarse el límite, devuelve sin
 * esperar a que el fetch o la lectura del cuerpo atiendan la señal. Nunca lanza.
 */
export async function pedir(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit | undefined,
  topeMs: number,
  limite?: Limite,
): Promise<Pedido> {
  const tope = limite ? Math.min(topeMs, limite.hasta - Date.now()) : topeMs;
  if (limite?.corte?.aborted || tope <= 0)
    return { ok: false, status: "omitida", ms: 0, body: null };
  const inicio = Date.now();
  const controller = new AbortController();
  const cancelar = () => controller.abort("cancelada");
  const timer = setTimeout(() => controller.abort("timeout"), tope);
  limite?.corte?.addEventListener("abort", cancelar, { once: true });
  const cortado = new Promise<Omit<Pedido, "ms">>((resolve) => {
    controller.signal.addEventListener(
      "abort",
      () => {
        const motivo = controller.signal.reason as "timeout" | "cancelada";
        const congelada = motivo === "timeout" && Date.now() - inicio > tope + ATRASO_SUSPENDIDA_MS;
        resolve({ ok: false, status: congelada ? "suspendida" : motivo, body: null });
      },
      { once: true },
    );
  });
  const respuesta = (async (): Promise<Omit<Pedido, "ms">> => {
    try {
      const res = await fetchFn(url, { ...init, signal: controller.signal });
      if (!res.ok) return { ok: false, status: res.status, body: null };
      return { ok: true, status: res.status, body: await res.json() };
    } catch {
      return { ok: false, status: "network", body: null };
    }
  })();
  try {
    const r = await Promise.race([cortado, respuesta]);
    return { ...r, ms: Date.now() - inicio };
  } finally {
    clearTimeout(timer);
    limite?.corte?.removeEventListener("abort", cancelar);
  }
}

/**
 * GET con timeout que NUNCA lanza: devuelve el status para que el log diga POR QUÉ falló (un 401
 * es una llave vencida; un timeout, un proveedor lento). Cobra los créditos ANTES de pedir: una
 * llamada que falla igual cuenta contra el plan. Sin tiempo en el límite no llama ni cobra.
 */
export async function getJson(
  deps: VendorDeps,
  vendor: VendorId,
  url: string,
  opts: { headers?: Record<string, string>; timeoutMs?: number; credits?: number } = {},
): Promise<Pedido> {
  if (deps.limite && deps.limite.hasta <= Date.now()) {
    return { ok: false, status: "omitida", ms: 0, body: null };
  }
  deps.charge?.(vendor, opts.credits ?? 1);
  const r = await pedir(
    deps.fetch,
    url,
    { headers: opts.headers },
    opts.timeoutMs ?? 8000,
    deps.limite,
  );
  deps.onCall?.(vendor, r);
  return r;
}

/** Número > 0 y finito (acepta strings, que es como responden Finnhub y Twelve Data), o null. */
export function positive(v: unknown): number | null {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Como `positive` pero admite 0 y negativos: la variación del día puede caer. */
export function signed(v: unknown): number | undefined {
  const raw = typeof v === "string" ? parseFloat(v.replace(/%/g, "")) : v;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

/** "2026-09-18T..." o epoch → "YYYY-MM-DD". null si no se entiende. */
export function isoDate(v: unknown): string | null {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  if (typeof v === "number" && Number.isFinite(v)) {
    const ms = v > 1e12 ? v : v * 1000; // milisegundos (Massive) o segundos (Twelve Data)
    return new Date(ms).toISOString().slice(0, 10);
  }
  return null;
}

/** Epoch en ms, s o ns → ISO. Massive manda `updated` en nanosegundos. */
export function isoInstant(v: unknown): string | null {
  if (typeof v === "string" && !Number.isNaN(Date.parse(v))) return new Date(v).toISOString();
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  const ms = v > 1e17 ? v / 1e6 : v > 1e12 ? v : v * 1000;
  return new Date(ms).toISOString();
}
