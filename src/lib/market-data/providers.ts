/**
 * Proveedores de precios del camino EN VIVO (Vercel). Cada función intenta una fuente y devuelve
 * { price, currency } o null. Con timeout, sin filtrar secretos en logs.
 *
 * Stocks/ETF: la cadena configurada (MARKET_PROVIDER_STOCKS) → AlphaVantage → Yahoo Finance.
 * Cripto: CoinGecko (plan según COINGECKO_API_PLAN), Binance (data-api.binance.vision) y Coinbase,
 * consultados en paralelo por `cadena-cripto.ts`.
 *
 * Los proveedores pagos viven en `vendors/`, que comparte con el colector de GitHub Actions: acá
 * solo se los llama con la env de Vercel.
 */
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  buildChain,
  coingeckoApi,
  fetchWithFallback,
  marketConfigFromEnv,
  COINGECKO_IDS,
  pickCoingeckoMatch,
  sanearLlaveCoingecko,
  type MarketKind,
} from "@/lib/market-data/vendors";

export { COINGECKO_IDS, pickCoingeckoMatch };

export type Quote = {
  price: number;
  currency: string;
  provider: string;
  /** Variación porcentual del día (-/+), si el proveedor la expone. */
  changePct?: number;
};

// 3 s por proveedor; los hits reales responden muy por debajo. En cripto manda además el tope total
// de la consulta en paralelo (cadena-cripto.ts).
const TIMEOUT_MS = 3000;
// CoinGecko desde serverless (cold start + red + endpoints más pesados como /coins/markets) supera
// los 3 s legítimamente → daba "timeout/error". Su propio timeout, más holgado: es una sola llamada
// (no cadena) y cabe de sobra en maxDuration=60. Con la Demo key además responde más rápido/estable.
// Las consultas de precio (cadena-cripto.ts) no lo usan entero: van con el tope total de la cadena.
const COINGECKO_TIMEOUT_MS = 8000;
/** En un lote con límite, lo que pueden tardar los /search antes de pedir los precios. */
const TOPE_BUSQUEDA_LOTE_MS = 1500;

/**
 * Límite que comparten los proveedores de UNA consulta en paralelo (`cadena-cripto.ts`): la hora
 * tope (ms epoch) y la señal que corta a los que sobran cuando otro ya contestó.
 */
export type Limite = { hasta: number; corte: AbortSignal };

/**
 * `timeout` = el proveedor no contestó dentro del tope. `suspendida` = el reloj venció, pero mucho
 * después del tope: la función estuvo congelada en el medio y eso no dice nada del proveedor.
 * `cancelada` = otro proveedor contestó antes; `omitida` = no se llamó, porque ya no quedaba tiempo
 * o porque ya había ganador (no se registra: no hubo llamada).
 */
type EstadoPedido = number | "timeout" | "suspendida" | "network" | "cancelada" | "omitida";
type Pedido = { status: EstadoPedido; ms: number; body: unknown | null };

/** Atraso del reloj, por encima del tope, a partir del cual la función estuvo congelada. */
const ATRASO_SUSPENDIDA_MS = 1500;

/**
 * Fetch con tope propio que SIEMPRE termina: al vencer el tope o cortarse el límite, devuelve sin
 * esperar a que el fetch o la lectura del cuerpo atiendan la señal. Nunca lanza.
 */
