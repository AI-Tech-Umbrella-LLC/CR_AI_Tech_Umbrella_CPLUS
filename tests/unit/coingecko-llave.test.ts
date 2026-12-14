/**
 * La llave de CoinGecko en Vercel: desde iad1 fallaba en ~30 ms con TypeError y sin
 * err.cause.code. Hipótesis: el valor cargado trae un carácter que fetch rechaza en un header
 * (fuera de Latin-1, de control o de ancho cero) y la petición no llega a salir.
 *
 * Se prueba: el saneo (`sanearLlaveCoingecko`), lo que manda `coingeckoApi`, que `coingeckoFetch`
 * cae a la API pública y loguea una vez sin el valor, y que el diagnóstico describe la llave sin
 * exponerla.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
const env = vi.hoisted(() => ({
  COINGECKO_API_KEY: "CG-limpia123" as string | undefined,
  COINGECKO_API_PLAN: "demo" as string | undefined,
  FINNHUB_TOKEN: undefined as string | undefined,
  ALPHA_VANTAGE_KEY: undefined as string | undefined,
}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => env }));
vi.mock("@/lib/market-data/persist", () => ({ persistMarketPrice: vi.fn() }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

import { coingeckoApi, sanearLlaveCoingecko } from "@/lib/market-data/vendors";
import { coingecko } from "@/lib/market-data/providers";
import { diagnosticarProveedores, revisarLlave } from "@/lib/market-data/diagnostico";

const LIMPIA = "CG-limpia123";
const ANCHO_CERO = `${LIMPIA}​`;
const TIPOGRAFICAS = `“${LIMPIA}”`;
const SALTO_AL_MEDIO = "CG-limpia\n123";
// El euro (U+20AC) no es Latin-1 ni se quita al sanear: no tiene arreglo.
const SIN_ARREGLO = "CG-limpia€123";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** fetch como el real: valida los headers ANTES de salir (TypeError sin code). */
function fetchQueValidaHeaders() {
  return vi.fn(async (u: string | URL, init?: RequestInit) => {
    new Headers(init?.headers);
    const url = String(u);
    if (url.includes("coingecko.com"))
      return json(200, { bitcoin: { usd: 97000, usd_24h_change: 1 } });
    if (url.includes("binance")) return json(200, { lastPrice: "97001" });
    if (url.includes("coinbase.com")) return json(200, { data: { amount: "97002" } });
    if (url.includes("yahoo.com"))
      return json(200, { chart: { result: [{ meta: { regularMarketPrice: 230 } }] } });
    return json(404, {});
  });
}

const enviados = (f: ReturnType<typeof vi.fn>) =>
  f.mock.calls
    .filter(([u]) => String(u).includes("coingecko.com"))
    .map(([u, init]) => ({
      url: String(u),
      headers: (init as RequestInit | undefined)?.headers as Record<string, string> | undefined,
    }));

