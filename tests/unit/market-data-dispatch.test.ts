/**
 * Disparo del colector de mercado: Vercel Cron llama a /api/market-data/dispatch y esa ruta pide
 * un workflow_dispatch a GitHub (el schedule de GitHub descartaba casi todas las corridas).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { dispararColector, COLECTOR_REPO, COLECTOR_WORKFLOW } from "@/lib/market-data/dispatch";

const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
vi.mock("@/lib/logger", () => ({ logger: log }));

function respuesta(status: number, body = ""): Response {
  return new Response(status === 204 ? null : body, { status });
}

describe("dispararColector", () => {
  it("sin token no llama a GitHub", async () => {
    const f = vi.fn();
    expect(await dispararColector({ token: undefined, fetchImpl: f })).toEqual({
      ok: false,
      motivo: "sin-token",
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("pide el workflow_dispatch del colector sobre main con el token", async () => {
    const f = vi.fn().mockResolvedValue(respuesta(204));
    const r = await dispararColector({ token: "tkn", fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, status: 204 });
    const [url, init] = f.mock.calls[0] as [
      string,
      RequestInit & { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe(
      `https://api.github.com/repos/${COLECTOR_REPO}/actions/workflows/${COLECTOR_WORKFLOW}/dispatches`,
    );
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tkn");
    expect(JSON.parse(init.body)).toEqual({ ref: "main" });
  });

  it("un 200 (API nueva, con datos de la corrida) también cuenta como disparado", async () => {
    const f = vi.fn().mockResolvedValue(respuesta(200, '{"workflow_run_id":1}'));
    expect(await dispararColector({ token: "t", fetchImpl: f as unknown as typeof fetch })).toEqual(
      {
        ok: true,
        status: 200,
      },
    );
  });

  it("un rechazo de GitHub devuelve el status y el detalle", async () => {
    const f = vi.fn().mockResolvedValue(respuesta(403, '{"message":"Resource not accessible"}'));
    const r = await dispararColector({ token: "t", fetchImpl: f as unknown as typeof fetch });
    expect(r).toMatchObject({ ok: false, motivo: "github", status: 403 });
  });
});

describe("GET /api/market-data/dispatch", () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.CRON_SECRET = "cron";
    vi.restoreAllMocks();
  });
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  async function llamar(headers: Record<string, string>) {
    const { GET } = await import("@/app/api/market-data/dispatch/route");
    return GET(new Request("https://x.test/api/market-data/dispatch", { headers }));
  }

  it("sin el secreto del cron → 401 y no llama a GitHub", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const res = await llamar({});
    expect(res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it("sin GITHUB_DISPATCH_TOKEN → 503 (la corrida se ve fallida en Vercel)", async () => {
    delete process.env.GITHUB_DISPATCH_TOKEN;
    const res = await llamar({ authorization: "Bearer cron" });
    expect(res.status).toBe(503);
  });

  it("con token y GitHub 204 → 200", async () => {
    process.env.GITHUB_DISPATCH_TOKEN = "tkn";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuesta(204)));
    const res = await llamar({ authorization: "Bearer cron" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  it("GitHub rechaza → 502", async () => {
    process.env.GITHUB_DISPATCH_TOKEN = "tkn";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuesta(404, "Not Found")));
    const res = await llamar({ authorization: "Bearer cron" });
    expect(res.status).toBe(502);
  });
});
