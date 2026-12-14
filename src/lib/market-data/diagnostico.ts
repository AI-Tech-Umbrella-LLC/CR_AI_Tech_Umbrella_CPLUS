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
import { BINANCE_API, COINBASE_EXCHANGE_API } from "@/lib/market-data/providers";
import { coingeckoApi, sanearLlaveCoingecko } from "@/lib/market-data/vendors";

export type ProveedorId =
  "coingecko" | "binance" | "coinbase" | "coinbase-velas" | "finnhub" | "alphavantage" | "yahoo";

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
  /** Solo CoinGecko con llave: la forma de la llave, nunca su valor. Ver `revisarLlave`. */
  llaveCheck?: LlaveCheck;
};

/**
 * Cómo es la llave, sin decir cuál es. CoinGecko es el único proveedor que la manda en un header,
 * y fetch rechaza un header con un carácter fuera de Latin-1 (un espacio de ancho cero, una
 * comilla tipográfica pegada al copiar) o un salto de línea con un `TypeError` sin `code`, antes
 * de salir a la red.
 */
export type LlaveCheck = {
  largo: number;
  /** `new Headers()` la acepta: lo mismo que valida fetch antes de mandar la petición. */
  headerValido: boolean;
  /** Algún carácter fuera de ASCII (incluye los de ancho cero y las comillas tipográficas). */
  noAscii: boolean;
  /** Algún espacio en blanco, en cualquier posición. */
  espacios: boolean;
  /** Algún carácter de control (U+0000–U+001F, U+007F–U+009F). */
  control: boolean;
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
  llaveCheck?: LlaveCheck;
  precio: (body: unknown) => unknown;
};

/** Ver `LlaveCheck`. El error de `Headers` trae el valor en el mensaje: se descarta entero. */
export function revisarLlave(key: string): LlaveCheck {
  let headerValido = true;
  try {
    new Headers({ "x-cg-demo-api-key": key });
  } catch {
    headerValido = false;
  }
  const codigos = Array.from(key, (c) => c.codePointAt(0) ?? 0);
  return {
    largo: key.length,
    headerValido,
    noAscii: codigos.some((n) => n > 0x7f),
    espacios: /\s/.test(key),
    control: codigos.some((n) => n < 0x20 || (n >= 0x7f && n <= 0x9f)),
  };
}

function headersValidos(headers: Record<string, string> | undefined): boolean {
  try {
    new Headers(headers);
    return true;
  } catch {
    return false;
  }
}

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
  const base = {
    proveedor: s.proveedor,
    tipo: s.tipo,
    simbolo: s.simbolo,
    llave: s.llave,
    ...(s.llaveCheck ? { llaveCheck: s.llaveCheck } : {}),
  };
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
    let causa = causaDeRed(err);
    // TypeError sin código con headers que Headers rechaza: fetch no llegó a salir por el header.
    // Se miran los headers que se mandaron (la llave ya saneada), no la llave tal como está cargada.
    if (causa === "TypeError" && s.llaveCheck && !headersValidos(s.headers))
      causa = "header_invalido";
    return { ...base, status: "network", ms, precio: null, ok: false, causa };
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
      ...(cgKey ? { llaveCheck: revisarLlave(cgKey) } : {}),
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
      // Velas del sparkline (otro host que el spot): el "precio" es el cierre de la vela más nueva.
      proveedor: "coinbase-velas",
      tipo: "crypto",
      simbolo: CRIPTO,
      llave: null,
      url: `${COINBASE_EXCHANGE_API}/products/BTC-USD/candles?granularity=86400`,
      precio: (b) => (Array.isArray(b) && Array.isArray(b[0]) ? b[0][4] : null),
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
  // Las velas alimentan el sparkline, no el precio: no cuentan para cripto.ok.
  const okDe = (tipo: "crypto" | "stock") =>
    proveedores
      .filter((p) => p.tipo === tipo && p.ok && p.proveedor !== "coinbase-velas")
      .map((p) => p.proveedor);
  const criptoOk = okDe("crypto");
  const accionesOk = okDe("stock");

  return {
    region: process.env.VERCEL_REGION ?? null,
    // Con la llave saneada: una que no se puede mandar deja a CoinGecko en la API pública.
    coingeckoPlan: sanearLlaveCoingecko(cgKey).key ? cgPlan : "public",
    cripto: { ok: criptoOk.length > 0, proveedoresOk: criptoOk },
    acciones: { ok: accionesOk.length > 0, proveedoresOk: accionesOk },
    proveedores,
    at: new Date().toISOString(),
  };
}
