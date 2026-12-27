import "server-only";

/**
 * Persiste un precio obtenido de un proveedor externo en market_price_cache.
 * Best-effort: los errores se registran en el log y no propagan; la promesa nunca rechaza.
 * Solo service-role puede escribir en esta tabla.
 */
import { logger } from "@/lib/logger";
import type { AssetType } from "@/lib/market-data";

export async function persistMarketPrice(
  symbol: string,
  assetType: AssetType,
  price: number,
  currency: string,
  provider: string,
  /** Cuándo lo dio el proveedor: de esto depende hasta cuándo vale (`vigencia.ts`). */
  fetchedAt: Date = new Date(),
): Promise<void> {
  try {
    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
    const supabase = createServiceRoleClient();
    const ttl = assetType === "crypto" ? 300 : 60;
    await supabase.from("market_price_cache").upsert(
      {
        symbol: symbol.toUpperCase(),
        asset_type: assetType,
        price,
        currency,
        provider,
        fetched_at: fetchedAt.toISOString(),
        ttl_seconds: ttl,
      },
      { onConflict: "symbol,asset_type" },
    );
  } catch (err) {
    logger.warn("persistMarketPrice: no se pudo guardar el precio", {
      symbol,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}
