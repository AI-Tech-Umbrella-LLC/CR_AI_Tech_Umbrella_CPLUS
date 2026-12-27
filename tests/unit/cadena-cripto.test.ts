/**
 * Cadena de cripto en paralelo (`cadena-cripto.ts`), con fetch simulado y reloj falso: tope total de
 * 2,5 s aunque un proveedor cuelgue, Coinbase solo de respaldo, lo que sobra se corta, y el lote no
 * suma llamadas a CoinGecko. Precios sintéticos.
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
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    throw new Error("sin base");
  },
}));

import { getCryptoPricesBatch, getMarketPrice } from "@/lib/market-data";
import { precioCripto } from "@/lib/market-data/cadena-cripto";

const CUELGA = Infinity;
type Respuesta = { ms: number; status?: number; body?: unknown };
type Llamada = { url: string; en: number; signal: AbortSignal };
let llamadas: Llamada[] = [];

/** fetch con latencia por host. `CUELGA` nunca contesta y, a propósito, ignora la señal de corte. */
function red(ruta: (url: string) => Respuesta) {
  llamadas = [];
  vi.stubGlobal("fetch", (u: string | URL, init?: RequestInit) => {
    const url = String(u);
    llamadas.push({ url, en: Date.now(), signal: init!.signal! });
    const { ms, status = 200, body = {} } = ruta(url);
    return new Promise<Response>((resolve) => {
      if (ms === CUELGA) return;
      setTimeout(() => resolve(new Response(JSON.stringify(body), { status })), ms);
    });
  });
}
const de = (host: string) => llamadas.filter((l) => l.url.includes(host));
const porHost =
  (cg: Respuesta, bn: Respuesta, cb: Respuesta) =>
  (url: string): Respuesta =>
    url.includes("coingecko") ? cg : url.includes("binance") ? bn : cb;

const bnOk = (ms: number, precio = "50000"): Respuesta => ({
  ms,
  body: { lastPrice: precio, priceChangePercent: "1.5" },
});
const cbOk = (ms: number, precio = "50100"): Respuesta => ({
  ms,
  body: { data: { amount: precio } },
});
const cuelga: Respuesta = { ms: CUELGA };

/** Corre `fn` con el reloj falso y devuelve el resultado con los ms simulados que tardó. */
async function medir<T>(fn: () => Promise<T>): Promise<{ valor: T; ms: number }> {
  const t0 = Date.now();
  let fin = 0;
  const p = fn().then((valor) => {
    fin = Date.now();
    return valor;
  });
  await vi.advanceTimersByTimeAsync(20_000);
  return { valor: await p, ms: fin - t0 };
}