async function pedir(
  url: string,
  init: RequestInit | undefined,
  topeMs: number,
  limite?: Limite,
): Promise<Pedido> {
  const tope = limite ? Math.min(topeMs, limite.hasta - Date.now()) : topeMs;
  if (limite?.corte.aborted || tope <= 0) return { status: "omitida", ms: 0, body: null };
  const inicio = Date.now();
  const controller = new AbortController();
  const cancelar = () => controller.abort("cancelada");
  const timer = setTimeout(() => controller.abort("timeout"), tope);
  limite?.corte.addEventListener("abort", cancelar, { once: true });
  const cortado = new Promise<Omit<Pedido, "ms">>((resolve) => {
    controller.signal.addEventListener(
      "abort",
      () => {
        const motivo = controller.signal.reason as "timeout" | "cancelada";
        const congelada = motivo === "timeout" && Date.now() - inicio > tope + ATRASO_SUSPENDIDA_MS;
        resolve({ status: congelada ? "suspendida" : motivo, body: null });
      },
      { once: true },
    );
  });
  const respuesta = (async (): Promise<Omit<Pedido, "ms">> => {
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (!res.ok) return { status: res.status, body: null };
      return { status: res.status, body: await res.json() };
    } catch {
      return { status: "network", body: null };
    }
  })();
  try {
    const r = await Promise.race([cortado, respuesta]);
    return { ...r, ms: Date.now() - inicio };
  } finally {
    clearTimeout(timer);
    limite?.corte.removeEventListener("abort", cancelar);
  }
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function num(v: unknown): number | null {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** `coingecko.key_invalida` se loguea una vez por instancia, no en cada llamada. */
let avisoLlaveInvalida = false;

/**
 * Fetch ÚNICO para CoinGecko. Recibe el PATH (`/simple/price?...`) y le pone host y header según
 * el plan: Demo → api.coingecko.com + x-cg-demo-api-key; Pro (cualquier plan pago) →
 * pro-api.coingecko.com + x-cg-pro-api-key. Sin llave, host público sin header (dev/local).
 * LOGUEA el status HTTP de cada llamada. Mismo contrato que fetchJson: json o null (con timeout).
 * Con `limite`, el tope es lo que quede de la consulta en paralelo.
 */
async function coingeckoFetch(path: string, limite?: Limite): Promise<unknown | null> {
  const env = getServerEnv();
  // Saneada: una llave con un carácter que fetch rechaza en un header lo tiraría con TypeError
  // antes de salir. Si no tiene arreglo, se usa la API pública y se avisa UNA vez, sin el valor.
  const { key, invalida } = sanearLlaveCoingecko(env.COINGECKO_API_KEY);
  if (invalida && !avisoLlaveInvalida) {
    avisoLlaveInvalida = true;
    logger.warn("coingecko.key_invalida", { fallback: "public" });
  }
  const plan = env.COINGECKO_API_PLAN?.trim().toLowerCase() === "pro" ? "pro" : "demo";
  const { base, headers } = coingeckoApi(plan, key);
  const url = `${base}${path}`;
  const endpoint = path.split("?")[0] ?? path; // sin query (no filtra ids ni la key)
  // `auth` es un string NO sensible ("pro"/"demo"/"public") → inequívoco en logs y no lo redacta
  // el scrubber de secretos (a diferencia de un boolean que a veces se tapaba).
  const auth = key ? plan : "public";
  const { status, ms, body } = await pedir(url, { headers }, COINGECKO_TIMEOUT_MS, limite);
  // Instrumentación: status por llamada. 429 = rate limit; el resto, en EstadoPedido.
  if (status === "timeout" || status === "suspendida" || status === "network") {
    logger.warn("coingecko.call", { endpoint, status, ms, auth });
  } else if (status !== "omitida") {
    logger.info("coingecko.call", { endpoint, status, ms, auth });
  }
  return body;
}

/** Como num pero admite 0 y negativos (variación %, que puede caer). */
function signedNum(v: unknown): number | undefined {
  const raw = typeof v === "string" ? parseFloat(v.replace(/%/g, "")) : v;
  const n = typeof raw === "number" ? raw : NaN;
  return Number.isFinite(n) ? n : undefined;
}

// ---------- Stocks / ETF ----------
export async function alphaVantage(symbol: string): Promise<Quote | null> {
  const key = getServerEnv().ALPHA_VANTAGE_KEY;
  if (!key) return null;
  const data = (await fetchJson(
    `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${key}`,
  )) as { "Global Quote"?: Record<string, string> } | null;
  const gq = data?.["Global Quote"];
  const price = gq ? num(gq["05. price"]) : null;
  return price
    ? {
        price,
        currency: "USD",
        provider: "alphavantage",
        changePct: signedNum(gq?.["10. change percent"]),
      }
    : null;
}

export async function yahoo(symbol: string): Promise<Quote | null> {
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; CompoundAscend/1.0)" };
  for (const host of ["query2", "query1"]) {
    const data = (await fetchJson(
      `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
      { headers },
    )) as {
      chart?: {
        result?: {
          meta?: {
            regularMarketPrice?: number;
            currency?: string;
            previousClose?: number;
            chartPreviousClose?: number;
          };
        }[];
      };
    } | null;
    const meta = data?.chart?.result?.[0]?.meta;
    const price = meta ? num(meta.regularMarketPrice) : null;
    if (price) {
      const prev = meta?.previousClose ?? meta?.chartPreviousClose;
      const changePct = prev && prev > 0 ? ((price - prev) / prev) * 100 : undefined;
      return { price, currency: meta?.currency ?? "USD", provider: "yahoo", changePct };
    }
  }
  return null;
}

// ---------- Cripto ----------
/**
 * Como fetchJson, pero devuelve también el status (HTTP, "timeout", "network"…) para loguearlo.
 * Un proveedor que falla en silencio no se puede diagnosticar: así se vio el 451 de Binance.
 */
function fetchConStatus(url: string, limite?: Limite): Promise<Pedido> {
  return pedir(url, undefined, TIMEOUT_MS, limite);
}

/**
 * Host de Binance: el endpoint oficial de SOLO datos de mercado. api.binance.com responde 451
 * desde EE. UU., y Vercel corre en iad1, así que ahí Binance nunca respondió. Lo comparte el
 * diagnóstico, para medir el mismo host que usa la cadena.
 */
export const BINANCE_API = "https://data-api.binance.vision";

/**
 * Binance sigue contestando 200 por los pares que ya no opera, con el último precio que tuvieron
 * (BTCBUSD, retirado, da un BTC de hace años). `closeTime` delata esas respuestas: en un par vivo
 * es la hora actual. Pasado esto, el precio se descarta.
 */
const BINANCE_CONGELADO_MS = 60 * 60 * 1000;

export async function binance(ticker: string, limite?: Limite): Promise<Quote | null> {
  const t = ticker.toUpperCase();
  for (const quote of ["USDT", "USDC", "BUSD"]) {
    // 24hr expone último precio + variación % del día en una sola llamada.
    const { status, ms, body } = await fetchConStatus(
      `${BINANCE_API}/api/v3/ticker/24hr?symbol=${t}${quote}`,
      limite,
    );
    if (status === "omitida") return null;
    logger.info("binance.call", { pair: `${t}${quote}`, status, ms });
    const data = body as {
      lastPrice?: string;
      priceChangePercent?: string;
      closeTime?: number;
    } | null;
    const congelado =
      typeof data?.closeTime === "number" && Date.now() - data.closeTime > BINANCE_CONGELADO_MS;
    const price = data && !congelado ? num(data.lastPrice) : null;
    if (price)
      return {
        price,
        currency: "USD",
        provider: "binance",
        changePct: signedNum(data?.priceChangePercent),
      };
    // Bloqueo por región o rate limit: otro par del mismo host va a dar lo mismo.
    if (status === 451 || status === 403 || status === 429) return null;
  }
  return null;
}

/**
 * Coinbase spot: público, sin llave, y responde desde EE. UU. (donde corre Vercel). Tercer
 * eslabón: no da la variación del día, así que va después de CoinGecko y Binance.
 */
export async function coinbase(ticker: string, limite?: Limite): Promise<Quote | null> {
  const t = ticker.toUpperCase();
  const { status, ms, body } = await fetchConStatus(
    `https://api.coinbase.com/v2/prices/${encodeURIComponent(t)}-USD/spot`,
    limite,
  );
  if (status === "omitida") return null;
  logger.info("coinbase.call", { pair: `${t}-USD`, status, ms });
  const price = num((body as { data?: { amount?: string } } | null)?.data?.amount);
  return price ? { price, currency: "USD", provider: "coinbase" } : null;
}

// COINGECKO_IDS y pickCoingeckoMatch viven en vendors/coingecko.ts (los comparte el colector) y se
// re-exportan arriba para no mover a quien ya los importa de acá.

// Cache en memoria de resoluciones dinámicas (ticker → id | null) para el resto. El valor `null`
// se CACHEA también: un ticker inexistente no debe re-pegar /search en cada consulta (y quemar el
// rate limit del free tier). El TTL evita que un miss por 429 transitorio quede pegado para siempre.
const resolvedIds = new Map<string, { id: string | null; at: number }>();
const RESOLVE_TTL_MS = 6 * 60 * 60 * 1000; // 6 h: los ids de CoinGecko no cambian; refresco holgado.

/**
 * Resuelve el id de CoinGecko para un ticker no listado, vía /search. Cachea el resultado
 * (incluido el miss) con TTL. Un 429/timeout de /search devuelve null desde fetchJson → NO se
 * cachea como miss permanente (se reintenta en la próxima), para no quedar sin precio por un
 * rate-limit puntual. Los tickers curados (COINGECKO_IDS) no pasan por acá.
 */
async function resolveCoingeckoId(ticker: string, limite?: Limite): Promise<string | null> {
  const key = ticker.toUpperCase();
  if (COINGECKO_IDS[key]) return COINGECKO_IDS[key]!;
  const cached = resolvedIds.get(key);
  if (cached && Date.now() - cached.at < RESOLVE_TTL_MS) return cached.id;
  const data = (await coingeckoFetch(`/search?query=${encodeURIComponent(ticker)}`, limite)) as {
    coins?: { id: string; symbol: string; market_cap_rank: number | null }[];
  } | null;
  // fetchJson devuelve null ante error de red / 429 / timeout: NO lo cacheamos como miss (reintenta).
  if (data === null) return null;
  const id = pickCoingeckoMatch(data.coins ?? [], ticker);
  resolvedIds.set(key, { id, at: Date.now() }); // cachea id o miss real (búsqueda que sí respondió)
  return id;
}

export async function coingecko(ticker: string, limite?: Limite): Promise<Quote | null> {
  const id = await resolveCoingeckoId(ticker, limite);
  if (!id) return null;
  const data = (await coingeckoFetch(
    `/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd&include_24hr_change=true`,
    limite,
  )) as Record<string, { usd?: number; usd_24h_change?: number }> | null;
  const row = data?.[id];
  const price = row ? num(row.usd) : null;
  return price
    ? { price, currency: "USD", provider: "coingecko", changePct: signedNum(row?.usd_24h_change) }
    : null;
}

/**
 * Precios de VARIAS cripto en UNA sola llamada a CoinGecko (/simple/price?ids=id1,id2,…). Resuelve
 * cada símbolo a su id (mapa curado; /search solo para no listados, cacheado) y mapea la respuesta
 * de vuelta por SÍMBOLO. Colapsa la ráfaga de N-por-render a 1-2 requests → la Demo key (100/min)
 * sobra. Devuelve solo los que respondieron con precio válido (best-effort).
 *
 * Con `limite`, los /search van a la vez y con un tope menor: un ticker sin listar que cuelga no
 * puede comerse el tiempo de los demás.
 */
export async function coingeckoBatch(
  symbols: string[],
  limite?: Limite,
): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {};
  const idToSymbol = new Map<string, string>();
  const ids: string[] = [];
  const limiteBusqueda = limite && {
    ...limite,
    hasta: Math.min(limite.hasta, Date.now() + TOPE_BUSQUEDA_LOTE_MS),
  };
  const resueltos = await Promise.all(
    symbols.map(async (raw) => {
      const s = raw.trim().toUpperCase();
      return [s, await resolveCoingeckoId(s, limiteBusqueda)] as const;
    }),
  );
  for (const [s, id] of resueltos) {
    if (id && !idToSymbol.has(id)) {
      idToSymbol.set(id, s);
      ids.push(id);
    }
  }
  if (ids.length === 0) return out;
  const data = (await coingeckoFetch(
    `/simple/price?ids=${ids.map(encodeURIComponent).join(",")}&vs_currencies=usd&include_24hr_change=true`,
    limite,
  )) as Record<string, { usd?: number; usd_24h_change?: number }> | null;
  if (!data) return out;
  for (const [id, row] of Object.entries(data)) {
    const s = idToSymbol.get(id);
    const price = s ? num(row?.usd) : null;
    if (s && price)
      out[s] = {
        price,
        currency: "USD",
        provider: "coingecko",
        changePct: signedNum(row?.usd_24h_change),
      };
  }
  return out;
}

/** Máximos de un activo (para el asesor). `athKind` distingue ATH real vs máx. 52 semanas. */
export type Highlights = {
  price: number | null;
  currency: string;
  /** Cuándo se obtuvo el dato (ISO). Del store cuando viene del recolector; null si es vivo. */
  asOf?: string | null;
  high: number | null; // ATH (cripto) o máx. 52 semanas (acción/ETF)
  highDate: string | null; // fecha del máximo (YYYY-MM-DD si el proveedor la da)
  highKind: "ath" | "52w" | null; // qué representa `high` (honestidad por clase de activo)
};

// ---------- Cadena configurada (proveedores pagos, compartida con el colector) ----------

/**
 * La misma capa que usa el colector, con la env de VERCEL. `fetch` se resuelve en cada llamada (no
 * se captura al importar) para que los tests puedan reemplazarlo con vi.stubGlobal.
 */
function vendorDeps() {
  return {
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init)) as typeof fetch,
    warn: (msg: string) => logger.warn("market-data.vendor", { msg }),
  };
}

