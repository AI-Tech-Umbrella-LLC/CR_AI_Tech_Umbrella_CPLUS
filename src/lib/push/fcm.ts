import "server-only";

/**
 * Emisor de Android: FCM HTTP v1, sin SDK.
 *
 *   1. JWT RS256 firmado con la cuenta de servicio → access token de Google (dura una hora).
 *   2. POST messages:send con ese token, una llamada por dispositivo.
 *
 * NUNCA lanza: cada envío devuelve su clasificación. No loguea: eso lo hace quien llama.
 */
import type { ConfigFcm } from "@/lib/push/config";
import {
  TIMEOUT_MS,
  codigoCorto,
  firmarJwt,
  motivoDeError,
  rutaInterna,
  segundosDeVida,
  type Clasificacion,
  type MensajePush,
  type ResultadoEnvio,
} from "@/lib/push/mensaje";

const OAUTH_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const VIDA_JWT_SEG = 3600;
/** El token se renueva un minuto antes de vencer. */
const MARGEN_MS = 60_000;
/** Canal de Android de todos los avisos. La app lo crea con este mismo id. */
const CANAL_ANDROID = "ritmo";

/** JWT que se canjea por el access token. Pura: el reloj entra por parámetro. */
export function firmarJwtFcm(cfg: ConfigFcm, ahoraSeg: number): string {
  return firmarJwt(
    { alg: "RS256", typ: "JWT" },
    {
      iss: cfg.clientEmail,
      scope: SCOPE,
      aud: OAUTH_URL,
      iat: ahoraSeg,
      exp: ahoraSeg + VIDA_JWT_SEG,
    },
    cfg.llave,
  );
}

/** Cuerpo de messages:send, o null si la ruta no es interna. */
export function armarMensajeFcm(token: string, m: MensajePush, validateOnly = false) {
  const ruta = rutaInterna(m.ruta);
  if (!ruta) return null;
  return {
    // FCM valida todo —credencial, token y mensaje— y no entrega nada.
    ...(validateOnly ? { validate_only: true } : {}),
    message: {
      token,
      notification: { title: m.titulo, body: m.cuerpo },
      data: { tipo: m.tipo, ruta },
      android: {
        ttl: `${segundosDeVida(m.venceEnSegundos)}s`,
        collapse_key: m.reemplaza ?? m.tipo,
        notification: { channel_id: CANAL_ANDROID },
      },
    },
  };
}

/**
 * `INVALID_ARGUMENT` es config y NO token_muerto: FCM responde lo mismo por un token malformado que
 * por un mensaje mal armado, y borrar por eso vaciaría la tabla entera ante un error nuestro.
 */
export function clasificarFcm(status: number, motivo: string | null): Clasificacion {
  if (status === 200) return "entregado";
  if (status === 404 && motivo === "UNREGISTERED") return "token_muerto";
  if (status === 429 || status >= 500) return "reintentable";
  return "config";
}

/** El código de FCM (`details[].errorCode`) dice más que el genérico de Google (`status`). */
export function motivoFcm(cuerpo: unknown): string | null {
  const error = (cuerpo as { error?: { status?: unknown; details?: unknown } } | null)?.error;
  const detalles: unknown[] = Array.isArray(error?.details) ? error.details : [];
  for (const d of detalles) {
    const codigo = codigoCorto((d as { errorCode?: unknown } | null)?.errorCode);
    if (codigo) return codigo;
  }
  return codigoCorto(error?.status);
}

let accesoGuardado: { valor: string; renovarEnMs: number } | null = null;

/** Descarta el access token en memoria. */
export function olvidarAccesoFcm(): void {
  accesoGuardado = null;
}

type Acceso = { ok: true; valor: string } | { ok: false; error: ResultadoEnvio };

async function obtenerAcceso(cfg: ConfigFcm, fetchImpl: typeof fetch): Promise<Acceso> {
  if (accesoGuardado && Date.now() < accesoGuardado.renovarEnMs) {
    return { ok: true, valor: accesoGuardado.valor };
  }
  const falla = (clase: Clasificacion, status: number | null, motivo: string): Acceso => ({
    ok: false,
    error: { clase, status, motivo },
  });

  const ahoraMs = Date.now();
  let assertion: string;
  try {
    assertion = firmarJwtFcm(cfg, Math.floor(ahoraMs / 1000));
  } catch {
    return falla("config", null, "firma_fallo");
  }
  try {
    const res = await fetchImpl(OAUTH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const cuerpo = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
      error?: unknown;
    } | null;
    // El prefijo distingue «Google no aceptó la cuenta» de «FCM no aceptó el mensaje».
    if (!res.ok) {
      const pasajera = res.status === 429 || res.status >= 500;
      const motivo = `oauth_${codigoCorto(cuerpo?.error) ?? "error"}`;
      return falla(pasajera ? "reintentable" : "config", res.status, motivo);
    }
    if (typeof cuerpo?.access_token !== "string" || !cuerpo.access_token) {
      return falla("config", res.status, "oauth_sin_token");
    }
    const vida = typeof cuerpo.expires_in === "number" ? cuerpo.expires_in : VIDA_JWT_SEG;
    accesoGuardado = {
      valor: cuerpo.access_token,
      renovarEnMs: ahoraMs + vida * 1000 - MARGEN_MS,
    };
    return { ok: true, valor: cuerpo.access_token };
  } catch (err) {
    return falla("reintentable", null, `oauth_${motivoDeError(err)}`);
  }
}

/** Envía el mismo mensaje a varios dispositivos. Un resultado por token, en el mismo orden. */
export async function enviarFcm(
  cfg: ConfigFcm,
  tokens: string[],
  mensaje: MensajePush,
  opts: { validateOnly?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<ResultadoEnvio[]> {
  if (tokens.length === 0) return [];
  if (!rutaInterna(mensaje.ruta)) {
    return tokens.map(() => ({ clase: "config", status: null, motivo: "ruta_invalida" }));
  }
  const fetchImpl = opts.fetchImpl ?? fetch;
  const acceso = await obtenerAcceso(cfg, fetchImpl);
  if (!acceso.ok) return tokens.map(() => acceso.error);

  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/messages:send`;
  return Promise.all(
    tokens.map(async (token): Promise<ResultadoEnvio> => {
      try {
        const res = await fetchImpl(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${acceso.valor}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(armarMensajeFcm(token, mensaje, opts.validateOnly)),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const motivo = res.ok ? null : motivoFcm(await res.json().catch(() => null));
        // Google lo revocó antes de tiempo: guardarlo haría fallar todo hasta que venza.
        if (res.status === 401) olvidarAccesoFcm();
        return { clase: clasificarFcm(res.status, motivo), status: res.status, motivo };
      } catch (err) {
        return { clase: "reintentable", status: null, motivo: motivoDeError(err) };
      }
    }),
  );
}
