/**
 * BTC para convertir monedas: ninguna pantalla espera a un proveedor si alguna vez hubo un precio.
 * fetch y base simulados, reloj falso y un `after()` que guarda las tareas para correrlas «después de
 * responder». Precios sintéticos; el fijo de `FX_PER_USD` es 60.000 y no debe salir si hubo otro.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ COINGECKO_API_KEY: "cg-demo", COINGECKO_API_PLAN: "demo" }),
}));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

/** `after()`: dentro de una petición acumula; fuera, lanza como el de Next. */
const peticion = vi.hoisted(() => ({ activa: true, tareas: [] as (() => Promise<unknown>)[] }));
vi.mock("next/server", () => ({
  after: (t: () => Promise<unknown>) => {
    if (!peticion.activa) throw new Error("`after` was called outside a request scope");
    peticion.tareas.push(t);
  },
}));

type Fila = { price: number; currency: string; provider: string; fetched_at: string };
const base = vi.hoisted(() => ({ fila: null as null | Fila, caida: false, upserts: 0 }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    if (base.caida) throw new Error("base caída");
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: base.fila, error: null }),
      upsert: async (fila: Fila) => {
        base.upserts++;
        base.fila = fila;
        return { error: null };
      },
    };
    return { from: () => q };
  },
}));

const MIN = 60_000;
const HORA = 60 * MIN;
const AHORA = new Date("2026-12-27T12:00:00Z").getTime();

const guardado = (price: number, edadMs: number): Fila => ({
  price,
  currency: "USD",
  provider: "coingecko",
  fetched_at: new Date(Date.now() - edadMs).toISOString(),
});

let urls: string[] = [];
type Proveedores = { coingecko?: number; binance?: number; coinbase?: number };
/** Cada proveedor contesta en 50 ms; el que no está cuelga para siempre. El fiat no se cuenta. */
function red(p: Proveedores) {
  urls = [];
  vi.stubGlobal("fetch", (u: string | URL) => {
    const url = String(u);
    if (url.includes("er-api")) {
      return Promise.resolve(new Response('{"result":"success","rates":{"CRC":500}}'));
    }
    urls.push(url);
    const cuerpo = url.includes("coingecko")
      ? p.coingecko && { bitcoin: { usd: p.coingecko, usd_24h_change: 1 } }
      : url.includes("binance")
        ? p.binance && { lastPrice: String(p.binance), priceChangePercent: "2" }
        : p.coinbase && { data: { amount: String(p.coinbase) } };
    return new Promise<Response>((resolve) => {
      if (cuerpo) setTimeout(() => resolve(new Response(JSON.stringify(cuerpo))), 50);
    });
  });
}
const de = (host: string) => urls.filter((u) => u.includes(host)).length;

/**
 * Módulos nuevos = instancia nueva: sin memoria, con la misma base. Se precargan los que el código
 * importa al vuelo: esa carga tarda tiempo real y el reloj falso no la espera.
 */
async function instancia() {
  vi.resetModules();
  delete (globalThis as Record<string, unknown>).__caMarketCache;
  await import("@/lib/market-data");
  await import("@/lib/supabase/service-role");
  return import("@/lib/market-data/fx-rates");
}

/** Lo que tarda `fn` en reloj simulado. */
async function medir<T>(fn: () => Promise<T>): Promise<{ valor: T; ms: number }> {
  const t0 = Date.now();
  let fin = 0;
  const p = fn().then((v) => {
    fin = Date.now();
    return v;
  });
  await vi.advanceTimersByTimeAsync(20_000);
  return { valor: await p, ms: fin - t0 };
}

/** Corre lo programado con `after()`, incluido lo que esas tareas programen. */
async function responder() {
  while (peticion.tareas.length > 0) {
    const tanda = peticion.tareas.splice(0);
    const p = Promise.all(tanda.map((t) => t()));
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
  }
}