function vendorConfig() {
  return marketConfigFromEnv(getServerEnv(), (msg) => logger.warn("market-data.config", { msg }));
}

/**
 * Precio de una acción/ETF por la cadena de MARKET_PROVIDER_STOCKS. Sin configurar, esa cadena es
 * Finnhub, así que el comportamiento es el de antes. Es el primer eslabón de STOCK_CHAIN.
 */
export async function configuredStockQuote(symbol: string): Promise<Quote | null> {
  const r = await fetchWithFallback(
    buildChain("stock", vendorConfig(), vendorDeps()),
    [symbol],
    "quotes",
  );
  const row = r.rows[symbol.trim().toUpperCase()];
  if (!row || row.price === null) return null;
  return {
    price: row.price,
    currency: row.currency,
    provider: row.provider,
    changePct: row.changePct,
  };
}

/**
 * Precio + máximo por la cadena configurada del tipo de activo: ATH real en cripto, 52 semanas en
 * acciones/ETF. Es lo que usa getMarketHighlights cuando el store no tiene el dato fresco.
 */
export async function configuredHighlights(
  symbol: string,
  kind: MarketKind,
): Promise<Highlights | null> {
  const r = await fetchWithFallback(
    buildChain(kind, vendorConfig(), vendorDeps()),
    [symbol],
    "highlights",
  );
  const row = r.rows[symbol.trim().toUpperCase()];
  if (!row) return null;
  return {
    price: row.price,
    currency: row.currency,
    high: row.high,
    highDate: row.highDate,
    highKind: row.highKind,
  };
}

