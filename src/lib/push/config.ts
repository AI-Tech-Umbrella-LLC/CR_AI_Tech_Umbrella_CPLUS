import "server-only";

/**
 * Llaves de los dos proveedores de push. Existen SOLO en Production de Vercel: en local, en CI y en
 * los previews faltan, y eso es normal, no un error.
 *
 * Todo devuelve null en vez de lanzar, y NUNCA loguea un valor. La llave privada sale de acá como
 * `KeyObject`, no como texto: serializada en un log por accidente no muestra nada.
 */
import { createPrivateKey, type KeyObject } from "node:crypto";
import { getServerEnv } from "@/lib/env";

/** Tema de APNs: el bundle id de la app iOS. */
export const APNS_TOPIC = "com.compoundascend.cartera";

export type ConfigFcm = { projectId: string; clientEmail: string; llave: KeyObject };
export type ConfigApns = { teamId: string; keyId: string; llave: KeyObject };

type Entorno = ReturnType<typeof getServerEnv>;

function entorno(): Partial<Entorno> {
  try {
    return getServerEnv();
  } catch {
    return {};
  }
}

const teamIdDe = (env: Partial<Entorno>) => env.APNS_TEAM_ID ?? env.APPLE_TEAM_ID;

/** ¿Están cargadas las variables? No dice si sirven: eso lo dice `configFcm` / `configApns`. */
export function hayVariablesFcm(): boolean {
  return Boolean(entorno().FCM_SERVICE_ACCOUNT_BASE64);
}

export function hayVariablesApns(): boolean {
  const env = entorno();
  return Boolean(env.APNS_KEY_P8_BASE64 && env.APNS_KEY_ID && teamIdDe(env));
}

/** `Buffer.from(x, "base64")` nunca falla: saltea lo que no entiende. Por eso se valida antes. */
function decodificarBase64(valor: string): string | null {
  const limpio = valor.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(limpio)) return null;
  return Buffer.from(limpio, "base64").toString("utf8");
}

function textoNoVacio(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** Cuenta de servicio de Firebase. null si falta, no decodifica, está incompleta o la llave no es RSA. */
export function configFcm(): ConfigFcm | null {
  try {
    const crudo = entorno().FCM_SERVICE_ACCOUNT_BASE64;
    const json = crudo ? decodificarBase64(crudo) : null;
    if (!json) return null;
    const cuenta = JSON.parse(json) as Record<string, unknown> | null;
    const clientEmail = textoNoVacio(cuenta?.client_email);
    const projectId = textoNoVacio(cuenta?.project_id);
    const pem = textoNoVacio(cuenta?.private_key);
    if (!clientEmail || !projectId || !pem) return null;
    const llave = createPrivateKey(pem);
    if (llave.asymmetricKeyType !== "rsa") return null;
    return { projectId, clientEmail, llave };
  } catch {
    return null;
  }
}

/** Llave de APNs. null si falta algo, no decodifica o el .p8 no es una llave P-256. */
export function configApns(): ConfigApns | null {
  try {
    const env = entorno();
    const teamId = textoNoVacio(teamIdDe(env));
    const keyId = textoNoVacio(env.APNS_KEY_ID);
    const pem = env.APNS_KEY_P8_BASE64 ? decodificarBase64(env.APNS_KEY_P8_BASE64) : null;
    if (!teamId || !keyId || !pem) return null;
    const llave = createPrivateKey(pem);
    // ES256 exige esta curva: otra firmaría sin quejarse y Apple la rechazaría después.
    if (llave.asymmetricKeyDetails?.namedCurve !== "prime256v1") return null;
    return { teamId, keyId, llave };
  } catch {
    return null;
  }
}
