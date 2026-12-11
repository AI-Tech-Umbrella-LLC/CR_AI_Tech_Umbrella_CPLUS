/**
 * Orquestador de precios: cadena de proveedores con cache y fallback.
 * Stocks/ETF: cadena configurada (MARKET_PROVIDER_STOCKS; Finnhub si no se configura) →
 * AlphaVantage → Yahoo.  Cripto: CoinGecko → Binance → Coinbase.
 */
import "server-only";
import { priceCache, TTL } from "@/lib/market-data/cache";
import {
  configuredStockQuote,
  configuredHighlights,
  alphaVantage,
  yahoo,
  binance,
  coinbase,
  coingecko,
  coingeckoBatch,
  yahooHistory,
  coingeckoHistory,
  binanceHistory,
  coinbaseHistory,
  logProviderMiss,
  type Quote,
  type Highlights,
} from "@/lib/market-data/providers";
import { isValidSymbol } from "@/lib/market-data/symbol";
import { sanitizePrice } from "@/lib/market-data/validity";

export { isValidSymbol };
export type AssetType = "stock" | "etf" | "crypto";
export type MarketPrice = Quote & {
  symbol: string;
  assetType: AssetType;
  cached: boolean;
  /** Solo si el precio salió del store (market_price_cache) y no de un proveedor: su fetched_at. */
  asOf?: string;
};
import { persistMarketPrice } from "@/lib/market-data/persist";

const STOCK_CHAIN = [configuredStockQuote, alphaVantage, yahoo];
const CRYPTO_CHAIN = [coingecko, binance, coinbase];
/** Lo que el batch de CoinGecko no trajo cae acá: la cadena de cripto sin volver a CoinGecko. */
const CRYPTO_CHAIN_SIN_COINGECKO = CRYPTO_CHAIN.filter((p) => p !== coingecko);
/** Antigüedad máxima del store para servir cripto cuando toda la cadena falla. */
const STORE_CRIPTO_MAX_MS = 24 * 60 * 60 * 1000;

/** Primer proveedor de la cadena que da precio, o null. */
async function primeroConPrecio(
  symbol: string,
  chain: ((s: string) => Promise<Quote | null>)[],
): Promise<Quote | null> {
  for (const provider of chain) {
    const q = await provider(symbol);
    if (q) return q;
  }
  return null;
}

// Single-flight: coalesce ráfagas idénticas (mismo set de símbolos en vuelo) → un render = 1 batch,
// no N. Clave = set ordenado; el promise se comparte y se limpia al resolver.
const cryptoBatchInFlight = new Map<string, Promise<Record<string, MarketPrice>>>();

/**
 * Precios de VARIAS cripto en 1-2 llamadas (batch a CoinGecko) — reemplaza la ráfaga de una-por-
 * moneda que colgaba a la Demo key. Sirve los cacheados (TTL corto) y batchea solo los que faltan;
 * cachea + persiste cada resultado. Single-flight: dos renders concurrentes con el mismo set
 * comparten UNA llamada. Devuelve un mapa SÍMBOLO(MAYÚS) → MarketPrice (solo los que respondieron).
 */
export async function getCryptoPricesBatch(
  rawSymbols: string[],
): Promise<Record<string, MarketPrice>> {
  const symbols = [...new Set(rawSymbols.map((s) => s.trim().toUpperCase()).filter(isValidSymbol))];
  const out: Record<string, MarketPrice> = {};

  // 1) Cache hits (por símbolo) → no re-piden.
  const need: string[] = [];
  for (const s of symbols) {
    const cached = priceCache.get<Quote>(`price:crypto:${s}`);
    if (cached) out[s] = { ...cached, symbol: s, assetType: "crypto", cached: true };
    else need.push(s);
  }
  if (need.length === 0) return out;

  // 2) Los que faltan: UNA llamada batch, coalescida por single-flight.
  const key = [...need].sort().join(",");
  let flight = cryptoBatchInFlight.get(key);
  if (!flight) {
    flight = (async () => {
      const quotes = await coingeckoBatch(need);
      // Lo que CoinGecko no trajo (401, 429, timeout, o un id que no conoce) va por la cadena
      // símbolo a símbolo, en paralelo. Antes quedaba sin precio aunque Binance o Coinbase lo
      // tuvieran.
      const faltan = need.filter((s) => !quotes[s]);
      const rescatados = await Promise.all(
        faltan.map(
          async (s) => [s, await primeroConPrecio(s, CRYPTO_CHAIN_SIN_COINGECKO)] as const,
        ),
      );
      for (const [s, q] of rescatados) {
        if (q) quotes[s] = q;
        else logProviderMiss(s, "crypto");
      }
      const mapped: Record<string, MarketPrice> = {};
      for (const [s, q] of Object.entries(quotes)) {
        priceCache.set(`price:crypto:${s}`, q, TTL.crypto);
        persistMarketPrice(s, "crypto", q.price, q.currency, q.provider);
        mapped[s] = { ...q, symbol: s, assetType: "crypto", cached: false };
      }
      return mapped;
    })();
    cryptoBatchInFlight.set(key, flight);
    void flight.finally(() => cryptoBatchInFlight.delete(key));
  }
  Object.assign(out, await flight);
  return out;
}

