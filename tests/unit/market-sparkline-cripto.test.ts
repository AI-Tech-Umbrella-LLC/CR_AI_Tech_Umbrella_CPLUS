/**
 * Sparkline cripto (línea de 30 días del Monitor). Desde Vercel CoinGecko sale vacío, así que la
 * serie cae a Binance (klines) y después a Coinbase Exchange (candles). Se prueba con fetch
 * mockeado: el orden de la cadena, que 451 no insiste con otros pares, el orden de las velas de
 * Coinbase (vienen de la más nueva a la más vieja) y que solo se cachea una serie de ≥ 2 puntos.
 *
 * El caché es global al proceso: cada test usa su propio símbolo (de los curados, sin /search).
 */
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ COINGECKO_API_KEY: "cg-demo", COINGECKO_API_PLAN: "demo" }),
}));
vi.mock("@/lib/market-data/persist", () => ({ persistMarketPrice: vi.fn() }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

import { binanceHistory, coinbaseHistory } from "@/lib/market-data/providers";
import { getMarketSparkline } from "@/lib/market-data";
import { diagnosticarProveedores } from "@/lib/market-data/diagnostico";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const DIA = 86_400;
/** n velas de Binance (más vieja primero), cierre (índice 4) = 100 + i, como string. */
const klines = (n: number) =>
  Array.from({ length: n }, (_, i) => [i * DIA * 1000, "1", "2", "0.5", String(100 + i), "9"]);
/** n velas de Coinbase, de la MÁS NUEVA a la más vieja; cierre (índice 4) = 200 + día. */
const candles = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const dia = n - 1 - i;
    return [dia * DIA, 1, 2, 1.5, 200 + dia, 10];
  });
/** market_chart de CoinGecko con n puntos (precio = 300 + i). */
const marketChart = (n: number) => ({
  prices: Array.from({ length: n }, (_, i) => [i * DIA * 1000, 300 + i]),
});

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
const de = (fragmento: string) => urls.filter((u) => u.includes(fragmento));

afterEach(() => {
  vi.unstubAllGlobals();
  log.info.mockClear();
});

describe("binanceHistory", () => {
  it("klines de data-api.binance.vision, cierre = índice 4, últimos 30", async () => {
    red((u) => (u.includes("klines") ? json(200, klines(30)) : json(404, {})));
    const serie = await binanceHistory("btc");
    expect(serie).toHaveLength(30);
    expect(serie[0]).toBe(100);
    expect(serie[29]).toBe(129);
    expect(urls[0]).toBe(
      "https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=30",
    );
    expect(log.info).toHaveBeenCalledWith("binance.call", {
      endpoint: "klines",
      pair: "BTCUSDT",
      status: 200,
      ms: expect.any(Number),
    });
  });

  it.each([451, 403, 429])("%i → no insiste con otros pares", async (status) => {
    red(() => json(status, { msg: "x" }));
    expect(await binanceHistory("ETH")).toEqual([]);
    expect(de("klines")).toHaveLength(1);
  });

  it("par inexistente (400) → prueba el siguiente par", async () => {
    red((u) => (u.includes("symbol=ONDOUSDC") ? json(200, klines(5)) : json(400, {})));
    expect(await binanceHistory("ONDO")).toEqual([100, 101, 102, 103, 104]);
    expect(de("klines").map((u) => u.match(/symbol=(\w+)/)?.[1])).toEqual(["ONDOUSDT", "ONDOUSDC"]);
  });

  it("serie corta (1 vela) en los tres pares → []", async () => {
    red(() => json(200, klines(1)));
    expect(await binanceHistory("SUI")).toEqual([]);
    expect(de("klines")).toHaveLength(3);
  });
});

