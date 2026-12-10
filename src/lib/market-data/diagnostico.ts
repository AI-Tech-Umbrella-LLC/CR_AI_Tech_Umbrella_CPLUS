/**
 * Diagnóstico de proveedores de precios DESDE DONDE CORRE (Vercel). Pega una vez a cada proveedor
 * con un símbolo de prueba y devuelve, por proveedor: status HTTP, ms, precio y si hay llave.
 *
 * Existe porque la cripto daba 404 para todo en producción mientras el colector de GitHub Actions
 * sí traía precios: los dos caminos salen de redes distintas (Vercel en iad1, EE. UU.; el runner,
 * donde le toque) y con llaves cargadas por separado. Desde el runner no se ve lo que ve Vercel.
 *
 * NUNCA devuelve una llave, una URL (Finnhub y AlphaVantage llevan el token en la query) ni el
 * cuerpo de la respuesta: solo `llave: true/false`.
 */
import { getServerEnv } from "@/lib/env";
import { BINANCE_API } from "@/lib/market-data/providers";
import { coingeckoApi } from "@/lib/market-data/vendors";

export type ProveedorId =
  "coingecko" | "binance" | "coinbase" | "finnhub" | "alphavantage" | "yahoo";

export type ResultadoProveedor = {
  proveedor: ProveedorId;
  tipo: "crypto" | "stock";
  simbolo: string;
  /** Status HTTP; "timeout"/"network" si no hubo respuesta; "sin_llave" si no se llamó. */
  status: number | "timeout" | "network" | "sin_llave";
  ms: number;
  precio: number | null;
  ok: boolean;
  /** true/false si el proveedor usa llave; null si es público (no la usa). */
  llave: boolean | null;
  /**
   * Solo con status "network": el código del error (`ECONNRESET`, `ENOTFOUND`,
   * `UND_ERR_CONNECT_TIMEOUT`, un error de TLS…) o, si no trae código, su nombre (`TypeError` =
   * fetch rechazó la petición antes de salir, p. ej. un header inválido). Nunca el mensaje: puede
   * traer el host o el valor de un header, es decir, la llave.
   */
  causa?: string | null;
};

export type Diagnostico = {
  region: string | null;
  coingeckoPlan: "pro" | "demo" | "public";
  cripto: { ok: boolean; proveedoresOk: ProveedorId[] };
  acciones: { ok: boolean; proveedoresOk: ProveedorId[] };
  proveedores: ResultadoProveedor[];
  at: string;
};

const TIMEOUT_MS = 8000;
const CRIPTO = "BTC";
const ACCION = "AAPL";

type Sonda = {
  proveedor: ProveedorId;
  tipo: "crypto" | "stock";
  simbolo: string;
  llave: boolean | null;
  /** null = falta la llave: no se llama (sería un 401 seguro, que no enseña nada). */
  url: string | null;
  headers?: Record<string, string>;
  precio: (body: unknown) => unknown;
};

const CODIGO = /^[A-Z][A-Z0-9_]{1,63}$/;

/** Código (o nombre) del error de red, sin el mensaje. Ver `ResultadoProveedor.causa`. */
export function causaDeRed(err: unknown): string | null {
  const cause = (err as { cause?: unknown } | null)?.cause as
    { code?: unknown; name?: unknown } | undefined;
  if (typeof cause?.code === "string" && CODIGO.test(cause.code)) return cause.code;
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code === "string" && CODIGO.test(code)) return code;
  const nombre =
    typeof cause?.name === "string" ? cause.name : err instanceof Error ? err.name : null;
  return nombre && /^[A-Za-z]{1,64}$/.test(nombre) ? nombre : null;
}