export async function getMarketPrice(
  rawSymbol: string,
  assetType: AssetType,
): Promise<MarketPrice | null> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!isValidSymbol(symbol)) return null;

  const ttl = assetType === "crypto" ? TTL.crypto : TTL.stock;
  const cacheKey = `price:${assetType}:${symbol}`;
  // L1 síncrono para distinguir "precio en vivo" de cacheado (flag `cached`).
  const hit = priceCache.get<Quote>(cacheKey);
  if (hit) return { ...hit, symbol, assetType, cached: true };

  // Miss: L2 (Redis compartido) → cadena de proveedores, con single-flight por símbolo. Si otra
  // instancia ya lo trajo, esto no vuelve a pegarle al proveedor.
  const chain = assetType === "crypto" ? CRYPTO_CHAIN : STOCK_CHAIN;
  const quote = await priceCache.getOrFetch<Quote | null>(cacheKey, ttl, async () => {
    const q = await primeroConPrecio(symbol, chain);
    if (q) {
      // Persiste en BD para historial y acceso offline (fire-and-forget).
      persistMarketPrice(symbol, assetType, q.price, q.currency, q.provider);
      return q;
    }
    logProviderMiss(symbol, assetType);
    return null;
  });
  if (quote) return { ...quote, symbol, assetType, cached: false };

  // Toda la cadena falló. En cripto, el último precio guardado (lo escribe también el colector de
  // GitHub Actions, que sí alcanza CoinGecko) sirve si tiene menos de 24 h: mejor que un 404. Va
  // marcado `cached` con su `asOf`, y NO se mete al caché en memoria: el próximo pedido vuelve a
  // intentar los proveedores.
  if (assetType === "crypto") return readCryptoPriceFromStore(symbol);
  return null;
}

/**
 * Precio de cripto desde market_price_cache si es de las últimas 24 h; si no, null. Best-effort:
 * cualquier fallo de BD → null.
 */
async function readCryptoPriceFromStore(symbol: string): Promise<MarketPrice | null> {
  try {
    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
    const admin = createServiceRoleClient();
    const { data } = await admin
      .from("market_price_cache")
      .select("price, currency, provider, fetched_at")
      .eq("symbol", symbol)
      .eq("asset_type", "crypto")
      .maybeSingle();
    if (!data?.fetched_at) return null;
    const edad = Date.now() - new Date(data.fetched_at).getTime();
    if (!Number.isFinite(edad) || edad > STORE_CRIPTO_MAX_MS) return null;
    const price = sanitizePrice(data.price != null ? Number(data.price) : null);
    if (price === null) return null;
    return {
      price,
      currency: data.currency ?? "USD",
      provider: data.provider ?? "store",
      symbol,
      assetType: "crypto",
      cached: true,
      asOf: data.fetched_at,
    };
  } catch {
    return null;
  }
}

/** Primera serie cripto con ≥ 2 puntos: CoinGecko → Binance → Coinbase. */
async function cryptoHistory(symbol: string): Promise<number[]> {
  for (const history of [coingeckoHistory, binanceHistory, coinbaseHistory]) {
    const series = await history(symbol);
    if (series.length >= 2) return series;
  }
  return [];
}

/**
 * Serie diaria (~1 mes) para el sparkline del Monitor. Best-effort: Yahoo para
 * stock/ETF; para cripto CoinGecko → Binance → Coinbase (desde Vercel CoinGecko puede
 * fallar y la línea de 30 días quedaba vacía); [] si no hay datos. Cacheada aparte del
 * precio (TTL más largo) porque cambia poco intradía.
 */
export async function getMarketSparkline(
  rawSymbol: string,
  assetType: AssetType,
): Promise<number[]> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!isValidSymbol(symbol)) return [];

  const cacheKey = `spark:${assetType}:${symbol}`;
  const cached = priceCache.get<number[]>(cacheKey);
  if (cached) return cached;

  const series = assetType === "crypto" ? await cryptoHistory(symbol) : await yahooHistory(symbol);
  if (series.length >= 2) priceCache.set(cacheKey, series, TTL.sparkline);
  return series;
}

