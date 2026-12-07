import "server-only";

/**
 * Revocación del token de Sign in with Apple al borrar la cuenta (Apple TN3194, guideline
 * 5.1.1(v)). Si la cuenta se creó o entró con Apple, borrarla tiene que cortar también el
 * vínculo con Apple: así, en Ajustes → Apple ID → «Iniciar sesión con Apple», la app deja de
 * figurar, y un Sign in with Apple posterior empieza de cero.
 *
 * Flujo (lo pide la app iOS antes del borrado, ver `apple-native.ts`):
 *   1. La app vuelve a mostrar la hoja nativa de Apple y obtiene un `authorizationCode` fresco
 *      (dura 5 minutos y es de un solo uso).
 *   2. Acá: `client_secret` = JWT ES256 firmado con la llave de Sign in with Apple.
 *   3. POST /auth/token (grant_type=authorization_code) → refresh_token / access_token.
 *   4. POST /auth/revoke con el refresh_token (o el access_token si no vino).
 *
 * NUNCA lanza: si algo falla se registra en Sentry SIN PII (ni code, ni tokens, ni sub, ni
 * correo: solo el motivo y el status HTTP) y el borrado sigue. Que la revocación falle no
 * puede dejar a la persona atrapada en una cuenta que pidió borrar.
 */
import { createPrivateKey, sign } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

/** Bundle id de la app iOS: el `client_id` de un Sign in with Apple nativo. */
export const APPLE_CLIENT_ID = "com.compoundascend.cartera";
const APPLE_ISSUER = "https://appleid.apple.com";
const TIMEOUT_MS = 8000;

export type ConfigApple = { teamId: string; keyId: string; privateKey: string };

export type MotivoNoRevocado =
  | "sin_config" // faltan APPLE_TEAM_ID / APPLE_SIWA_KEY_ID / APPLE_SIWA_PRIVATE_KEY
  | "sin_codigo" // fuera de iOS nativo (web, Android) o la hoja no dio código
  | "firma_fallo" // la llave no sirve para firmar ES256
  | "canje_fallo" // /auth/token respondió error
  | "sin_token" // /auth/token respondió 200 sin refresh_token ni access_token
  | "sub_distinto" // el código es de OTRO Apple ID: no se revoca lo ajeno
  | "revocacion_fallo" // /auth/revoke respondió error
  | "red"; // timeout o fallo de red

export type ResultadoRevocacion =
  { ok: true } | { ok: false; motivo: MotivoNoRevocado; status?: number };

