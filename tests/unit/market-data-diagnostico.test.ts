/**
 * /api/market-data/diagnostico — qué proveedores alcanza el despliegue. PROTEGIDO con CRON_SECRET,
 * y nunca devuelve una llave ni una URL (Finnhub y AlphaVantage llevan el token en la query).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
const env = vi.hoisted(() => ({
  COINGECKO_API_KEY: "cg-SECRETA" as string | undefined,
  COINGECKO_API_PLAN: "demo" as string | undefined,
  FINNHUB_TOKEN: "fh-SECRETA" as string | undefined,
  ALPHA_VANTAGE_KEY: undefined as string | undefined,
}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => env }));

import { GET } from "@/app/api/market-data/diagnostico/route";

const URL = "http://localhost/api/market-data/diagnostico";
const conAuth = () => new Request(URL, { headers: { "x-cron-secret": "s3cr3t" } });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Respuestas por host, como las vería Vercel en iad1 el 10-dic. */
function redDeVercel(url: string): Response {
  if (url.includes("coingecko.com")) return json(401, { status: { error_code: 10002 } });
  if (url.includes("binance")) return json(451, { code: 0, msg: "restricted location" });
  if (url.includes("coinbase.com")) return json(200, { data: { amount: "97000.12" } });
  if (url.includes("finnhub.io")) return json(200, { c: 230.5 });
  if (url.includes("yahoo.com"))
    return json(200, { chart: { result: [{ meta: { regularMarketPrice: 230.4 } }] } });
  return json(404, {});
}

beforeEach(() => {
  process.env.CRON_SECRET = "s3cr3t";
  process.env.VERCEL_REGION = "iad1";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (u: string | URL) => redDeVercel(String(u))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.VERCEL_REGION;
});

describe("GET /api/market-data/diagnostico", () => {
  it("sin CRON_SECRET → 401 y no sale a la red", async () => {
    const res = await GET(new Request(URL));
    expect(res.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("con auth: status, precio y llave por proveedor; región y plan", async () => {
    const res = await GET(conAuth());
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.region).toBe("iad1");
    expect(d.coingeckoPlan).toBe("demo");

    const p = Object.fromEntries(
      (d.proveedores as { proveedor: string; ms: number }[]).map((x) => [x.proveedor, x]),
    );
    expect(p.coingecko).toMatchObject({ status: 401, ok: false, precio: null, llave: true });
    expect(p.binance).toMatchObject({ status: 451, ok: false, llave: null });
    expect(p.coinbase).toMatchObject({ status: 200, ok: true, precio: 97000.12, llave: null });
    expect(p.finnhub).toMatchObject({ status: 200, ok: true, llave: true });
    // Sin llave no se llama: es un 401 seguro que no enseña nada.
    expect(p.alphavantage).toMatchObject({ status: "sin_llave", ok: false, llave: false });
    for (const x of Object.values(p)) expect(typeof x.ms).toBe("number");

    expect(d.cripto).toEqual({ ok: true, proveedoresOk: ["coinbase"] });
    expect(d.acciones).toEqual({ ok: true, proveedoresOk: ["finnhub", "yahoo"] });
  });

  it("nunca devuelve una llave ni una URL", async () => {
    const texto = await (await GET(conAuth())).text();
    expect(texto).not.toContain("SECRETA");
    expect(texto).not.toMatch(/https?:\/\//);
  });

  it("cripto sin ningún proveedor OK → cripto.ok=false (lo que tumba el smoke)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string | URL) =>
        String(u).includes("coinbase.com") ? json(503, {}) : redDeVercel(String(u)),
      ),
    );
    const d = await (await GET(conAuth())).json();
    expect(d.cripto).toEqual({ ok: false, proveedoresOk: [] });
  });

  it("un timeout se reporta como tal, no como error de red", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string | URL) => {
        if (String(u).includes("coinbase.com")) {
          const e = new Error("aborted");
          e.name = "AbortError";
          throw e;
        }
        return redDeVercel(String(u));
      }),
    );
    const d = await (await GET(conAuth())).json();
    const cb = (d.proveedores as { proveedor: string; status: unknown }[]).find(
      (x) => x.proveedor === "coinbase",
    );
    expect(cb?.status).toBe("timeout");
  });
});