// ---------- Historial (serie diaria, para sparkline) ----------

const SPARK_POINTS = 30;

/** Cierres diarios (~1 mes) de un stock/ETF vía Yahoo. [] si no hay datos. */
export async function yahooHistory(symbol: string): Promise<number[]> {
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; CompoundAscend/1.0)" };
  for (const host of ["query2", "query1"]) {
    const data = (await fetchJson(
      `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1mo&interval=1d`,
      { headers },
    )) as {
      chart?: { result?: { indicators?: { quote?: { close?: (number | null)[] }[] } }[] };
    } | null;
    const closes = data?.chart?.result?.[0]?.indicators?.quote?.[0]?.close;
    if (closes) {
      const series = closes.filter((c): c is number => typeof c === "number" && c > 0);
      if (series.length >= 2) return series.slice(-SPARK_POINTS);
    }
  }
  return [];
}

/** Precios diarios (~1 mes) de una cripto vía CoinGecko. [] si no hay datos. */
export async function coingeckoHistory(ticker: string): Promise<number[]> {
  const id = await resolveCoingeckoId(ticker);
  if (!id) return [];
  const data = (await coingeckoFetch(
    `/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=30&interval=daily`,
  )) as { prices?: [number, number][] } | null;
  const series = (data?.prices ?? [])
    .map((p) => p[1])
    .filter((n): n is number => typeof n === "number" && n > 0);
  return series.length >= 2 ? series.slice(-SPARK_POINTS) : [];
}