export type { Highlights };

/**
 * Máximos + precio para el asesor: cripto → ATH real (CoinGecko); acción/ETF → máximo de 52 semanas
 * (Finnhub), etiquetado como tal (NO como ATH). Cacheado con el mismo TTL que el precio para no
 * sumar latencia/503, y best-effort: si el proveedor no responde en el timeout, devuelve null y el
 * llamador lo dice. NUNCA inventa el máximo.
 */
export async function getMarketHighlights(
  rawSymbol: string,
  assetType: AssetType,
): Promise<Highlights | null> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!isValidSymbol(symbol)) return null;
  const freshKey = `highlights:${assetType}:${symbol}`;
  const staleKey = `highlights:stale:${assetType}:${symbol}`;

  // 1) Caché en memoria (TTL de horas) → hit ⇒ 0 red.
  const cached = priceCache.get<Highlights>(freshKey);
  if (cached) return cached;

  // 2) STORE persistente (market_price_cache, poblado por el recolector/cron): la fuente NORMAL.
  //    Trae precio + ATH con su fecha; `asOf` = fetched_at para que la UI/AI marquen la frescura.
  //    Esto elimina el fetch en vivo por consulta (que fallaba desde serverless).
  const fromStore = await readHighlightsFromStore(symbol, assetType);
  if (fromStore && (fromStore.price !== null || fromStore.high !== null)) {
    priceCache.set(freshKey, fromStore, TTL.highlights);
    priceCache.set(staleKey, fromStore, TTL.highlightsStale);
    return fromStore;
  }

  // 3) ÚLTIMO RECURSO: fetch en vivo (si el store aún no tiene el símbolo). Con dato bueno cachea.
  const h = await configuredHighlights(symbol, assetType === "crypto" ? "crypto" : "stock");
  if (h && (h.price !== null || h.high !== null)) {
    priceCache.set(freshKey, h, TTL.highlights);
    priceCache.set(staleKey, h, TTL.highlightsStale);
    return h;
  }

  // 4) Fallo → el "último bueno" en memoria si existe; si no, null (mensaje honesto).
  return priceCache.get<Highlights>(staleKey) ?? h ?? null;
}

/**
 * Lee precio + ATH de una posición desde el STORE (market_price_cache). Devuelve null si no hay fila.
 * `asOf` = fetched_at (frescura). Best-effort: cualquier fallo de BD → null (se cae al fetch en vivo).
 */
async function readHighlightsFromStore(
  symbol: string,
  assetType: AssetType,
): Promise<Highlights | null> {
  try {
    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
    const admin = createServiceRoleClient();
    const { data } = await admin
      .from("market_price_cache")
      .select("price, currency, ath_usd, ath_date, high_kind, fetched_at")
      .eq("symbol", symbol)
      .eq("asset_type", assetType)
      .maybeSingle();
    if (!data) return null;
    // INTEGRIDAD: un precio/máximo guardado que no sea >0 es basura (nunca debió entrar, pero si
    // quedó de antes NO lo propagamos): se lee como null → el AI/UI dicen "sin dato", jamás "$0".
    const price = sanitizePrice(data.price != null ? Number(data.price) : null);
    const high = sanitizePrice(data.ath_usd != null ? Number(data.ath_usd) : null);
    const kind = data.high_kind === "ath" ? "ath" : data.high_kind === "52w" ? "52w" : null;
    return {
      price,
      currency: data.currency ?? "USD",
      asOf: data.fetched_at ?? null,
      high,
      highDate: high !== null ? (data.ath_date ?? null) : null,
      highKind: high !== null ? kind : null,
    };
  } catch {
    return null;
  }
}

export type SymbolResult = { symbol: string; description: string };

/** Búsqueda de símbolos (Finnhub → AlphaVantage), cacheada 5 min. */
export async function searchSymbols(query: string): Promise<SymbolResult[]> {
  const q = query.trim();
  if (q.length < 1 || q.length > 40) return [];
  const cacheKey = `search:${q.toLowerCase()}`;
  return priceCache.getOrFetch<SymbolResult[]>(cacheKey, TTL.search, () => searchFinnhub(q));
}

async function searchFinnhub(q: string): Promise<SymbolResult[]> {
  const { getServerEnv } = await import("@/lib/env");
  const token = getServerEnv().FINNHUB_TOKEN;
  if (!token) return [];
  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/search?q=${encodeURIComponent(q)}&token=${token}`,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { result?: { symbol: string; description: string }[] };
    return (data.result ?? [])
      .slice(0, 10)
      .map((r) => ({ symbol: r.symbol, description: r.description }));
  } catch {
    return [];
  }
}
