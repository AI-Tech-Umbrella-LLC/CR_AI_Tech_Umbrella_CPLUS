/**
 * El último precio guardado de un activo, sin pedírselo a ningún proveedor, y cómo se guarda el de
 * una cripto.
 *
 * Para BTC hay además una clave propia de CONVERSIÓN (`fx:btc-usd`) con la hora del precio. Se
 * escribe junto con la del precio de mercado: el bitcoin que convierte y el que valora inversiones
 * salen de la misma cotización.
 */
import "server-only";
import { after } from "next/server";
import { priceCache, TTL } from "@/lib/market-data/cache";
import { persistMarketPrice } from "@/lib/market-data/persist";
import { isValidPrice, sanitizePrice } from "@/lib/market-data/validity";
import type { AssetType } from "@/lib/market-data";
import type { Quote } from "@/lib/market-data/providers";

const CLAVE_BTC = "fx:btc-usd";

/** Precio de BTC en USD con la hora (ms epoch) en que lo dio el proveedor. */
export type PrecioBtc = { price: number; asOf: number };

/** Último precio de BTC visto por esta instancia: respaldo si el caché venció y la base no contesta. */
let ultimoBtc: PrecioBtc | null = null;

/**
 * Deja `tarea` para después de responder. Va en `after()` para que Vercel no congele la función con
 * la tarea a medias. Fuera de una petición `after()` lanza: devuelve false y decide quien llama.
 */
export function despuesDeResponder(tarea: () => Promise<unknown>): boolean {
  try {
    after(tarea);
    return true;
  } catch {
    return false;
  }
}

/** Guarda una cotización de cripto: caché (memoria y Redis) y market_price_cache. */
export function guardarPrecioCripto(symbol: string, q: Quote): void {
  priceCache.set(`price:crypto:${symbol}`, q, TTL.crypto);
  if (symbol === "BTC" && q.currency === "USD" && isValidPrice(q.price)) {
    ultimoBtc = { price: q.price, asOf: Date.now() };
    priceCache.set(CLAVE_BTC, ultimoBtc, TTL.crypto);
  }
  const ahora = new Date();
  const persistir = async () =>
    persistMarketPrice(symbol, "crypto", q.price, q.currency, q.provider, ahora);
  if (!despuesDeResponder(persistir)) void persistir();
}

export type FilaPrecio = { price: number; currency: string; provider: string; fetchedAt: string };

/**
 * Fila de market_price_cache, de cualquier antigüedad. La clave es símbolo Y tipo: el mismo símbolo
 * puede estar como "stock", "etf" y "crypto" con precios distintos. Cualquier fallo de BD → null.
 */
export async function leerFilaPrecio(
  symbol: string,
  assetType: AssetType,
): Promise<FilaPrecio | null> {
  try {
    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
    const admin = createServiceRoleClient();
    const { data } = await admin
      .from("market_price_cache")
      .select("price, currency, provider, fetched_at")
      .eq("symbol", symbol)
      .eq("asset_type", assetType)
      .maybeSingle();
    if (!data?.fetched_at || !Number.isFinite(Date.parse(data.fetched_at))) return null;
    const price = sanitizePrice(data.price != null ? Number(data.price) : null);
    if (price === null) return null;
    return {
      price,
      currency: data.currency ?? "USD",
      provider: data.provider ?? "store",
      fetchedAt: data.fetched_at,
    };
  } catch {
    return null;
  }
}

/**
 * Último precio conocido de BTC: memoria → Redis → market_price_cache (cualquier antigüedad) → lo
 * último que vio esta instancia. Nunca llama a un proveedor.
 *
 * Lo que sale de la base no se sube al caché: ahí solo entra lo que acaba de dar un proveedor, para
 * que un precio viejo no tape al que refresque otra instancia.
 */
export async function leerBtcGuardado(): Promise<PrecioBtc | null> {
  const enCache = await priceCache.getOrFetch<PrecioBtc | null>(
    CLAVE_BTC,
    TTL.crypto,
    async () => null,
  );
  if (enCache) return enCache;
  const fila = await leerFilaPrecio("BTC", "crypto");
  if (fila?.currency === "USD") {
    const deBase = { price: fila.price, asOf: Date.parse(fila.fetchedAt) };
    if (!ultimoBtc || deBase.asOf >= ultimoBtc.asOf) ultimoBtc = deBase;
  }
  return ultimoBtc;
}
