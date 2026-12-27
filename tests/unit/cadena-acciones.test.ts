/**
 * Acciones y ETF: cadena en serie con tope total de 4 s y, si falla, el último precio guardado que
 * siga vigente. fetch y base simulados, reloj falso, precios sintéticos.
 *
 * El caché de precios es global al proceso: cada test usa símbolos propios.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ FINNHUB_TOKEN: "fh-secreta", ALPHA_VANTAGE_KEY: "av-secreta" }),
}));
vi.mock("@/lib/market-data/persist", () => ({ persistMarketPrice: vi.fn() }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

type Fila = { price: number; currency: string; provider: string; fetched_at: string };
/** market_price_cache por `símbolo|tipo`: respeta los dos filtros, como la tabla. */
const base = vi.hoisted(() => ({ filas: {} as Record<string, Fila> }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    const f: Record<string, string> = {};
    const q = {
      select: () => q,
      eq: (columna: string, valor: string) => {
        f[columna] = valor;
        return q;
      },
      maybeSingle: async () => ({
        data: base.filas[`${f.symbol}|${f.asset_type}`] ?? null,
        error: null,
      }),
    };
    return { from: () => q };
  },
}));

import { getMarketPrice } from "@/lib/market-data";

type Respuesta = { ms: number; status?: number; body?: unknown };
const CUELGA: Respuesta = { ms: Infinity };
let llamadas: { url: string; en: number }[] = [];
function red(finnhub: Respuesta, alpha: Respuesta, yahoo: Respuesta) {
  llamadas = [];
  vi.stubGlobal("fetch", (u: string | URL) => {
    const url = String(u);
    llamadas.push({ url, en: Date.now() - inicio });
    const r = url.includes("finnhub") ? finnhub : url.includes("alphavantage") ? alpha : yahoo;
    return new Promise<Response>((resolve) => {
      if (r.ms === Infinity) return;
      setTimeout(
        () => resolve(new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 })),
        r.ms,
      );
    });
  });
}
const quien = () =>
  llamadas.map(({ url }) => /finnhub|alphavantage|query\d/.exec(url)?.[0] ?? "otro");
const yahooOk = (precio: number, ms = 50): Respuesta => ({
  ms,
  body: { chart: { result: [{ meta: { regularMarketPrice: precio, currency: "USD" } }] } },
});

let inicio = 0;
async function pedirPrecio(symbol: string, tipo: "stock" | "etf") {
  inicio = Date.now();
  let fin = 0;
  const p = getMarketPrice(symbol, tipo).then((v) => {
    fin = Date.now();
    return v;
  });
  await vi.advanceTimersByTimeAsync(30_000);
  return { precio: await p, ms: fin - inicio };
}

const DOMINGO = Date.parse("2026-12-20T18:00:00Z");
const CIERRE_VIERNES = "2026-12-18T21:17:00.000Z";
const fila = (price: number, fetched_at = CIERRE_VIERNES): Fila => ({
  price,
  currency: "USD",
  provider: "finnhub",
  fetched_at,
});

