/**
 * Refresco por minuto de los precios guardados (/api/market-data/refresco-rapido).
 *
 * Red simulada y reloj fijo: lo que se prueba es a quién se llama, cuándo, y qué se escribe.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TtlCache } from "@/lib/cache/ttl-cache";

const log = vi.hoisted(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ FINNHUB_TOKEN: "tkn-prueba" }) }));

// Base simulada: holdings, alertas, filas guardadas y los upserts que llegan.
type Fila = Record<string, unknown>;
const db = vi.hoisted(() => ({
  holdings: [] as Record<string, unknown>[],
  alertas: [] as Record<string, unknown>[],
  guardadas: [] as Record<string, unknown>[],
  upserts: [] as Record<string, unknown>[][],
  falla: false,
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (tabla: string) => ({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: tabla === "investment_holdings" ? db.holdings : db.guardadas,
            error: null,
          }),
        eq: () => ({ eq: () => Promise.resolve({ data: db.alertas }) }),
      }),
      upsert: (filas: Record<string, unknown>[]) => {
        if (db.falla) return Promise.resolve({ error: { message: "caída" } });
        db.upserts.push(filas);
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));

/** Martes 5-ene-2027, 10:05 en Nueva York (invierno, UTC-5): mercado abierto y minuto múltiplo de 5. */
const ABIERTO = Date.parse("2027-01-05T15:05:00Z");
/** Domingo. */
const DOMINGO = Date.parse("2027-01-03T15:05:00Z");

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

/** Binance + Coinbase + Finnhub simulados. `cierre` es la antigüedad del último precio, en ms. */
function mercado(
  ahora: number,
  opts: {
    pares?: Record<string, { price: string; cierre?: number }>;
    coinbase?: Record<string, string>;
    finnhub?: Record<string, number>;
    lote?: (symbols: string[], intento: number) => Response | null;
    catalogo?: () => string[] | null;
  } = {},
) {
  const pares = opts.pares ?? { BTCUSDT: { price: "50000.5" } };
  const llamadas: string[] = [];
  let intento = 0;
  const f = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    llamadas.push(String(input));
    if (url.pathname === "/api/v3/ticker/price") {
      const lista = opts.catalogo ? opts.catalogo() : Object.keys(pares);
      return lista ? json(lista.map((symbol) => ({ symbol, price: "1" }))) : json({}, 503);
    }
    if (url.pathname === "/api/v3/ticker/24hr") {
      const symbols = JSON.parse(url.searchParams.get("symbols") ?? "[]") as string[];
      intento += 1;
      const propia = opts.lote?.(symbols, intento);
      if (propia) return propia;
      if (symbols.some((s) => !pares[s])) return json({ code: -1121, msg: "Invalid symbol." }, 400);
      return json(
        symbols.map((s) => ({
          symbol: s,
          lastPrice: pares[s]!.price,
          priceChangePercent: "-1.25",
          closeTime: ahora - (pares[s]!.cierre ?? 1000),
        })),
      );
    }
    if (url.hostname === "api.coinbase.com") {
      const moneda = url.pathname.split("/")[3]!.replace("-USD", "");
      const amount = opts.coinbase?.[moneda];
      return amount ? json({ data: { amount } }) : json({ code: 5 }, 404);
    }
    if (url.hostname === "finnhub.io") {
      const c = opts.finnhub?.[url.searchParams.get("symbol") ?? ""] ?? 0;
      return json({ c, dp: 0.5, t: Math.floor(ahora / 1000) });
    }
    throw new Error(`llamada inesperada: ${url.hostname}`);
  });
  const a = (parte: string) => llamadas.filter((u) => u.includes(parte));
  return { fetch: f as unknown as typeof fetch, llamadas, a };
}