/**
 * Cierres diarios (30 velas) de una cripto vía Binance (`data-api.binance.vision`, el host que
 * responde desde EE. UU.). Cada vela es un array; el cierre es el índice 4, como string. Mismos
 * pares y mismo criterio que `binance()`: ante 451/403/429 no insiste con otro par del mismo host.
 */
export async function binanceHistory(ticker: string): Promise<number[]> {
  const t = ticker.toUpperCase();
  for (const quote of ["USDT", "USDC", "BUSD"]) {
    const { status, ms, body } = await fetchConStatus(
      `${BINANCE_API}/api/v3/klines?symbol=${t}${quote}&interval=1d&limit=${SPARK_POINTS}`,
    );
    logger.info("binance.call", { endpoint: "klines", pair: `${t}${quote}`, status, ms });
    if (Array.isArray(body)) {
      const series = (body as unknown[])
        .map((k) => num(Array.isArray(k) ? k[4] : null))
        .filter((n): n is number => n !== null);
      if (series.length >= 2) return series.slice(-SPARK_POINTS);
    }
    if (status === 451 || status === 403 || status === 429) return [];
  }
  return [];
}

/** Vela de 1 minuto: apertura (ms epoch) + máximo, mínimo y cierre en USD. */
export type Vela = { openTime: number; high: number; low: number; close: number };