beforeEach(async () => {
  // El código importa la base al vuelo: se precarga porque el reloj falso no espera esa carga.
  await import("@/lib/supabase/service-role");
  vi.useFakeTimers({ now: DOMINGO });
  base.filas = {};
  log.info.mockClear();
  log.warn.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("tope total de 4 s, en serie", () => {
  it("todos cuelgan: 4 s, y cada proveedor tuvo su turno", async () => {
    red(CUELGA, CUELGA, CUELGA);
    const { precio, ms } = await pedirPrecio("AAA", "stock");
    expect(precio).toBeNull();
    expect(ms).toBe(4000);
    expect(quien()).toEqual(["finnhub", "alphavantage", "query2"]);
    expect(llamadas.map((l) => l.en)).toEqual([0, 2000, 3000]);
  });

  it("si contesta el primero, no se gasta la cuota de los demás", async () => {
    red({ ms: 100, body: { c: 101.5, dp: 0.4 } }, CUELGA, CUELGA);
    const { precio, ms } = await pedirPrecio("BBB", "etf");
    expect(precio).toMatchObject({ price: 101.5, provider: "finnhub", cached: false });
    expect(precio).not.toHaveProperty("asOf");
    expect(ms).toBe(100);
    expect(quien()).toEqual(["finnhub"]);
  });

  it("con el primero colgado, Yahoo todavía llega", async () => {
    red(CUELGA, { ms: 20, body: {} }, yahooOk(55));
    const { precio, ms } = await pedirPrecio("CCC", "stock");
    expect(precio).toMatchObject({ price: 55, provider: "yahoo" });
    expect(ms).toBe(2070);
  });
});

describe("toda la cadena caída: el último precio guardado", () => {
  const caidos = () =>
    red({ ms: 10, status: 401 }, { ms: 10, status: 500 }, { ms: 10, status: 503 });

  it.each(["stock", "etf"] as const)(
    "domingo, %s: el cierre del viernes con su asOf",
    async (tipo) => {
      caidos();
      base.filas[`DDD|${tipo}`] = fila(230);
      const { precio } = await pedirPrecio("DDD", tipo);
      expect(precio).toEqual({
        symbol: "DDD",
        assetType: tipo,
        price: 230,
        currency: "USD",
        provider: "finnhub",
        cached: true,
        asOf: CIERRE_VIERNES,
      });
    },
  );

  it("un precio del martes no sirve el jueves", async () => {
    vi.setSystemTime(Date.parse("2026-12-17T15:00:00Z"));
    caidos();
    base.filas["EEE|stock"] = fila(80, "2026-12-15T21:17:00.000Z");
    expect((await pedirPrecio("EEE", "stock")).precio).toBeNull();
  });

  it("stock y etf no se cruzan", async () => {
    caidos();
    base.filas["FFF|etf"] = fila(27);
    expect((await pedirPrecio("FFF", "stock")).precio).toBeNull();
    expect((await pedirPrecio("FFF", "etf")).precio?.price).toBe(27);
  });

  it("el guardado no queda en el caché: el pedido siguiente vuelve a intentar", async () => {
    caidos();
    base.filas["GGG|stock"] = fila(10);
    await pedirPrecio("GGG", "stock");
    red({ ms: 10, body: { c: 11 } }, CUELGA, CUELGA);
    expect((await pedirPrecio("GGG", "stock")).precio).toMatchObject({ price: 11, cached: false });
  });
});

describe("registros", () => {
  const estado = (nombre: string) =>
    log.info.mock.calls.find(([n]) => n === nombre)?.[1] as Record<string, unknown> | undefined;

  it("cada proveedor registra status y ms, sin llaves ni URLs", async () => {
    red({ ms: 30, status: 401 }, CUELGA, yahooOk(5, 40));
    await pedirPrecio("HHH", "stock");
    expect(estado("finnhub.call")).toEqual({ status: 401, ms: 30 });
    expect(estado("alphavantage.call")).toEqual({ status: "timeout", ms: 1000 });
    expect(estado("yahoo.call")).toEqual({ status: 200, ms: 40 });
    const todo = JSON.stringify([...log.info.mock.calls, ...log.warn.mock.calls]);
    expect(todo).not.toMatch(/https?:|secreta/);
  });

  it("función congelada: suspendida, y no se llama a los que siguen", async () => {
    red(CUELGA, CUELGA, CUELGA);
    const p = getMarketPrice("III", "stock");
    await vi.advanceTimersByTimeAsync(10);
    vi.setSystemTime(Date.now() + 60_000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toBeNull();
    expect(estado("finnhub.call")).toMatchObject({ status: "suspendida" });
    expect(quien()).toEqual(["finnhub"]);
  });
});