describe("coinbaseHistory", () => {
  it("ordena de la más vieja a la más nueva y se queda con los últimos 30 cierres", async () => {
    red((u) => (u.includes("/candles") ? json(200, candles(40)) : json(404, {})));
    const serie = await coinbaseHistory("btc");
    expect(urls[0]).toBe(
      "https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400",
    );
    expect(serie).toHaveLength(30);
    expect(serie[0]).toBe(210); // día 10 de 0..39
    expect(serie[29]).toBe(239); // el más nuevo, al final
    expect([...serie].sort((a, b) => a - b)).toEqual(serie);
  });

  it("descarta filas mal formadas; menos de 2 cierres → []", async () => {
    red(() => json(200, [[DIA, 1, 2, 1, 205, 1], "basura", [null, 1, 2, 1, 9, 1]]));
    expect(await coinbaseHistory("ETH")).toEqual([]);
  });

  it("error HTTP → []", async () => {
    red(() => json(404, { message: "NotFound" }));
    expect(await coinbaseHistory("XYZ")).toEqual([]);
  });
});

describe("getMarketSparkline cripto: CoinGecko → Binance → Coinbase", () => {
  it("CoinGecko responde: no llama a los respaldos", async () => {
    red((u) => (u.includes("market_chart") ? json(200, marketChart(31)) : json(500, {})));
    const serie = await getMarketSparkline("SOL", "crypto");
    expect(serie).toHaveLength(30);
    expect(serie[29]).toBe(330);
    expect(de("klines")).toHaveLength(0);
    expect(de("/candles")).toHaveLength(0);
  });

  it("CoinGecko falla y Binance 451 → Coinbase", async () => {
    red((u) => {
      if (u.includes("coingecko.com")) return json(401, {});
      if (u.includes("binance")) return json(451, { msg: "restricted location" });
      if (u.includes("/candles")) return json(200, candles(30));
      return json(404, {});
    });
    const serie = await getMarketSparkline("XRP", "crypto");
    expect(serie).toHaveLength(30);
    expect(serie[0]).toBe(200);
    expect(serie[29]).toBe(229);
    // Orden de la cadena: CoinGecko, Binance (un solo par), Coinbase.
    const orden = urls.map((u) =>
      u.includes("coingecko") ? "cg" : u.includes("binance") ? "bn" : "cb",
    );
    expect(orden).toEqual(["cg", "bn", "cb"]);
  });

  it("CoinGecko con 1 punto (serie corta) → Binance", async () => {
    red((u) => {
      if (u.includes("market_chart")) return json(200, marketChart(1));
      if (u.includes("klines")) return json(200, klines(30));
      return json(404, {});
    });
    const serie = await getMarketSparkline("ADA", "crypto");
    expect(serie[0]).toBe(100);
    expect(de("/candles")).toHaveLength(0);
  });

  it("serie de ≥ 2 puntos se cachea: la segunda vez no sale a la red", async () => {
    red((u) => (u.includes("klines") ? json(200, klines(30)) : json(500, {})));
    const primera = await getMarketSparkline("AVAX", "crypto");
    const llamadas = urls.length;
    expect(await getMarketSparkline("AVAX", "crypto")).toEqual(primera);
    expect(urls).toHaveLength(llamadas);
  });

  it("todas cortas → [] y NO se cachea (la próxima vez reintenta)", async () => {
    red((u) => {
      if (u.includes("market_chart")) return json(200, marketChart(1));
      if (u.includes("klines")) return json(200, klines(1));
      if (u.includes("/candles")) return json(200, candles(1));
      return json(404, {});
    });
    expect(await getMarketSparkline("DOGE", "crypto")).toEqual([]);
    const llamadas = urls.length;
    expect(await getMarketSparkline("DOGE", "crypto")).toEqual([]);
    expect(urls.length).toBeGreaterThan(llamadas);
  });
});

describe("diagnóstico: coinbase-velas", () => {
  it("sondea las velas desde donde corre, sin contar para cripto.ok", async () => {
    red((u) => (u.includes("/candles") ? json(200, candles(2)) : json(503, {})));
    const d = await diagnosticarProveedores();
    const velas = d.proveedores.find((p) => p.proveedor === "coinbase-velas");
    expect(velas).toMatchObject({ tipo: "crypto", status: 200, ok: true, precio: 201 });
    expect(d.cripto).toEqual({ ok: false, proveedoresOk: [] });
    expect(JSON.stringify(d)).not.toMatch(/https?:\/\//);
  });
});