function redisFalso() {
  const datos = new Map<string, unknown>();
  const comandos: string[] = [];
  return {
    datos,
    comandos,
    async get<T>(k: string) {
      return (datos.get(k) as T) ?? null;
    },
    async set(k: string, v: unknown, o?: { nx?: true; px?: number }) {
      comandos.push("set");
      if (o?.nx && datos.has(k)) return null;
      datos.set(k, v);
      return "OK";
    },
    async mset(kv: Record<string, unknown>) {
      comandos.push("mset");
      for (const [k, v] of Object.entries(kv)) datos.set(k, v);
      return "OK";
    },
  };
}

let modulo: typeof import("@/lib/market-data/refresco-rapido");
beforeEach(async () => {
  // Módulos nuevos en cada prueba: el catálogo, el candado y la pausa viven en memoria.
  vi.resetModules();
  modulo = await import("@/lib/market-data/refresco-rapido");
  Object.assign(db, { holdings: [], alertas: [], guardadas: [], upserts: [], falla: false });
  Object.values(log).forEach((f) => f.mockClear());
});
afterEach(() => vi.unstubAllEnvs());

const correr = (ahora: number, m: { fetch: typeof fetch }, redis: ReturnType<typeof redisFalso> | null = null) =>
  modulo.refrescarPrecios({ fetch: m.fetch, ahora: () => ahora, redis });
async function correrTodo(...args: Parameters<typeof correr>) {
  const r = await correr(...args);
  if (!("cripto" in r)) throw new Error("la corrida se omitió");
  return r;
}
const escritas = (): Fila[] => db.upserts.flat();
const fila = (symbol: string) => escritas().find((f) => f.symbol === symbol);

