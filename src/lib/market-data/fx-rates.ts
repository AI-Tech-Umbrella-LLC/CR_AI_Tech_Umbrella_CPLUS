/**
 * Tasas de cambio en vivo (unidades por 1 USD), con cache y respaldo estático.
 *
 * Cadena de proveedores sin API key, ambos soportan CRC/COP:
 *   1) open.er-api.com   2) currency-api (fawazahmed, vía jsDelivr).
 * Si ambos fallan, se usan las tasas estáticas de `FX_PER_USD` (sin cachear,
 * para reintentar en la próxima carga). Las divisas no se mueven rápido: TTL 6 h.
 *
 * Uso: `const rates = await getFxRates(); convertCurrency(x, from, to, rates)`.
 */
import "server-only";
import { cache } from "react";
import { priceCache, TTL } from "@/lib/market-data/cache";
import {
  despuesDeResponder,
  leerBtcGuardado,
  type PrecioBtc,
} from "@/lib/market-data/cripto-guardado";
import { FX_PER_USD, completeRateTable, btcPerUsd } from "@/lib/fx";
import { logger } from "@/lib/logger";

const CACHE_KEY = "fx:usd";
const TTL_SECONDS = 6 * 60 * 60;
const TIMEOUT_MS = 6000;

async function fetchJson(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** open.er-api.com → { result: "success", rates: { USD:1, CRC:..., ... } } */
async function erApi(): Promise<Record<string, number> | null> {
  const data = (await fetchJson("https://open.er-api.com/v6/latest/USD")) as {
    result?: string;
    rates?: Record<string, number>;
  } | null;
  return data?.result === "success" && data.rates ? data.rates : null;
}

/** currency-api → { usd: { crc:..., eur:... } } (claves en minúscula). */
async function currencyApi(): Promise<Record<string, number> | null> {
  const data = (await fetchJson(
    "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
  )) as { usd?: Record<string, number> } | null;
  if (!data?.usd) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(data.usd)) out[k.toUpperCase()] = v;
  return out;
}

/**
 * Tasas FIAT (por USD). Cacheada 6 h (las divisas no se mueven rápido). Nunca lanza: ante
 * fallo total devuelve el respaldo estático. BTC NO se cachea aquí (se mueve rápido): lo añade
 * getFxRates.
 */
async function _getFiatRates(): Promise<Record<string, number>> {
  const cached = priceCache.get<Record<string, number>>(CACHE_KEY);
  if (cached) return cached;

  for (const provider of [erApi, currencyApi]) {
    const raw = await provider();
    if (raw) {
      const table = completeRateTable(raw);
      priceCache.set(CACHE_KEY, table, TTL_SECONDS);
      return table;
    }
  }

  logger.warn("fx-rates: proveedores sin respuesta; usando tasas estáticas");
  return { ...FX_PER_USD };
}

/** Con más de esto, el precio de BTC se sirve igual y se manda a refrescar. */
const BTC_FRESCO_MS = 60 * 1000;

let refrescoEnVuelo: Promise<PrecioBtc | null> | null = null;
let ultimoRefresco = -Infinity;

/**
 * Pide el precio de BTC a los proveedores y devuelve lo mejor que haya quedado. Una sola corrida a
 * la vez por instancia y, si falla, no se repite hasta pasado `BTC_FRESCO_MS`: con los proveedores
 * caídos, cada visita no vuelve a pedirles.
 */
function refrescarBtc(): Promise<PrecioBtc | null> {
  refrescoEnVuelo ??= correrRefresco().finally(() => {
    refrescoEnVuelo = null;
  });
  return refrescoEnVuelo;
}

async function correrRefresco(): Promise<PrecioBtc | null> {
  // Se vuelve a leer: entre que se programó y ahora, otra visita u otra instancia pudo refrescar.
  const antes = await leerBtcGuardado();
  const edadMs = antes ? Date.now() - antes.asOf : Infinity;
  if (edadMs <= BTC_FRESCO_MS || Date.now() - ultimoRefresco < BTC_FRESCO_MS) return antes;
  ultimoRefresco = Date.now();
  const { getMarketPrice, refrescarBtcSinCoingecko } = await import("@/lib/market-data");
  // CoinGecko tiene cuota mensual: entra solo cuando nadie trajo BTC en los últimos 5 minutos, el
  // mismo ritmo que ya marcaba el caché. En el medio alcanza con Binance y Coinbase.
  if (edadMs >= TTL.crypto * 1000) await getMarketPrice("BTC", "crypto");
  else await refrescarBtcSinCoingecko();
  return leerBtcGuardado();
}

export type BtcUsdInfo = {
  usdPrice: number | null;
  perUsd: number;
  /** El precio tiene más de 5 minutos, o no hay ninguno y se usa el fijo. */
  stale: boolean;
  /** Hora del precio (ISO); null si es el fijo. */
  asOf: string | null;
};

/**
 * BTC/USD para CONVERTIR, sin esperar a un proveedor: responde con el último precio conocido (el
 * mismo que valora el portafolio), de la edad que sea, y si pasa del minuto lo refresca después de
 * responder. Solo espera si nunca se guardó un precio (con el tope de la cadena) o fuera de una
 * petición, donde no hay un «después». Nunca lanza.
 */
async function _getBtcUsdInfo(): Promise<BtcUsdInfo> {
  let btc = await leerBtcGuardado();
  if (!btc) {
    btc = await refrescarBtc().catch(() => null);
  } else if (Date.now() - btc.asOf > BTC_FRESCO_MS) {
    const programado = despuesDeResponder(async () => {
      await refrescarBtc();
      await priceCache.whenIdle();
    });
    if (!programado) btc = (await refrescarBtc().catch(() => null)) ?? btc;
  }

  if (!btc) logger.error("fx-rates: BTC sin ningún precio guardado; se usa la tasa fija");
  const vigente = btc !== null && Date.now() - btc.asOf <= TTL.crypto * 1000;
  const { rate, stale } = btcPerUsd(btc?.price, vigente);
  return {
    usdPrice: btc?.price ?? null,
    perUsd: rate,
    stale,
    asOf: btc ? new Date(btc.asOf).toISOString() : null,
  };
}

/** Dedup por request: la misma respuesta para toda la pantalla. */
export const getBtcUsdInfo = cache(_getBtcUsdInfo);

/**
 * Tabla de tasas (por USD) lista para `convertCurrency`: fiat (cache 6 h) + el último BTC conocido.
 * Nunca lanza.
 */
async function _getFxRates(): Promise<Record<string, number>> {
  const fiat = await _getFiatRates();
  const { perUsd } = await getBtcUsdInfo();
  return { ...fiat, BTC: perUsd };
}

/** Dedup por request (React cache): se llamaba getFxRates varias veces por render. */
export const getFxRates = cache(_getFxRates);