beforeEach(() => {
  env.COINGECKO_API_KEY = LIMPIA;
  env.COINGECKO_API_PLAN = "demo";
  log.warn.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("sanearLlaveCoingecko", () => {
  it("la llave limpia queda igual", () => {
    expect(sanearLlaveCoingecko(LIMPIA)).toEqual({ key: LIMPIA, invalida: false });
  });

  it("quita el espacio de ancho cero (en cualquier posición)", () => {
    expect(sanearLlaveCoingecko(ANCHO_CERO)).toEqual({ key: LIMPIA, invalida: false });
    expect(sanearLlaveCoingecko("CG-limpia​123")).toEqual({ key: LIMPIA, invalida: false });
  });

  it("quita comillas tipográficas y rectas al inicio y al final", () => {
    expect(sanearLlaveCoingecko(TIPOGRAFICAS)).toEqual({ key: LIMPIA, invalida: false });
    expect(sanearLlaveCoingecko(` "${LIMPIA}"\n`)).toEqual({ key: LIMPIA, invalida: false });
  });

  it("quita un salto de línea al medio (carácter de control)", () => {
    expect(sanearLlaveCoingecko(SALTO_AL_MEDIO)).toEqual({ key: LIMPIA, invalida: false });
  });

  it("sin arreglo o vacía después de sanear → no hay llave e invalida=true", () => {
    expect(sanearLlaveCoingecko(SIN_ARREGLO)).toEqual({ key: undefined, invalida: true });
    expect(sanearLlaveCoingecko(" ​“” ")).toEqual({ key: undefined, invalida: true });
  });

  it("sin llave cargada no es una llave inválida", () => {
    expect(sanearLlaveCoingecko(undefined)).toEqual({ key: undefined, invalida: false });
  });
});

describe("coingeckoApi", () => {
  it.each([
    ["limpia", LIMPIA],
    ["ancho cero", ANCHO_CERO],
    ["comillas tipográficas", TIPOGRAFICAS],
    ["salto al medio", SALTO_AL_MEDIO],
  ])("%s → manda la llave saneada en el header del plan", (_, raw) => {
    expect(coingeckoApi("demo", raw)).toEqual({
      base: "https://api.coingecko.com/api/v3",
      headers: { "x-cg-demo-api-key": LIMPIA },
    });
    expect(coingeckoApi("pro", raw).headers).toEqual({ "x-cg-pro-api-key": LIMPIA });
  });

  it("sin arreglo → API pública sin header (aunque el plan sea pro)", () => {
    expect(coingeckoApi("pro", SIN_ARREGLO)).toEqual({
      base: "https://api.coingecko.com/api/v3",
      headers: {},
    });
  });
});

describe("coingeckoFetch (vía coingecko())", () => {
  it("llave con \\u200b: la petición sale con la llave saneada y trae precio", async () => {
    env.COINGECKO_API_KEY = ANCHO_CERO;
    const f = fetchQueValidaHeaders();
    vi.stubGlobal("fetch", f);
    expect((await coingecko("BTC"))?.price).toBe(97000);
    expect(enviados(f)[0]?.headers).toEqual({ "x-cg-demo-api-key": LIMPIA });
    expect(log.warn).not.toHaveBeenCalledWith("coingecko.key_invalida", expect.anything());
  });

  it("sin arreglo: API pública, y coingecko.key_invalida UNA vez y sin el valor", async () => {
    env.COINGECKO_API_KEY = SIN_ARREGLO;
    const f = fetchQueValidaHeaders();
    vi.stubGlobal("fetch", f);
    expect((await coingecko("BTC"))?.price).toBe(97000);
    await coingecko("ETH"); // segunda llamada en el mismo proceso
    for (const e of enviados(f)) {
      expect(e.url.startsWith("https://api.coingecko.com/api/v3/")).toBe(true);
      expect(e.headers).toEqual({});
    }
    const avisos = log.warn.mock.calls.filter(([ev]) => ev === "coingecko.key_invalida");
    expect(avisos).toHaveLength(1);
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain("CG-limpia");
  });
});

describe("diagnóstico: llaveCheck", () => {
  it("describe la forma de la llave sin exponerla", () => {
    expect(revisarLlave(LIMPIA)).toEqual({
      largo: 12,
      headerValido: true,
      noAscii: false,
      espacios: false,
      control: false,
    });
    expect(revisarLlave(ANCHO_CERO)).toMatchObject({
      largo: 13,
      headerValido: false,
      noAscii: true,
      control: false,
    });
    expect(revisarLlave(TIPOGRAFICAS)).toMatchObject({ headerValido: false, noAscii: true });
    expect(revisarLlave(SALTO_AL_MEDIO)).toMatchObject({
      headerValido: false,
      noAscii: false,
      espacios: true,
      control: true,
    });
  });

  it("la fila de coingecko trae llaveCheck de la llave cargada, y nunca el valor", async () => {
    env.COINGECKO_API_KEY = ANCHO_CERO;
    vi.stubGlobal("fetch", fetchQueValidaHeaders());
    const d = await diagnosticarProveedores();
    const texto = JSON.stringify(d);
    const cg = d.proveedores.find((p) => p.proveedor === "coingecko");
    expect(cg?.llaveCheck).toMatchObject({ largo: 13, headerValido: false, noAscii: true });
    // Saneada, la petición sale y responde.
    expect(cg).toMatchObject({ status: 200, ok: true });
    expect(d.coingeckoPlan).toBe("demo");
    expect(texto).not.toContain("CG-limpia");
    // Los demás proveedores no llevan llaveCheck.
    expect(d.proveedores.filter((p) => p.llaveCheck)).toHaveLength(1);
  });

  it("sin arreglo: plan public, y la llamada sale sin header", async () => {
    env.COINGECKO_API_KEY = SIN_ARREGLO;
    const f = fetchQueValidaHeaders();
    vi.stubGlobal("fetch", f);
    const d = await diagnosticarProveedores(f as unknown as typeof fetch);
    expect(d.coingeckoPlan).toBe("public");
    expect(enviados(f)[0]?.headers).toEqual({});
    expect(d.proveedores.find((p) => p.proveedor === "coingecko")?.llaveCheck).toMatchObject({
      headerValido: false,
      noAscii: true,
    });
  });

  it("TypeError con la llave cargada sucia pero saneada: causa TypeError, no header_invalido", async () => {
    // llaveCheck dice headerValido=false (la llave cargada), pero lo que salió fue la saneada:
    // un TypeError por otro motivo no se le atribuye al header.
    env.COINGECKO_API_KEY = ANCHO_CERO;
    const f = vi.fn(async (u: string | URL) => {
      if (String(u).includes("coingecko.com")) throw new TypeError(`fetch failed ${ANCHO_CERO}`);
      return json(404, {});
    });
    const d = await diagnosticarProveedores(f as unknown as typeof fetch);
    const cg = d.proveedores.find((p) => p.proveedor === "coingecko");
    expect(cg?.llaveCheck?.headerValido).toBe(false);
    expect(cg).toMatchObject({ status: "network", causa: "TypeError", ok: false });
    expect(JSON.stringify(d)).not.toContain("CG-limpia");
  });
});