describe("cripto: un lote a Binance", () => {
  it("BTC va siempre, aunque nadie tenga nada", async () => {
    const m = mercado(DOMINGO);
    await correr(DOMINGO, m);
    expect(fila("BTC")).toEqual({
      symbol: "BTC",
      asset_type: "crypto",
      price: 50000.5,
      currency: "USD",
      provider: "binance",
      fetched_at: new Date(DOMINGO).toISOString(),
      ttl_seconds: 300,
    });
  });

  it("junta lo que se tiene y lo que se vigila en UNA llamada, con symbols=[...]", async () => {
    db.holdings = [{ symbol: "eth", asset_type: "cripto" }];
    db.alertas = [{ symbol: "SOL", asset_type: "cripto" }];
    const m = mercado(DOMINGO, {
      pares: { BTCUSDT: { price: "50000" }, ETHUSDT: { price: "2000" }, SOLUSDC: { price: "90" } },
    });
    const r = await correrTodo(DOMINGO, m);
    expect(m.a("/ticker/24hr")).toEqual([
      "https://data-api.binance.vision/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22%2C%22ETHUSDT%22%2C%22SOLUSDC%22%5D",
    ]);
    expect(db.upserts).toHaveLength(1); // un solo upsert
    expect(r.cripto).toMatchObject({ pedidos: 3, escritos: 3, fuentes: { binance: 3 } });
    expect(m.a("coinbase")).toEqual([]);
    expect(m.a("coingecko")).toEqual([]);
  });

  it("el catálogo se pide una vez y sirve para las corridas siguientes", async () => {
    const m = mercado(DOMINGO);
    await correr(DOMINGO, m);
    await correr(DOMINGO + 60_000, m);
    expect(m.a("/ticker/price")).toHaveLength(1);
    expect(m.a("/ticker/24hr")).toHaveLength(2);
  });

  it("no manda columnas de máximos: el ATH que trajo el colector queda como estaba", async () => {
    await correr(DOMINGO, mercado(DOMINGO));
    expect(Object.keys(fila("BTC")!).some((k) => /ath|high/.test(k))).toBe(false);
  });

  it("una moneda sin par en Binance no entra al lote: va a Coinbase", async () => {
    db.holdings = [{ symbol: "RARA", asset_type: "cripto" }];
    const m = mercado(DOMINGO, { coinbase: { RARA: "3.5" } });
    const r = await correrTodo(DOMINGO, m);
    expect(m.a("/ticker/24hr")[0]).not.toContain("RARA");
    expect(fila("RARA")).toMatchObject({ price: 3.5, provider: "coinbase" });
    expect(r.cripto.fuentes).toEqual({ binance: 1, coinbase: 1 });
  });

  it("un par congelado se descarta y se busca en Coinbase", async () => {
    db.holdings = [{ symbol: "VIEJA", asset_type: "cripto" }];
    const m = mercado(DOMINGO, {
      pares: { BTCUSDT: { price: "50000" }, VIEJAUSDT: { price: "9", cierre: 11 * 60_000 } },
      coinbase: { VIEJA: "4" },
    });
    const r = await correrTodo(DOMINGO, m);
    expect(r.cripto.congelados).toEqual(["VIEJA"]);
    expect(fila("VIEJA")).toMatchObject({ price: 4, provider: "coinbase" });
  });

  it("lo que nadie cotiza no se escribe: la fila guardada queda como está", async () => {
    db.holdings = [{ symbol: "NADA", asset_type: "cripto" }];
    const r = await correrTodo(DOMINGO, mercado(DOMINGO));
    expect(fila("NADA")).toBeUndefined();
    expect(r.cripto.sinPrecio).toEqual(["NADA"]);
    expect(r.cripto.escritos).toBe(1);
  });

  it("un par que Binance retiró tumba el lote: renueva el catálogo una vez y sigue", async () => {
    db.holdings = [{ symbol: "IDA", asset_type: "cripto" }];
    let pedido = 0;
    const m = mercado(DOMINGO, {
      pares: { BTCUSDT: { price: "50000" } },
      catalogo: () => (pedido++ === 0 ? ["BTCUSDT", "IDAUSDT"] : ["BTCUSDT"]),
      coinbase: { IDA: "2" },
    });
    await correr(DOMINGO, m);
    expect(m.a("/ticker/price")).toHaveLength(2);
    expect(m.a("/ticker/24hr")).toHaveLength(2);
    expect(fila("BTC")).toMatchObject({ provider: "binance" });
    expect(fila("IDA")).toMatchObject({ provider: "coinbase" });
  });

  it("si el lote sigue fallando no insiste: pasa a Coinbase", async () => {
    const m = mercado(DOMINGO, {
      lote: () => json({ code: -1121 }, 400),
      coinbase: { BTC: "49999" },
    });
    await correr(DOMINGO, m);
    expect(m.a("/ticker/24hr")).toHaveLength(2);
    expect(fila("BTC")).toMatchObject({ price: 49999, provider: "coinbase" });
  });

  it("con 429 espera lo que dice Retry-After y mientras tanto usa Coinbase", async () => {
    const m = mercado(DOMINGO, {
      lote: (_s, n) => (n === 1 ? json({}, 429, { "retry-after": "90" }) : null),
      coinbase: { BTC: "49999" },
    });
    await correr(DOMINGO, m);
    await correr(DOMINGO + 60_000, m);
    expect(m.a("/ticker/24hr")).toHaveLength(1);
    await correr(DOMINGO + 120_000, m);
    expect(m.a("/ticker/24hr")).toHaveLength(2);
  });

  it("con Binance caído, todo sale de Coinbase", async () => {
    const m = mercado(DOMINGO, { catalogo: () => null, coinbase: { BTC: "49999" } });
    await correr(DOMINGO, m);
    expect(fila("BTC")).toMatchObject({ provider: "coinbase" });
  });

  it("si la base no guarda nada, queda como error", async () => {
    db.falla = true;
    const r = await correrTodo(DOMINGO, mercado(DOMINGO));
    expect(r.cripto.escritos).toBe(0);
    expect(log.error).toHaveBeenCalledTimes(1);
  });
});

