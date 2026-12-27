/**
 * Cripto desde Vercel (iad1, EE. UU.): CoinGecko puede fallar (401/429/timeout) y api.binance.com
 * responde 451. Lo que se prueba acá, con fetch mockeado:
 *  - Binance va por data-api.binance.vision, loguea el status y ante 451 no insiste con otros pares.
 *  - Coinbase spot es el tercer eslabón.
 *  - El batch cae a la cadena por símbolo sin repetir CoinGecko.
 *  - getMarketPrice cae al store si tiene < 24 h; si no, null.
 *
 * El caché de precios es global al proceso: cada test usa símbolos propios.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ COINGECKO_API_KEY: "cg-demo", COINGECKO_API_PLAN: "demo" }),
}));
vi.mock("@/lib/market-data/persist", () => ({ persistMarketPrice: vi.fn() }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

/** Fila de market_price_cache que devuelve el service-role (null = no hay). */
const store = vi.hoisted(() => ({
  row: null as null | { price: number; currency: string; provider: string; fetched_at: string },
  consultas: 0,
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => {
        store.consultas++;
        return { data: store.row, error: null };
      },
    };
    return { from: () => q };
  },
}));

import { binance, coinbase } from "@/lib/market-data/providers";
import { getCryptoPricesBatch, getMarketPrice } from "@/lib/market-data";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Ruta = (url: string) => Response;
let urls: string[] = [];
function red(ruta: Ruta) {
  urls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (u: string | URL) => {
      urls.push(String(u));
      return ruta(String(u));
    }),
  );
}
const de = (host: string) => urls.filter((u) => u.includes(host));

// Respuestas tipo, como las vio Vercel el 10-dic.
const CG_401 = json(401, { status: { error_code: 10002, error_message: "invalid key" } });
const BINANCE_451 = json(451, { code: 0, msg: "Service unavailable from a restricted location" });
const coinbaseOk = (amount: string) => json(200, { data: { amount, base: "X", currency: "USD" } });

