/**
 * Revocar Sign in with Apple al borrar la cuenta (Apple TN3194).
 *
 * Fija: el client_secret (JWT ES256 con iss/sub/aud/kid correctos y firma verificable), el canje
 * del código y la revocación con fetch mockeado, y que NINGÚN fallo lance — el borrado sigue y
 * queda registrado en Sentry sin PII.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { generateKeyPairSync, verify } from "node:crypto";

vi.mock("server-only", () => ({}));

const sentry = vi.hoisted(() => ({ captureMessage: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);

const env = vi.hoisted(() => ({
  vals: {} as Record<string, string | undefined>,
}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => env.vals }));

import {
  APPLE_CLIENT_ID,
  configAppleDelEntorno,
  firmarClientSecretApple,
  revocarAppleAlBorrar,
  revocarTokenApple,
  subDeApple,
  type ConfigApple,
} from "@/modules/account/services/apple-revocacion";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const cfg: ConfigApple = { teamId: "TEAM123456", keyId: "KEY9876543", privateKey: PEM };

const SUB = "001234.abcdef.0001";
const CODE = "c0de-de-apple";

function b64json(o: unknown): string {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}
function idToken(sub: string): string {
  return `${b64json({ alg: "RS256" })}.${b64json({ iss: "https://appleid.apple.com", sub })}.firma`;
}
function respuesta(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** fetch falso: responde por ruta y guarda lo que se le mandó. */
function fetchFalso(rutas: {
  token?: () => Response | Promise<Response>;
  revoke?: () => Response | Promise<Response>;
}) {
  const llamadas: { url: string; body: URLSearchParams }[] = [];
  const impl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    llamadas.push({ url: u, body: new URLSearchParams(String(init?.body ?? "")) });
    if (u.endsWith("/auth/token")) return rutas.token ? rutas.token() : respuesta(500);
    if (u.endsWith("/auth/revoke")) return rutas.revoke ? rutas.revoke() : respuesta(500);
    return respuesta(404);
  });
  return { impl: impl as unknown as typeof fetch, llamadas };
}

beforeEach(() => {
  sentry.captureMessage.mockClear();
  env.vals = {};
});