/** Lee la config del entorno. null si falta algo. Acepta "\n" literales en la llave (Vercel). */
export function configAppleDelEntorno(): ConfigApple | null {
  const env = getServerEnv();
  const teamId = env.APPLE_TEAM_ID;
  const keyId = env.APPLE_SIWA_KEY_ID;
  const pk = env.APPLE_SIWA_PRIVATE_KEY;
  if (!teamId || !keyId || !pk) return null;
  return { teamId, keyId, privateKey: pk.replace(/\\n/g, "\n") };
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * `client_secret` de Apple: JWT ES256 con iss = Team ID, sub = bundle id, aud = appleid.apple.com,
 * kid = Key ID en el header. Vive 5 minutos: se firma uno por borrado, no hace falta más.
 */
export function firmarClientSecretApple(
  cfg: ConfigApple,
  ahoraSeg = Math.floor(Date.now() / 1000),
): string {
  const header = { alg: "ES256", kid: cfg.keyId };
  const payload = {
    iss: cfg.teamId,
    iat: ahoraSeg,
    exp: ahoraSeg + 300,
    aud: APPLE_ISSUER,
    sub: APPLE_CLIENT_ID,
  };
  const datos = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  // JWS ES256 lleva la firma en formato r||s (IEEE P1363), no DER: sin `dsaEncoding` Apple la rechaza.
  const firma = sign("sha256", Buffer.from(datos), {
    key: createPrivateKey(cfg.privateKey),
    dsaEncoding: "ieee-p1363",
  });
  return `${datos}.${base64url(firma)}`;
}

/** `sub` del id_token que devuelve /auth/token. Sin verificar firma: viene directo de Apple por TLS. */
function subDelIdToken(idToken: unknown): string | null {
  if (typeof idToken !== "string") return null;
  const parte = idToken.split(".")[1];
  if (!parte) return null;
  try {
    const p = JSON.parse(Buffer.from(parte, "base64url").toString("utf8")) as { sub?: unknown };
    return typeof p.sub === "string" ? p.sub : null;
  } catch {
    return null;
  }
}

async function postForm(
  fetchImpl: typeof fetch,
  path: "/auth/token" | "/auth/revoke",
  campos: Record<string, string>,
): Promise<Response> {
  return fetchImpl(`${APPLE_ISSUER}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(campos).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/**
 * Canjea el `authorizationCode` y revoca el token resultante. Nunca lanza.
 *
 * `subEsperado` es el `sub` de la identidad apple de la cuenta (Supabase `identities`): si el
 * código vino de OTRO Apple ID (la hoja deja elegir), no se revoca un vínculo que no es de esta
 * cuenta.
 */
export async function revocarTokenApple(
  code: string,
  opts: { cfg: ConfigApple | null; subEsperado?: string | null; fetchImpl?: typeof fetch },
): Promise<ResultadoRevocacion> {
  const { cfg, subEsperado = null, fetchImpl = fetch } = opts;
  if (!cfg) return { ok: false, motivo: "sin_config" };

  let clientSecret: string;
  try {
    clientSecret = firmarClientSecretApple(cfg);
  } catch {
    return { ok: false, motivo: "firma_fallo" };
  }

  try {
    const canje = await postForm(fetchImpl, "/auth/token", {
      client_id: APPLE_CLIENT_ID,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
    });
    if (!canje.ok) return { ok: false, motivo: "canje_fallo", status: canje.status };
    const tokens = (await canje.json().catch(() => ({}))) as {
      refresh_token?: unknown;
      access_token?: unknown;
      id_token?: unknown;
    };

    const sub = subDelIdToken(tokens.id_token);
    if (subEsperado && sub && sub !== subEsperado) return { ok: false, motivo: "sub_distinto" };

    const refresh = typeof tokens.refresh_token === "string" ? tokens.refresh_token : null;
    const access = typeof tokens.access_token === "string" ? tokens.access_token : null;
    const token = refresh ?? access;
    if (!token) return { ok: false, motivo: "sin_token" };

    const rev = await postForm(fetchImpl, "/auth/revoke", {
      client_id: APPLE_CLIENT_ID,
      client_secret: clientSecret,
      token,
      token_type_hint: refresh ? "refresh_token" : "access_token",
    });
    if (!rev.ok) return { ok: false, motivo: "revocacion_fallo", status: rev.status };
    return { ok: true };
  } catch {
    return { ok: false, motivo: "red" };
  }
}

/**
 * `sub` de Apple de la cuenta, si entró con Apple. `identity_data.sub` es el estable; `id` es el
 * mismo valor en las identidades de Supabase y queda de respaldo.
 */
export function subDeApple(
  identities:
    | ReadonlyArray<{
        provider?: string;
        id?: string;
        identity_data?: Record<string, unknown> | null;
      }>
    | null
    | undefined,
): string | null {
  const apple = identities?.find((i) => i.provider === "apple");
  if (!apple) return null;
  const sub = apple.identity_data?.sub;
  if (typeof sub === "string" && sub) return sub;
  return apple.id || null;
}

/** Registra que no se pudo revocar. Solo motivo y status: cero PII. */
export function registrarNoRevocado(r: { motivo: MotivoNoRevocado; status?: number }): void {
  logger.warn("apple_revocacion_no_hecha", { motivo: r.motivo, status: r.status ?? null });
  Sentry.captureMessage("apple_revocacion_no_hecha", {
    level: "warning",
    tags: { motivo: r.motivo, status: r.status === undefined ? "n/a" : String(r.status) },
  });
}

/**
 * Lo que llama el borrado de cuenta. Solo hace algo si la cuenta tiene identidad apple. Sin
 * código (web, Android, o la hoja no lo dio) registra que no se pudo revocar y sigue. Nunca lanza.
 */
export async function revocarAppleAlBorrar(input: {
  subApple: string | null;
  code: string | null;
  cfg?: ConfigApple | null;
  fetchImpl?: typeof fetch;
}): Promise<ResultadoRevocacion | null> {
  if (!input.subApple) return null; // no entró con Apple: nada que revocar
  if (!input.code) {
    const r = { ok: false as const, motivo: "sin_codigo" as const };
    registrarNoRevocado(r);
    return r;
  }
  let cfg: ConfigApple | null;
  try {
    cfg = input.cfg !== undefined ? input.cfg : configAppleDelEntorno();
  } catch {
    cfg = null;
  }
  const r = await revocarTokenApple(input.code, {
    cfg,
    subEsperado: input.subApple,
    fetchImpl: input.fetchImpl,
  });
  if (!r.ok) registrarNoRevocado(r);
  else logger.info("apple_revocacion_ok");
  return r;
}