beforeEach(() => {
  store.row = null;
  store.consultas = 0;
  log.info.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("binance()", () => {
  it("usa data-api.binance.vision, no api.binance.com", async () => {
    red(() => json(200, { lastPrice: "97000.5", priceChangePercent: "-1.25" }));
    const q = await binance("btc");
    expect(q).toEqual({ price: 97000.5, currency: "USD", provider: "binance", changePct: -1.25 });
    expect(urls[0]).toBe("https://data-api.binance.vision/api/v3/ticker/24hr?symbol=BTCUSDT");
    expect(urls.some((u) => u.includes("api.binance.com"))).toBe(false);
  });

  it("451: null, loguea el status y no prueba USDC/BUSD", async () => {
    red(() => BINANCE_451);
    expect(await binance("ETH")).toBeNull();
    expect(urls).toHaveLength(1);
    expect(log.info).toHaveBeenCalledWith("binance.call", {
      pair: "ETHUSDT",
      status: 451,
      ms: expect.any(Number),
    });
  });

  it("par inexistente (400): sigue con el siguiente par", async () => {
    red((u) => (u.endsWith("USDT") ? json(400, { code: -1121 }) : json(200, { lastPrice: "1.5" })));
    const q = await binance("FOO");
    expect(q?.price).toBe(1.5);
    expect(urls.map((u) => u.split("symbol=")[1])).toEqual(["FOOUSDT", "FOOUSDC"]);
  });
});

describe("coinbase()", () => {
  it("lee data.amount del spot en USD", async () => {
    red(() => coinbaseOk("3100.42"));
    expect(await coinbase("eth")).toEqual({
      price: 3100.42,
      currency: "USD",
      provider: "coinbase",
    });
    expect(urls[0]).toBe("https://api.coinbase.com/v2/prices/ETH-USD/spot");
    expect(log.info).toHaveBeenCalledWith("coinbase.call", {
      pair: "ETH-USD",
      status: 200,
      ms: expect.any(Number),
    });
  });

  it("404 (moneda que no lista) → null", async () => {
    red(() => json(404, { errors: [{ id: "not_found" }] }));
    expect(await coinbase("KMNO")).toBeNull();
  });
});

describe("getMarketPrice · cripto", () => {
  it("CoinGecko 401 + Binance 451 → precio de Coinbase", async () => {
    red((u) =>
      u.includes("coingecko") ? CG_401 : u.includes("binance") ? BINANCE_451 : coinbaseOk("150.1"),
    );
    const p = await getMarketPrice("SOL", "crypto");
    expect(p).toMatchObject({ symbol: "SOL", price: 150.1, provider: "coinbase", cached: false });
    expect(de("coingecko")).toHaveLength(1);
    expect(de("binance")).toHaveLength(1); // el 451 corta: no USDC ni BUSD
    expect(store.consultas).toBe(0); // hubo precio: no hace falta el store
  });

  it("toda la cadena falla y el store tiene < 24 h → precio guardado, marcado con asOf", async () => {
    red((u) =>
      u.includes("coingecko") ? CG_401 : u.includes("binance") ? BINANCE_451 : json(503, {}),
    );
    const hace2h = new Date(Date.now() - 2 * 3600_000).toISOString();
    store.row = { price: 0.61, currency: "USD", provider: "coingecko", fetched_at: hace2h };
    const p = await getMarketPrice("XRP", "crypto");
    expect(p).toEqual({
      price: 0.61,
      currency: "USD",
      provider: "coingecko",
      symbol: "XRP",
      assetType: "crypto",
      cached: true,
      asOf: hace2h,
    });
  });

  it("el precio del store NO queda en el caché: el próximo pedido vuelve a los proveedores", async () => {
    red((u) =>
      u.includes("coingecko") ? CG_401 : u.includes("binance") ? BINANCE_451 : json(503, {}),
    );
    store.row = {
      price: 0.4,
      currency: "USD",
      provider: "coingecko",
      fetched_at: new Date(Date.now() - 3600_000).toISOString(),
    };
    await getMarketPrice("ADA", "crypto");
    red((u) => (u.includes("coinbase") ? coinbaseOk("0.45") : json(503, {})));
    const p = await getMarketPrice("ADA", "crypto");
    expect(p).toMatchObject({ price: 0.45, provider: "coinbase", cached: false });
  });

  it("store de más de 24 h → null (no un precio viejo)", async () => {
    red(() => json(503, {}));
    store.row = {
      price: 0.2,
      currency: "USD",
      provider: "coingecko",
      fetched_at: new Date(Date.now() - 30 * 3600_000).toISOString(),
    };
    expect(await getMarketPrice("DOGE", "crypto")).toBeNull();
  });

  it("store con precio basura (0) → null", async () => {
    red(() => json(503, {}));
    store.row = { price: 0, currency: "USD", provider: "x", fetched_at: new Date().toISOString() };
    expect(await getMarketPrice("LINK", "crypto")).toBeNull();
  });

  it("acciones: sin precio en vivo ni guardado → null (su respaldo, en cadena-acciones.test.ts)", async () => {
    red(() => json(503, {}));
    expect(await getMarketPrice("ZZZZ", "stock")).toBeNull();
    expect(store.consultas).toBe(1);
  });
});

describe("getCryptoPricesBatch · lo que CoinGecko no trae cae a la cadena", () => {
  it("batch de CoinGecko 401 → cada símbolo por Binance/Coinbase, sin repetir CoinGecko", async () => {
    red((u) => {
      if (u.includes("coingecko")) return CG_401;
      if (u.includes("binance")) return BINANCE_451;
      if (u.includes("/DOT-USD/")) return coinbaseOk("7.1");
      if (u.includes("/LTC-USD/")) return coinbaseOk("88.8");
      return json(404, {});
    });
    const out = await getCryptoPricesBatch(["DOT", "LTC"]);
    expect(out.DOT).toMatchObject({ price: 7.1, provider: "coinbase", cached: false });
    expect(out.LTC).toMatchObject({ price: 88.8, provider: "coinbase", cached: false });
    expect(de("coingecko")).toHaveLength(1); // solo el batch
    expect(de("coingecko")[0]).toContain("/simple/price?ids=");
  });

  it("batch parcial: lo que sí vino de CoinGecko no se vuelve a pedir", async () => {
    red((u) => {
      if (u.includes("coingecko")) return json(200, { tron: { usd: 0.25, usd_24h_change: 1 } });
      if (u.includes("binance")) return json(200, { lastPrice: "6.5", priceChangePercent: "2" });
      return json(404, {});
    });
    const out = await getCryptoPricesBatch(["TRX", "APT"]);
    expect(out.TRX).toMatchObject({ price: 0.25, provider: "coingecko" });
    expect(out.APT).toMatchObject({ price: 6.5, provider: "binance" });
    expect(de("binance").every((u) => u.includes("APT"))).toBe(true);
    expect(de("coinbase")).toHaveLength(0);
  });

  it("nadie tiene precio → ese símbolo falta en el resultado (no $0)", async () => {
    red((u) =>
      u.includes("coingecko") ? CG_401 : u.includes("binance") ? BINANCE_451 : json(404, {}),
    );
    const out = await getCryptoPricesBatch(["SUI"]);
    expect(out).toEqual({});
  });
});