describe("firmarClientSecretApple", () => {
  it("JWT ES256: kid en el header; iss=Team ID, sub=bundle id, aud=appleid; firma P1363 válida", () => {
    const jwt = firmarClientSecretApple(cfg, 1_800_000_000);
    const [h, p, s] = jwt.split(".");
    expect(JSON.parse(Buffer.from(h!, "base64url").toString())).toEqual({
      alg: "ES256",
      kid: "KEY9876543",
    });
    expect(JSON.parse(Buffer.from(p!, "base64url").toString())).toEqual({
      iss: "TEAM123456",
      iat: 1_800_000_000,
      exp: 1_800_000_300,
      aud: "https://appleid.apple.com",
      sub: "com.compoundascend.cartera",
    });
    const firma = Buffer.from(s!, "base64url");
    expect(firma.length).toBe(64); // r||s, no DER
    expect(
      verify(
        "sha256",
        Buffer.from(`${h}.${p}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        firma,
      ),
    ).toBe(true);
  });
});

describe("revocarTokenApple", () => {
  it("canjea el código y revoca el refresh_token", async () => {
    const f = fetchFalso({
      token: () =>
        respuesta(200, { refresh_token: "rt-1", access_token: "at-1", id_token: idToken(SUB) }),
      revoke: () => respuesta(200),
    });
    const r = await revocarTokenApple(CODE, { cfg, subEsperado: SUB, fetchImpl: f.impl });
    expect(r).toEqual({ ok: true });

    expect(f.llamadas).toHaveLength(2);
    const [canje, rev] = f.llamadas;
    expect(canje!.url).toBe("https://appleid.apple.com/auth/token");
    expect(canje!.body.get("grant_type")).toBe("authorization_code");
    expect(canje!.body.get("code")).toBe(CODE);
    expect(canje!.body.get("client_id")).toBe(APPLE_CLIENT_ID);
    expect(canje!.body.get("client_secret")?.split(".")).toHaveLength(3);

    expect(rev!.url).toBe("https://appleid.apple.com/auth/revoke");
    expect(rev!.body.get("token")).toBe("rt-1");
    expect(rev!.body.get("token_type_hint")).toBe("refresh_token");
    expect(rev!.body.get("client_id")).toBe(APPLE_CLIENT_ID);
  });

  it("sin refresh_token revoca el access_token", async () => {
    const f = fetchFalso({
      token: () => respuesta(200, { access_token: "at-1", id_token: idToken(SUB) }),
      revoke: () => respuesta(200),
    });
    expect(await revocarTokenApple(CODE, { cfg, subEsperado: SUB, fetchImpl: f.impl })).toEqual({
      ok: true,
    });
    expect(f.llamadas[1]!.body.get("token")).toBe("at-1");
    expect(f.llamadas[1]!.body.get("token_type_hint")).toBe("access_token");
  });

  it("canje rechazado (código vencido/usado) → canje_fallo, sin llamar a revoke", async () => {
    const f = fetchFalso({ token: () => respuesta(400, { error: "invalid_grant" }) });
    expect(await revocarTokenApple(CODE, { cfg, fetchImpl: f.impl })).toEqual({
      ok: false,
      motivo: "canje_fallo",
      status: 400,
    });
    expect(f.llamadas).toHaveLength(1);
  });

  it("canje 200 sin tokens → sin_token", async () => {
    const f = fetchFalso({ token: () => respuesta(200, {}) });
    expect(await revocarTokenApple(CODE, { cfg, fetchImpl: f.impl })).toEqual({
      ok: false,
      motivo: "sin_token",
    });
  });

  it("el código es de OTRO Apple ID → no revoca lo ajeno", async () => {
    const f = fetchFalso({
      token: () => respuesta(200, { refresh_token: "rt-x", id_token: idToken("otro.sub") }),
      revoke: () => respuesta(200),
    });
    expect(await revocarTokenApple(CODE, { cfg, subEsperado: SUB, fetchImpl: f.impl })).toEqual({
      ok: false,
      motivo: "sub_distinto",
    });
    expect(f.llamadas).toHaveLength(1);
  });

  it("revoke rechazado → revocacion_fallo con status", async () => {
    const f = fetchFalso({
      token: () => respuesta(200, { refresh_token: "rt-1", id_token: idToken(SUB) }),
      revoke: () => respuesta(400, { error: "invalid_client" }),
    });
    expect(await revocarTokenApple(CODE, { cfg, subEsperado: SUB, fetchImpl: f.impl })).toEqual({
      ok: false,
      motivo: "revocacion_fallo",
      status: 400,
    });
  });

  it("red caída / timeout → red, sin lanzar", async () => {
    const f = fetchFalso({
      token: () => {
        throw new DOMException("timeout", "TimeoutError");
      },
    });
    expect(await revocarTokenApple(CODE, { cfg, fetchImpl: f.impl })).toEqual({
      ok: false,
      motivo: "red",
    });
  });

  it("sin config → sin_config, sin tocar la red", async () => {
    const f = fetchFalso({});
    expect(await revocarTokenApple(CODE, { cfg: null, fetchImpl: f.impl })).toEqual({
      ok: false,
      motivo: "sin_config",
    });
    expect(f.llamadas).toHaveLength(0);
  });

  it("llave inválida → firma_fallo, sin tocar la red", async () => {
    const f = fetchFalso({});
    expect(
      await revocarTokenApple(CODE, {
        cfg: { ...cfg, privateKey: "no es un PEM" },
        fetchImpl: f.impl,
      }),
    ).toEqual({ ok: false, motivo: "firma_fallo" });
    expect(f.llamadas).toHaveLength(0);
  });
});

describe("revocarAppleAlBorrar (lo que llama el borrado)", () => {
  it("cuenta sin Apple → no hace nada ni registra", async () => {
    const f = fetchFalso({});
    expect(
      await revocarAppleAlBorrar({ subApple: null, code: CODE, cfg, fetchImpl: f.impl }),
    ).toBeNull();
    expect(f.llamadas).toHaveLength(0);
    expect(sentry.captureMessage).not.toHaveBeenCalled();
  });

  it("Apple sin código (web/Android) → registra sin_codigo y deja seguir", async () => {
    const r = await revocarAppleAlBorrar({ subApple: SUB, code: null, cfg });
    expect(r).toEqual({ ok: false, motivo: "sin_codigo" });
    expect(sentry.captureMessage).toHaveBeenCalledWith("apple_revocacion_no_hecha", {
      level: "warning",
      tags: { motivo: "sin_codigo", status: "n/a" },
    });
  });

  it("fallo de revocación → Sentry SIN PII (ni code, ni tokens, ni sub)", async () => {
    const f = fetchFalso({
      token: () => respuesta(200, { refresh_token: "rt-secreto", id_token: idToken(SUB) }),
      revoke: () => respuesta(503),
    });
    const r = await revocarAppleAlBorrar({ subApple: SUB, code: CODE, cfg, fetchImpl: f.impl });
    expect(r).toEqual({ ok: false, motivo: "revocacion_fallo", status: 503 });
    expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
    const enviado = JSON.stringify(sentry.captureMessage.mock.calls[0]);
    for (const pii of [CODE, "rt-secreto", SUB]) expect(enviado).not.toContain(pii);
  });

  it("éxito → no registra error", async () => {
    const f = fetchFalso({
      token: () => respuesta(200, { refresh_token: "rt-1", id_token: idToken(SUB) }),
      revoke: () => respuesta(200),
    });
    expect(
      await revocarAppleAlBorrar({ subApple: SUB, code: CODE, cfg, fetchImpl: f.impl }),
    ).toEqual({
      ok: true,
    });
    expect(sentry.captureMessage).not.toHaveBeenCalled();
  });

  it("toma la config del entorno; sin variables registra sin_config", async () => {
    const r = await revocarAppleAlBorrar({ subApple: SUB, code: CODE });
    expect(r).toEqual({ ok: false, motivo: "sin_config" });
  });
});

describe("configAppleDelEntorno", () => {
  it("null si falta alguna", () => {
    env.vals = { APPLE_TEAM_ID: "T", APPLE_SIWA_KEY_ID: "K" };
    expect(configAppleDelEntorno()).toBeNull();
  });

  it("convierte los \\n literales de Vercel en saltos de línea", () => {
    env.vals = {
      APPLE_TEAM_ID: "T",
      APPLE_SIWA_KEY_ID: "K",
      APPLE_SIWA_PRIVATE_KEY: PEM.replace(/\n/g, "\\n"),
    };
    const c = configAppleDelEntorno();
    expect(c?.privateKey).toBe(PEM);
    expect(() => firmarClientSecretApple(c!)).not.toThrow();
  });
});

describe("subDeApple", () => {
  it("toma identity_data.sub de la identidad apple", () => {
    expect(
      subDeApple([
        { provider: "email", id: "x" },
        { provider: "apple", id: "id-fallback", identity_data: { sub: SUB } },
      ]),
    ).toBe(SUB);
  });
  it("sin identity_data.sub usa el id", () => {
    expect(subDeApple([{ provider: "apple", id: "id-fallback", identity_data: {} }])).toBe(
      "id-fallback",
    );
  });
  it("sin identidad apple → null", () => {
    expect(subDeApple([{ provider: "google", id: "g" }])).toBeNull();
    expect(subDeApple(undefined)).toBeNull();
  });
});