/**
 * Velas de 1 minuto (hasta 60) de una cripto desde `startMs`, vía Binance. Las usa el barrido de
 * alertas de precio para ver los TOQUES entre dos corridas (el máximo/mínimo de la ventana, no
 * solo el precio puntual) sin gastar créditos de CoinGecko. Cada vela es
 * `[openTime, open, high, low, close, ...]`, con los precios como string. Mismos pares y mismo
 * corte que `binanceHistory`: ante 451/403/429 no insiste con otro par del mismo host.
 */
export async function binanceVelas1m(ticker: string, startMs: number): Promise<Vela[]> {
  const t = ticker.toUpperCase();
  for (const quote of ["USDT", "USDC", "BUSD"]) {
    const pair = `${t}${quote}`;
    const { status, ms, body } = await fetchConStatus(
      `${BINANCE_API}/api/v3/klines?symbol=${pair}&interval=1m&startTime=${Math.floor(startMs)}&limit=60`,
    );
    logger.info("binance.call", { endpoint: "klines1m", pair, status, ms });
    if (Array.isArray(body)) {
      const velas: Vela[] = [];
      for (const k of body as unknown[]) {
        if (!Array.isArray(k)) continue;
        const openTime = typeof k[0] === "number" && Number.isFinite(k[0]) ? k[0] : null;
        const high = num(k[2]);
        const low = num(k[3]);
        const close = num(k[4]);
        if (openTime === null || high === null || low === null || close === null) continue;
        velas.push({ openTime, high, low, close });
      }
      if (velas.length > 0) return velas;
    }
    if (status === 451 || status === 403 || status === 429) return [];
  }
  return [];
}

/** Velas diarias de Coinbase Exchange (público, sin llave). */
export const COINBASE_EXCHANGE_API = "https://api.exchange.coinbase.com";

/**
 * Cierres diarios de una cripto vía Coinbase Exchange: tercer respaldo del sparkline. Cada vela es
 * `[time, low, high, open, close, volume]` y vienen de la más nueva a la más vieja: se ordenan por
 * `time` y quedan los últimos 30 cierres.
 */
export async function coinbaseHistory(ticker: string): Promise<number[]> {
  const t = ticker.toUpperCase();
  const { status, ms, body } = await fetchConStatus(
    `${COINBASE_EXCHANGE_API}/products/${encodeURIComponent(t)}-USD/candles?granularity=86400`,
  );
  logger.info("coinbase.call", { endpoint: "candles", pair: `${t}-USD`, status, ms });
  if (!Array.isArray(body)) return [];
  const series = (body as unknown[])
    .filter((v): v is unknown[] => Array.isArray(v) && typeof v[0] === "number")
    .sort((a, b) => (a[0] as number) - (b[0] as number))
    .map((v) => num(v[4]))
    .filter((n): n is number => n !== null);
  return series.length >= 2 ? series.slice(-SPARK_POINTS) : [];
}

export function logProviderMiss(symbol: string, assetType: string): void {
  logger.warn("market-data: sin precio en ningún proveedor", { assetType, len: symbol.length });
}