function positivo(v: unknown): number | null {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function sondear(s: Sonda, fetchFn: typeof fetch): Promise<ResultadoProveedor> {
  const base = { proveedor: s.proveedor, tipo: s.tipo, simbolo: s.simbolo, llave: s.llave };
  if (!s.url) return { ...base, status: "sin_llave", ms: 0, precio: null, ok: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const t0 = Date.now();
  try {
    const res = await fetchFn(s.url, { headers: s.headers, signal: controller.signal });
    const ms = Date.now() - t0;
    let precio: number | null = null;
    if (res.ok) {
      try {
        precio = positivo(s.precio(await res.json()));
      } catch {
        precio = null;
      }
    }
    return { ...base, status: res.status, ms, precio, ok: res.ok && precio !== null };
  } catch (err) {
    const ms = Date.now() - t0;
    if (err instanceof Error && err.name === "AbortError")
      return { ...base, status: "timeout", ms, precio: null, ok: false };
    return { ...base, status: "network", ms, precio: null, ok: false, causa: causaDeRed(err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function diagnosticarProveedores(
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
): Promise<Diagnostico> {
  const env = getServerEnv();
  const cgKey = env.COINGECKO_API_KEY;
  const cgPlan = env.COINGECKO_API_PLAN?.trim().toLowerCase() === "pro" ? "pro" : "demo";
  const cg = coingeckoApi(cgPlan, cgKey);
  const finnhub = env.FINNHUB_TOKEN;
  const av = env.ALPHA_VANTAGE_KEY;

  const sondas: Sonda[] = [
    {
      proveedor: "coingecko",
      tipo: "crypto",
      simbolo: CRIPTO,
      llave: Boolean(cgKey),
      url: `${cg.base}/simple/price?ids=bitcoin&vs_currencies=usd`,
      headers: cg.headers,
      precio: (b) => (b as { bitcoin?: { usd?: unknown } }).bitcoin?.usd,
    },
    {
      proveedor: "binance",
      tipo: "crypto",
      simbolo: CRIPTO,
      llave: null,
      url: `${BINANCE_API}/api/v3/ticker/24hr?symbol=BTCUSDT`,
      precio: (b) => (b as { lastPrice?: unknown }).lastPrice,
    },
    {
      proveedor: "coinbase",
      tipo: "crypto",
      simbolo: CRIPTO,
      llave: null,
      url: "https://api.coinbase.com/v2/prices/BTC-USD/spot",
      precio: (b) => (b as { data?: { amount?: unknown } }).data?.amount,
    },
    {
      proveedor: "finnhub",
      tipo: "stock",
      simbolo: ACCION,
      llave: Boolean(finnhub),
      url: finnhub ? `https://finnhub.io/api/v1/quote?symbol=${ACCION}&token=${finnhub}` : null,
      precio: (b) => (b as { c?: unknown }).c,
    },
    {
      proveedor: "alphavantage",
      tipo: "stock",
      simbolo: ACCION,
      llave: Boolean(av),
      url: av
        ? `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${ACCION}&apikey=${av}`
        : null,
      precio: (b) =>
        (b as { "Global Quote"?: Record<string, unknown> })["Global Quote"]?.["05. price"],
    },
    {
      proveedor: "yahoo",
      tipo: "stock",
      simbolo: ACCION,
      llave: null,
      url: `https://query2.finance.yahoo.com/v8/finance/chart/${ACCION}`,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CompoundAscend/1.0)" },
      precio: (b) =>
        (b as { chart?: { result?: { meta?: { regularMarketPrice?: unknown } }[] } }).chart
          ?.result?.[0]?.meta?.regularMarketPrice,
    },
  ];

  const proveedores = await Promise.all(sondas.map((s) => sondear(s, fetchFn)));
  const okDe = (tipo: "crypto" | "stock") =>
    proveedores.filter((p) => p.tipo === tipo && p.ok).map((p) => p.proveedor);
  const criptoOk = okDe("crypto");
  const accionesOk = okDe("stock");

  return {
    region: process.env.VERCEL_REGION ?? null,
    coingeckoPlan: cgKey ? cgPlan : "public",
    cripto: { ok: criptoOk.length > 0, proveedoresOk: criptoOk },
    acciones: { ok: accionesOk.length > 0, proveedoresOk: accionesOk },
    proveedores,
    at: new Date().toISOString(),
  };
}
