/**
 * /api/push/diagnostico — si las llaves de push sirven. PROTEGIDO con CRON_SECRET, no le envía nada a
 * nadie y nunca devuelve una llave ni un token.
 */
import { generateKeyPairSync } from "node:crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock("@/lib/env", () => ({ getServerEnv: () => env }));

const enviarFcm = vi.hoisted(() => vi.fn());
const enviarApns = vi.hoisted(() => vi.fn());
vi.mock("@/lib/push/fcm", async (original) => ({
  ...(await original<typeof import("@/lib/push/fcm")>()),
  enviarFcm,
}));
vi.mock("@/lib/push/apns", async (original) => ({
  ...(await original<typeof import("@/lib/push/apns")>()),
  enviarApns,
}));

import { GET } from "@/app/api/push/diagnostico/route";

const URL = "http://localhost/api/push/diagnostico";
const con = (headers: Record<string, string>) => new Request(URL, { headers });
const conAuth = () => con({ "x-cron-secret": "s3cr3t" });

const pkcs8 = { type: "pkcs8", format: "pem" } as const;
const b64 = (s: string) => Buffer.from(s).toString("base64");
const RSA = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export(pkcs8).toString();
const P256 = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export(pkcs8).toString();

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = "s3cr3t";
  Object.assign(env, {
    FCM_SERVICE_ACCOUNT_BASE64: b64(
      JSON.stringify({
        client_email: "cuenta@example.invalid",
        private_key: RSA,
        project_id: "proyecto-prueba",
      }),
    ),
    APNS_KEY_P8_BASE64: b64(P256),
    APNS_KEY_ID: "KEYPRUEBA1",
    APNS_TEAM_ID: "TEAMPRUEBA",
  });
  enviarFcm.mockResolvedValue([{ clase: "config", status: 400, motivo: "INVALID_ARGUMENT" }]);
  enviarApns.mockResolvedValue([{ clase: "token_muerto", status: 400, motivo: "BadDeviceToken" }]);
});
afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("GET /api/push/diagnostico", () => {
  it.each([
    ["sin credencial", {}],
    ["X-Cron-Secret equivocado", { "x-cron-secret": "otro" }],
    ["Bearer equivocado", { authorization: "Bearer otro" }],
  ])("%s → 401 y no prueba nada", async (_caso, headers) => {
    expect((await GET(con(headers))).status).toBe(401);
    expect(enviarFcm).not.toHaveBeenCalled();
    expect(enviarApns).not.toHaveBeenCalled();
  });

  it("sin CRON_SECRET en el despliegue → 401 aunque manden uno", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(conAuth())).status).toBe(401);
  });

  it("los dos rechazan el token inventado → ok, con FCM en validate_only", async () => {
    const res = await GET(conAuth());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const d = await res.json();
    const ok = { configurado: true, llaveLegible: true, prueba: "ok", ms: expect.any(Number) };
    expect(d).toMatchObject({ fcm: ok, apns: ok });
    expect(enviarFcm.mock.calls[0]?.[3]).toEqual({ validateOnly: true });
    expect(enviarApns.mock.calls[0]?.[1]).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)]);
  });

  it("cualquier otra respuesta sale como motivo corto", async () => {
    enviarFcm.mockResolvedValue([{ clase: "config", status: 400, motivo: "oauth_invalid_grant" }]);
    enviarApns.mockResolvedValue([{ clase: "reintentable", status: null, motivo: "timeout" }]);
    const d = await (await GET(conAuth())).json();
    expect(d.fcm.prueba).toBe("400 oauth_invalid_grant");
    expect(d.apns.prueba).toBe("sin_respuesta timeout");
  });

  it("sin variables, o con una ilegible: lo dice y no sale a la red", async () => {
    delete env.FCM_SERVICE_ACCOUNT_BASE64;
    env.APNS_KEY_P8_BASE64 = "%%%";
    const d = await (await GET(conAuth())).json();
    expect(d.fcm).toEqual({ configurado: false, llaveLegible: false, prueba: "sin_config", ms: 0 });
    expect(d.apns).toEqual({
      configurado: true,
      llaveLegible: false,
      prueba: "llave_ilegible",
      ms: 0,
    });
    expect(enviarFcm).not.toHaveBeenCalled();
    expect(enviarApns).not.toHaveBeenCalled();
  });

  it("no devuelve llaves, identificadores ni el token inventado", async () => {
    const texto = await (await GET(conAuth())).text();
    const inventado = (enviarApns.mock.calls[0]?.[1] as string[])[0]!;
    for (const v of [inventado, "PRIVATE KEY", "KEYPRUEBA1", "TEAMPRUEBA", "proyecto-prueba", "@"])
      expect(texto).not.toContain(v);
  });
});