describe("dos monedas con el mismo ticker", () => {
  const guardada = (extra: Fila) => ({
    symbol: "ABC",
    asset_type: "crypto",
    price: 1,
    provider: "coingecko",
    fetched_at: new Date(DOMINGO - 30 * 60_000).toISOString(),
    ...extra,
  });
  const m = () =>
    mercado(DOMINGO, { pares: { BTCUSDT: { price: "50000" }, ABCUSDT: { price: "2" } } });

  beforeEach(() => {
    db.holdings = [{ symbol: "ABC", asset_type: "cripto" }];
  });

  it("no pisa el precio de CoinGecko con otro que lo contradice", async () => {
    db.guardadas = [guardada({})];
    const r = await correrTodo(DOMINGO, m());
    expect(r.cripto.dudosos).toEqual(["ABC"]);
    expect(fila("ABC")).toBeUndefined();
    expect(fila("BTC")).toBeDefined();
  });

  it.each([
    ["la diferencia es un movimiento normal", { price: 1.8 }],
    ["la referencia tiene más de un día", { fetched_at: new Date(DOMINGO - 25 * 3600_000).toISOString() }],
    ["la fila guardada no es de CoinGecko", { provider: "binance" }],
  ])("escribe si %s", async (_caso, extra) => {
    db.guardadas = [guardada(extra)];
    await correr(DOMINGO, m());
    expect(fila("ABC")).toMatchObject({ price: 2 });
  });
});

describe("acciones y ETF", () => {
  beforeEach(() => {
    db.holdings = [
      { symbol: "VOO", asset_type: "etf" },
      { symbol: "AAPL", asset_type: "accion" },
      { symbol: "VOO", asset_type: "accion" },
    ];
  });
  const finnhub = { VOO: 500, AAPL: 200 };

  it("con el mercado abierto pide cada símbolo una vez, sin máximos, y escribe cada tipo", async () => {
    const m = mercado(ABIERTO, { finnhub });
    const r = await correrTodo(ABIERTO, m);
    expect(m.a("finnhub.io")).toHaveLength(2);
    expect(m.a("/stock/metric")).toEqual([]);
    expect(r.cripto.escritos).toBe(1); // las dos escrituras van a la vez
    expect(r.acciones).toMatchObject({
      pedidos: 2,
      escritos: 3,
      fuentes: { finnhub: 2 },
      llamadas: { finnhub: 2 },
      esperan: 0,
    });
    const voo = escritas().filter((f) => f.symbol === "VOO");
    expect(voo.map((f) => f.asset_type).sort()).toEqual(["etf", "stock"]);
    expect(voo[0]).toMatchObject({ price: 500, currency: "USD", provider: "finnhub", ttl_seconds: 60 });
  });

  it.each([
    ["domingo", DOMINGO, "mercado-cerrado"],
    ["antes de abrir", Date.parse("2027-01-05T14:25:00Z"), "mercado-cerrado"],
    ["a las 16:20, pasada la ventana de cierre", Date.parse("2027-01-05T21:20:00Z"), "mercado-cerrado"],
    ["un minuto que no toca", ABIERTO + 60_000, "no-toca"],
  ])("%s: no llama a nadie", async (_c, ahora, omitido) => {
    const m = mercado(ahora, { finnhub });
    const r = await correrTodo(ahora, m);
    expect(r.acciones).toEqual({ omitido });
    expect(m.a("finnhub.io")).toEqual([]);
    expect(r.cripto.escritos).toBe(1); // la cripto sigue
  });

  it.each([
    ["16:00", "2027-01-05T21:00:00Z"],
    ["16:15", "2027-01-05T21:15:00Z"],
  ])("a las %s, recién cerrado, todavía pide acciones: ese precio ya es el del cierre", async (_h, iso) => {
    const ahora = Date.parse(iso);
    const m = mercado(ahora, { finnhub });
    const r = await correrTodo(ahora, m);
    expect(m.a("finnhub.io")).toHaveLength(2);
    expect(r.acciones).toMatchObject({ pedidos: 2, escritos: 3 });
    expect(fila("VOO")?.fetched_at).toBe(new Date(ahora).toISOString());
  });

  it("nunca pasa de 30 símbolos por corrida, y van primero los más viejos", async () => {
    db.holdings = Array.from({ length: 40 }, (_, i) => ({ symbol: `S${i}`, asset_type: "accion" }));
    // S0..S9 recién refrescados; el resto, viejos.
    db.guardadas = db.holdings.map((h, i) => ({
      symbol: h.symbol,
      asset_type: "stock",
      price: 1,
      provider: "finnhub",
      fetched_at: new Date(ABIERTO - (i < 10 ? 1 : 10) * 60_000).toISOString(),
    }));
    const m = mercado(ABIERTO, { finnhub: Object.fromEntries(db.holdings.map((h) => [h.symbol, 5])) });
    const r = await correrTodo(ABIERTO, m);
    expect(m.a("finnhub.io")).toHaveLength(modulo.MAX_ACCIONES_POR_CORRIDA);
    expect(r.acciones).toMatchObject({ pedidos: 30, esperan: 10 });
    expect(m.a("symbol=S0&")).toEqual([]);
  });

  it("con un tope diario declarado que no alcanza, no se piden", async () => {
    vi.stubEnv("MARKET_BUDGET_DAILY_FINNHUB", "100"); // 2 símbolos × 82 corridas = 164
    const m = mercado(ABIERTO, { finnhub });
    const r = await correrTodo(ABIERTO, m);
    expect(r.acciones).toEqual({ omitido: "sin-presupuesto" });
    expect(m.a("finnhub.io")).toEqual([]);
  });

  it("Twelve Data solo entra con su tope diario declarado", () => {
    const cadena = ["twelvedata", "finnhub"] as const;
    expect(modulo.proveedoresQueCaben([...cadena], 10, {})).toEqual(["finnhub"]);
    const env = { MARKET_BUDGET_DAILY_TWELVEDATA: "800" };
    // 82 corridas por día: las 78 de mercado abierto y las 4 de la ventana de cierre.
    expect(modulo.proveedoresQueCaben([...cadena], 7, env)).toEqual([...cadena]); // 574/día, 72 %
    expect(modulo.proveedoresQueCaben([...cadena], 8, env)).toEqual(["finnhub"]); // 656/día, 82 %
  });
});