beforeEach(() => {
  vi.useFakeTimers();
  log.info.mockClear();
  log.warn.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("precioCripto · tope total y preferencias", () => {
  it("todos cuelgan: null a los 2,5 s, no 8 + 9 + 3", async () => {
    red(() => cuelga);
    const { valor, ms } = await medir(() => precioCripto("BTC"));
    expect(valor).toBeNull();
    expect(ms).toBe(2500);
  });

  it("CoinGecko y Binance salen a la vez", async () => {
    red(porHost({ ms: 300, body: { bitcoin: { usd: 50010, usd_24h_change: 2 } } }, cuelga, cuelga));
    const { valor, ms } = await medir(() => precioCripto("BTC"));
    expect(valor).toMatchObject({ provider: "coingecko", price: 50010, changePct: 2 });
    expect(ms).toBe(300);
    expect(de("binance")[0]!.en).toBe(de("coingecko")[0]!.en);
    expect(de("coinbase")).toHaveLength(0);
  });

  it("CoinGecko cuelga y Binance contesta en 1 s: gana Binance y Coinbase ni se llama", async () => {
    red(porHost(cuelga, bnOk(1000), cbOk(1)));
    const { valor, ms } = await medir(() => precioCripto("BTC"));
    expect(valor).toMatchObject({ provider: "binance", price: 50000 });
    expect(ms).toBe(1000);
    expect(de("coinbase")).toHaveLength(0);
  });

  it("los dos cuelgan: Coinbase entra a los 1,5 s", async () => {
    red(porHost(cuelga, cuelga, cbOk(200)));
    const { valor, ms } = await medir(() => precioCripto("BTC"));
    expect(valor).toMatchObject({ provider: "coinbase", price: 50100 });
    expect(ms).toBe(1700);
  });

  it("los dos fallan enseguida: Coinbase no espera los 1,5 s", async () => {
    red(porHost({ ms: 20, status: 401 }, { ms: 30, status: 451 }, cbOk(100)));
    const { valor, ms } = await medir(() => precioCripto("BTC"));
    expect(valor?.provider).toBe("coinbase");
    expect(ms).toBe(130);
  });

  it("al haber ganador corta lo que sobra y lo registra como cancelada, no como falla", async () => {
    red(porHost(cuelga, bnOk(200), cuelga));
    await medir(() => precioCripto("BTC"));
    expect(de("coingecko")[0]!.signal.aborted).toBe(true);
    expect(log.info).toHaveBeenCalledWith(
      "coingecko.call",
      expect.objectContaining({ status: "cancelada" }),
    );
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("sin CoinGecko: no se gasta su cuota", async () => {
    red(porHost(cuelga, { ms: 10, status: 451 }, cbOk(10)));
    const { valor } = await medir(() => precioCripto("BTC", { conCoingecko: false }));
    expect(valor?.provider).toBe("coinbase");
    expect(de("coingecko")).toHaveLength(0);
  });

  it("Binance contesta 200 por un par retirado (closeTime viejo): ese precio no vale", async () => {
    const viejo = { lastPrice: "900", closeTime: Date.now() - 11 * 24 * 3600_000 };
    red(porHost({ ms: 400, body: { ethereum: { usd: 3000 } } }, { ms: 5, body: viejo }, cuelga));
    const { valor } = await medir(() => precioCripto("ETH"));
    expect(valor).toMatchObject({ provider: "coingecko", price: 3000 });
  });
});

describe("getMarketPrice y getCryptoPricesBatch · el mismo tope", () => {
  it("getMarketPrice: con todo colgado responde a los 2,5 s", async () => {
    red(() => cuelga);
    const { valor, ms } = await medir(() => getMarketPrice("DOT", "crypto"));
    expect(valor).toBeNull();
    expect(ms).toBe(2500);
  });

  it("lote con CoinGecko colgado: rescata por Binance dentro del tope, una sola llamada a CoinGecko", async () => {
    red(porHost(cuelga, bnOk(150, "7"), cuelga));
    const { valor, ms } = await medir(() => getCryptoPricesBatch(["LTC", "TRX"]));
    expect(valor.LTC).toMatchObject({ price: 7, provider: "binance" });
    expect(valor.TRX).toMatchObject({ price: 7, provider: "binance" });
    expect(ms).toBe(1150); // 1 s de ventaja del lote + 150 ms de Binance
    expect(de("coingecko")).toHaveLength(1);
  });

  it("lote con todo colgado: 2,5 s en total, no por símbolo", async () => {
    red(() => cuelga);
    const { valor, ms } = await medir(() => getCryptoPricesBatch(["ADA", "SOL", "LINK"]));
    expect(valor).toEqual({});
    expect(ms).toBe(2500);
  });

  it("un ticker sin listar que cuelga en /search no deja sin precio a los demás", async () => {
    red((url) => {
      if (url.includes("/search")) return cuelga;
      if (url.includes("coingecko")) return { ms: 200, body: { dogecoin: { usd: 0.1 } } };
      return { ms: 10, status: 400 };
    });
    const { valor, ms } = await medir(() => getCryptoPricesBatch(["DOGE", "ZZQX"]));
    expect(valor.DOGE).toMatchObject({ price: 0.1, provider: "coingecko" });
    expect(valor.ZZQX).toBeUndefined();
    expect(ms).toBeLessThanOrEqual(2500);
  });
});

describe("registros · un reloj vencido no siempre es un proveedor lento", () => {
  /** Vercel congela la función: pasa el tiempo de pared y los relojes vencen recién al despertar. */
  async function congelar(ms: number) {
    vi.setSystemTime(Date.now() + ms);
    await vi.advanceTimersByTimeAsync(3000);
  }

  it("cada llamada registra sus ms", async () => {
    red(porHost({ ms: 80, status: 401 }, { ms: 120, status: 451 }, cbOk(30)));
    await medir(() => precioCripto("BTC"));
    const registro = (nombre: string) =>
      log.info.mock.calls.find(([n]) => n === nombre)![1] as Record<string, unknown>;
    expect(registro("coingecko.call")).toMatchObject({ status: 401, ms: 80 });
    expect(registro("binance.call")).toMatchObject({ status: 451, ms: 120 });
    expect(registro("coinbase.call")).toMatchObject({ status: 200, ms: 30 });
  });

  it("el proveedor no contesta: timeout, con sus ms", async () => {
    red(() => cuelga);
    await medir(() => precioCripto("BTC"));
    expect(log.info).toHaveBeenCalledWith("binance.call", {
      pair: "BTCUSDT",
      status: "timeout",
      ms: 2500,
    });
  });

  it("la función estuvo congelada: suspendida, y no se encadenan más pares ni proveedores", async () => {
    red(() => cuelga);
    const p = precioCripto("BTC");
    await vi.advanceTimersByTimeAsync(10);
    await congelar(60_000);
    expect(await p).toBeNull();
    const estados = [...log.info.mock.calls, ...log.warn.mock.calls].map(
      ([, meta]) => (meta as { status: unknown }).status,
    );
    expect(estados).toEqual(["suspendida", "suspendida"]);
    expect(llamadas).toHaveLength(2);
  });

  it("ningún registro lleva la llave ni una URL", async () => {
    red(porHost({ ms: 10, status: 401 }, cuelga, cuelga));
    await medir(() => precioCripto("BTC"));
    const todo = JSON.stringify([...log.info.mock.calls, ...log.warn.mock.calls]);
    expect(todo).not.toMatch(/https?:|cg-demo/);
  });
});
