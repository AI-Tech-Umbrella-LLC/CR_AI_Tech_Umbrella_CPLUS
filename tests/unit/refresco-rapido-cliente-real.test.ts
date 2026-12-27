/**
 * El refresco por minuto con el cliente REAL de Supabase y la red simulada: cripto y acciones se
 * guardan a la vez y las dos escrituras tienen que salir. `refresco-rapido.test.ts` usa una base
 * simulada, que no puede ver una falla del cliente.
 */
import { expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    FINNHUB_TOKEN: "tkn-prueba",
    SUPABASE_SERVICE_ROLE_KEY: "llave-de-prueba",
  }),
}));

/** Martes 5-ene-2027, 10:05 en Nueva York: mercado abierto y minuto múltiplo de 5. */
const ABIERTO = Date.parse("2027-01-05T15:05:00Z");
const PRECIOS: Record<string, number> = { VOO: 500, AAPL: 200 };

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

it("guarda cripto, acciones y ETF en la misma corrida", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://base.prueba");
  const guardado: string[] = [];
  const red = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "base.prueba") {
      if (init?.method === "POST") {
        const filas = JSON.parse(String(init.body)) as Record<string, unknown>[];
        guardado.push(...filas.map((f) => `${f.asset_type}:${f.symbol}=${f.price}`));
        return new Response(null, { status: 201 });
      }
      return json(
        url.pathname.endsWith("/investment_holdings")
          ? [
              { symbol: "VOO", asset_type: "etf" },
              { symbol: "VOO", asset_type: "accion" },
              { symbol: "AAPL", asset_type: "accion" },
            ]
          : [],
      );
    }
    if (url.pathname === "/api/v3/ticker/price") return json([{ symbol: "BTCUSDT", price: "1" }]);
    if (url.pathname === "/api/v3/ticker/24hr")
      return json([
        { symbol: "BTCUSDT", lastPrice: "50000", priceChangePercent: "1", closeTime: ABIERTO },
      ]);
    if (url.hostname === "finnhub.io")
      return json({ c: PRECIOS[url.searchParams.get("symbol") ?? ""], dp: 1, t: ABIERTO / 1000 });
    throw new Error(`llamada inesperada: ${url.hostname}`);
  }) as typeof fetch;
  vi.stubGlobal("fetch", red);
  // Node 20 (el del CI) no trae `WebSocket`, y sin él el cliente de Supabase no se puede crear. Acá no
  // se abre ninguno.
  vi.stubGlobal("WebSocket", class {});
  try {
    const { refrescarPrecios } = await import("@/lib/market-data/refresco-rapido");
    const r = await refrescarPrecios({ fetch: red, ahora: () => ABIERTO, redis: null });
    expect(r).toMatchObject({ cripto: { escritos: 1 }, acciones: { escritos: 3 } });
    expect(guardado.sort()).toEqual([
      "crypto:BTC=50000",
      "etf:VOO=500",
      "stock:AAPL=200",
      "stock:VOO=500",
    ]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