describe("no pisarse", () => {
  it("con la corrida anterior viva, la nueva sale sin llamar a nadie", async () => {
    const redis = redisFalso();
    const m = mercado(DOMINGO);
    const [a, b] = await Promise.all([correr(DOMINGO, m, redis), correr(DOMINGO, m, redis)]);
    expect([a, b].filter((r) => "omitido" in r)).toEqual([{ omitido: "en-curso" }]);
    expect(db.upserts).toHaveLength(1);
  });

  it("sin Upstash el candado es de memoria y vence antes del minuto siguiente", async () => {
    const m = mercado(DOMINGO);
    await correr(DOMINGO, m);
    expect(await correr(DOMINGO + 5_000, m)).toEqual({ omitido: "en-curso" });
    expect(await correr(DOMINGO + 60_000, m)).toHaveProperty("cripto");
  });

  it("si Upstash falla, refresca igual", async () => {
    const roto = {
      ...redisFalso(),
      set: () => Promise.reject(new Error("cuota")),
      mset: () => Promise.reject(new Error("cuota")),
    };
    const r = await correrTodo(DOMINGO, mercado(DOMINGO), roto);
    expect(r.cripto.escritos).toBe(1);
  });
});

describe("caché compartido", () => {
  it("la app lee lo que escribe el cron, con sus mismas claves y su vencimiento", async () => {
    // El vencimiento se compara con el reloj real: la corrida usa la hora de ahora.
    const ahora = Date.now();
    const redis = redisFalso();
    await correr(ahora, mercado(ahora), redis);
    // El mismo caché que usa la app (`priceCache`), en otra instancia: memoria vacía.
    const otra = new TtlCache("market-data", 10, redis);
    const leido = await otra.getOrFetch("price:crypto:BTC", 300, async () => null);
    expect(leido).toEqual({ price: 50000.5, currency: "USD", provider: "binance", changePct: -1.25 });
    const entrada = redis.datos.get("cache:market-data:price:crypto:BTC") as { expiresAt: number };
    expect(entrada.expiresAt).toBe(ahora + 300_000);
  });

  it("el BTC que convierte (fx:btc-usd) sale de la misma cotización, con su hora", async () => {
    const ahora = Date.now();
    const redis = redisFalso();
    await correr(ahora, mercado(ahora), redis);
    const otra = new TtlCache("market-data", 10, redis);
    const leido = await otra.getOrFetch("fx:btc-usd", 300, async () => null);
    expect(leido).toEqual({ price: 50000.5, asOf: ahora });
    expect(redis.comandos).toEqual(["set", "mset"]); // va en el mismo MSET: no suma comandos
  });

  it("un BTC guardado como acción o ETF no toca la conversión", async () => {
    db.holdings = [{ symbol: "BTC", asset_type: "etf" }];
    const redis = redisFalso();
    const m = mercado(ABIERTO, { finnhub: { BTC: 27.84 } });
    await correr(ABIERTO, m, redis);
    expect(redis.datos.get("cache:market-data:price:etf:BTC")).toMatchObject({
      value: { price: 27.84 },
    });
    expect(redis.datos.get("cache:market-data:fx:btc-usd")).toMatchObject({
      value: { price: 50000.5 },
    });
  });

  it("cuesta dos comandos de Upstash por corrida, haya las monedas que haya", async () => {
    db.holdings = ["ETH", "SOL", "ADA"].map((symbol) => ({ symbol, asset_type: "cripto" }));
    const redis = redisFalso();
    const pares = Object.fromEntries(
      ["BTC", "ETH", "SOL", "ADA"].map((s) => [`${s}USDT`, { price: "7" }]),
    );
    await correr(DOMINGO, mercado(DOMINGO, { pares }), redis);
    expect(redis.comandos).toEqual(["set", "mset"]);
  });
});