beforeEach(() => {
  vi.useFakeTimers({ now: AHORA });
  peticion.activa = true;
  peticion.tareas = [];
  base.fila = null;
  base.caida = false;
  base.upserts = 0;
  log.warn.mockClear();
  log.error.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("con un precio guardado", () => {
  it("responde sin esperar aunque los proveedores cuelguen, y no los llama antes de responder", async () => {
    red({});
    base.fila = guardado(48_000, 2 * HORA);
    const { getBtcUsdInfo } = await instancia();
    const { valor, ms } = await medir(getBtcUsdInfo);
    expect(ms).toBe(0);
    expect(urls).toHaveLength(0);
    expect(valor).toEqual({
      usdPrice: 48_000,
      perUsd: 1 / 48_000,
      stale: true,
      asOf: new Date(AHORA - 2 * HORA).toISOString(),
    });
    expect(peticion.tareas).toHaveLength(1);
  });

  it("de menos de un minuto: vigente y sin refresco", async () => {
    red({ binance: 50_000 });
    base.fila = guardado(49_000, 30_000);
    const { getBtcUsdInfo } = await instancia();
    const { valor } = await medir(getBtcUsdInfo);
    expect(valor).toMatchObject({ usdPrice: 49_000, stale: false });
    expect(peticion.tareas).toHaveLength(0);
  });

  it("el refresco deja el precio nuevo para la visita siguiente, guardado en la base", async () => {
    red({ binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    await medir(getBtcUsdInfo);
    await responder();
    expect(base.fila).toMatchObject({ price: 50_000, provider: "binance" });
    expect(await getBtcUsdInfo()).toMatchObject({ usdPrice: 50_000, stale: false });
  });

  it("visitas simultáneas: el refresco corre una sola vez", async () => {
    red({ binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getFxRates } = await instancia();
    await medir(() => Promise.all(Array.from({ length: 10 }, () => getFxRates())));
    await responder();
    expect(de("binance")).toBe(1);
    expect(de("coingecko")).toBe(1);
    expect(base.upserts).toBe(1);
  });

  it("más de 24 h y todo caído: sale el último conocido con stale, nunca el fijo", async () => {
    red({});
    base.fila = guardado(41_000, 72 * HORA);
    const { getBtcUsdInfo, getFxRates } = await instancia();
    expect((await medir(getBtcUsdInfo)).valor).toMatchObject({ usdPrice: 41_000, stale: true });
    await responder();
    const { valor } = await medir(getBtcUsdInfo);
    expect(valor).toMatchObject({ perUsd: 1 / 41_000, stale: true });
    expect((await medir(getFxRates)).valor.BTC).toBe(1 / 41_000);
    expect(log.error).not.toHaveBeenCalled();
  });

  it("para valorar inversiones sigue la regla de 24 h: ese mismo precio no se sirve", async () => {
    red({});
    base.fila = guardado(41_000, 72 * HORA);
    await instancia();
    const { getMarketPrice } = await import("@/lib/market-data");
    expect((await medir(() => getMarketPrice("BTC", "crypto"))).valor).toBeNull();
  });

  it("con los proveedores caídos, cada visita no vuelve a llamarlos dentro del minuto", async () => {
    red({});
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    await getBtcUsdInfo();
    await responder();
    urls = [];
    await getBtcUsdInfo();
    await responder();
    expect(urls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(MIN);
    await getBtcUsdInfo();
    await responder();
    expect(de("binance")).toBe(1);
  });

  it("si la base se cae después, usa lo último que vio la instancia", async () => {
    red({ binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    await getBtcUsdInfo();
    await responder();
    red({});
    base.caida = true;
    await vi.advanceTimersByTimeAsync(2 * HORA);
    expect((await medir(getBtcUsdInfo)).valor).toMatchObject({ usdPrice: 50_000, stale: true });
  });

  it("una fila en otra moneda no se toma como dólares", async () => {
    red({ binance: 50_000 });
    base.fila = { ...guardado(25_000_000, HORA), currency: "CRC" };
    const { getBtcUsdInfo } = await instancia();
    expect((await medir(getBtcUsdInfo)).valor.usdPrice).toBe(50_000);
  });
});

describe("cuota de CoinGecko", () => {
  it("con visitas cada 90 s se refresca por Binance: CoinGecko entra solo la primera vez", async () => {
    red({ coingecko: 50_010, binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    for (let i = 0; i < 10; i++) {
      await getBtcUsdInfo();
      await responder();
      await vi.advanceTimersByTimeAsync(90_000);
    }
    expect(de("coingecko")).toBe(1);
    expect(de("binance")).toBe(10);
  });

  it("otra instancia ya refrescó: esta no vuelve a llamar a nadie", async () => {
    red({ coingecko: 50_010, binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    await getBtcUsdInfo();
    base.fila = guardado(50_500, 1_000); // la otra instancia, entre la respuesta y el refresco
    await responder();
    expect(urls).toHaveLength(0);
  });

  it("con Binance caído, el precio espera a los 5 min y ahí entra la cadena con CoinGecko", async () => {
    red({ binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    await getBtcUsdInfo();
    await responder();
    red({ coingecko: 50_300, coinbase: 50_200 });
    await vi.advanceTimersByTimeAsync(90_000);
    await getBtcUsdInfo();
    await responder();
    expect(de("coingecko") + de("coinbase")).toBe(0);
    expect(await getBtcUsdInfo()).toMatchObject({ usdPrice: 50_000, stale: false });
    await vi.advanceTimersByTimeAsync(4 * MIN);
    await getBtcUsdInfo();
    await responder();
    const { getMarketPrice } = await import("@/lib/market-data");
    expect(await getMarketPrice("BTC", "crypto")).toMatchObject({ price: 50_300, changePct: 1 });
  });

  it("la hora guardada es la del proveedor, aunque la base se escriba después de responder", async () => {
    red({ binance: 50_000 });
    await instancia();
    const { getMarketPrice } = await import("@/lib/market-data");
    await medir(() => getMarketPrice("BTC", "crypto")); // el reloj avanza 20 s; Binance tardó 50 ms
    await responder();
    expect(base.fila!.fetched_at).toBe(new Date(AHORA + 50).toISOString());
  });
});

describe("nunca hubo un precio", () => {
  it("un intento en línea, y lo que traiga es vigente", async () => {
    red({ binance: 50_000 });
    const { getBtcUsdInfo } = await instancia();
    const { valor, ms } = await medir(getBtcUsdInfo);
    expect(valor).toMatchObject({ usdPrice: 50_000, stale: false });
    expect(ms).toBe(50);
  });

  it("todo colgado: 2,5 s como mucho, tasa fija con stale y error; la visita siguiente no espera", async () => {
    red({});
    const { getBtcUsdInfo } = await instancia();
    const primera = await medir(getBtcUsdInfo);
    expect(primera.ms).toBe(2500);
    expect(primera.valor).toEqual({ usdPrice: null, perUsd: 1 / 60_000, stale: true, asOf: null });
    expect(log.error).toHaveBeenCalledTimes(1);
    expect((await medir(getBtcUsdInfo)).ms).toBe(0);
  });
});

describe("fuera de una petición", () => {
  it("refresca en línea y devuelve el precio nuevo", async () => {
    peticion.activa = false;
    red({ binance: 50_000 });
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    expect((await medir(getBtcUsdInfo)).valor).toMatchObject({ usdPrice: 50_000, stale: false });
  });

  it("si los proveedores fallan, devuelve el guardado", async () => {
    peticion.activa = false;
    red({});
    base.fila = guardado(48_000, HORA);
    const { getBtcUsdInfo } = await instancia();
    const { valor, ms } = await medir(getBtcUsdInfo);
    expect(valor).toMatchObject({ usdPrice: 48_000, stale: true });
    expect(ms).toBe(2500);
  });
});