describe("registro", () => {
  it("una línea por corrida, sin llaves", async () => {
    db.holdings = [{ symbol: "AAPL", asset_type: "accion" }];
    await correr(ABIERTO, mercado(ABIERTO, { finnhub: { AAPL: 200 } }));
    const lineas = log.info.mock.calls.filter(([msg]) => msg === "market-data.refresco-rapido");
    expect(lineas).toHaveLength(1);
    expect(lineas[0]![1]).toMatchObject({
      ms: expect.any(Number),
      cripto: { pedidos: 1, escritos: 1, llamadas: { binance: 2, coinbase: 0 } },
      acciones: { pedidos: 1, escritos: 1 },
    });
    expect(JSON.stringify(Object.values(log).map((f) => f.mock.calls))).not.toContain("tkn-prueba");
  });
});

describe("GET /api/market-data/refresco-rapido", () => {
  const pedir = async (auth?: string) => {
    const { GET } = await import("@/app/api/market-data/refresco-rapido/route");
    return GET(
      new Request("http://localhost/api/market-data/refresco-rapido", {
        headers: auth ? { authorization: auth } : {},
      }),
    );
  };
  beforeEach(() => vi.stubEnv("CRON_SECRET", "secreto-de-prueba"));
  afterEach(() => vi.unstubAllGlobals());

  it("sin el secreto del cron responde 401 y no llama a nadie", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await pedir()).status).toBe(401);
    expect((await pedir("Bearer otro")).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it("200 si guardó cripto; 502 si no guardó ninguna", async () => {
    vi.stubGlobal("fetch", mercado(Date.now()).fetch);
    expect((await pedir("Bearer secreto-de-prueba")).status).toBe(200);
    vi.resetModules();
    db.falla = true;
    expect((await pedir("Bearer secreto-de-prueba")).status).toBe(502);
  });
});
