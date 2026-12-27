import "server-only";

/**
 * Emisor de iOS: APNs directo por HTTP/2 (`node:http2`; `fetch` no habla HTTP/2 con APNs), sin SDK.
 *
 * Ambiente de PRODUCCIÓN siempre: todos los builds instalables salen de TestFlight o de la tienda.
 * Un build instalado desde Xcode recibe un token de sandbox, y acá daría BadDeviceToken.
 *
 * NUNCA lanza: cada envío devuelve su clasificación. No loguea: eso lo hace quien llama.
 */
import { connect, constants, type ClientHttp2Session } from "node:http2";
import { APNS_TOPIC, type ConfigApns } from "@/lib/push/config";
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

const APNS_URL = "https://api.push.apple.com";
/** Apple pide renovar el token como máximo cada 20 minutos y como mínimo cada hora. */
const VIDA_JWT_SEG = 50 * 60;

/** Token de proveedor. Pura: el reloj entra por parámetro. */
export function firmarJwtApns(cfg: ConfigApns, ahoraSeg: number): string {
  return firmarJwt({ alg: "ES256", kid: cfg.keyId }, { iss: cfg.teamId, iat: ahoraSeg }, cfg.llave);
}

/** Cabeceras y cuerpo del pedido, o null si la ruta no es interna. */
export function armarPedidoApns(token: string, jwt: string, m: MensajePush, ahoraSeg: number) {
  const ruta = rutaInterna(m.ruta);
  if (!ruta) return null;
  return {
    headers: {
      ":method": "POST",
      ":path": `/3/device/${encodeURIComponent(token)}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": APNS_TOPIC,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(ahoraSeg + segundosDeVida(m.venceEnSegundos)),
      "apns-collapse-id": m.reemplaza ?? m.tipo,
    },
    body: {
      aps: {
        alert: { title: m.titulo, body: m.cuerpo },
        // «passive»: queda en la lista sin sonar. Nunca time-sensitive ni critical: esos se saltan
        // el modo de concentración de la persona.
        ...(m.sinSonido ? { "interruption-level": "passive" } : { sound: "default" }),
      },
      tipo: m.tipo,
      ruta,
    },
  };
}

export function clasificarApns(status: number, motivo: string | null): Clasificacion {
  if (status === 200) return "entregado";
  if (status === 410) return "token_muerto";
  if (status === 400 && (motivo === "BadDeviceToken" || motivo === "DeviceTokenNotForTopic")) {
    return "token_muerto";
  }
  if (status === 429 || status >= 500) return "reintentable";
  return "config";
}

let jwtGuardado: { valor: string; firmadoEnSeg: number } | null = null;

/** Descarta el token de proveedor en memoria. */
export function olvidarJwtApns(): void {
  jwtGuardado = null;
}

function jwtVigente(cfg: ConfigApns, ahoraSeg: number): string {
  if (!jwtGuardado || ahoraSeg - jwtGuardado.firmadoEnSeg >= VIDA_JWT_SEG) {
    jwtGuardado = { valor: firmarJwtApns(cfg, ahoraSeg), firmadoEnSeg: ahoraSeg };
  }
  return jwtGuardado.valor;
}

function motivoApns(cuerpo: string): string | null {
  try {
    return codigoCorto((JSON.parse(cuerpo) as { reason?: unknown } | null)?.reason);
  } catch {
    return null;
  }
}

/** Un pedido sobre la sesión abierta. Siempre resuelve, a lo sumo en `timeoutMs`. */
function pedir(
  sesion: ClientHttp2Session,
  pedido: NonNullable<ReturnType<typeof armarPedidoApns>>,
  timeoutMs: number,
): Promise<ResultadoEnvio> {
  return new Promise((resolve) => {
    let status: number | null = null;
    let cuerpo = "";
    const sinRespuesta = (motivo: string) => {
      clearTimeout(reloj);
      resolve({ clase: "reintentable", status: null, motivo });
    };
    const reloj = setTimeout(() => {
      sinRespuesta("timeout");
      req?.close(constants.NGHTTP2_CANCEL);
    }, timeoutMs);

    let req: ReturnType<ClientHttp2Session["request"]> | null = null;
    try {
      req = sesion.request(pedido.headers);
      req.setEncoding("utf8");
      req.on("response", (h) => {
        status = h[":status"] ?? null;
      });
      req.on("data", (parte: string) => {
        cuerpo += parte;
      });
      req.on("end", () => {
        if (status === null) return; // cortado sin respuesta: lo resuelve "error" o "close"
        clearTimeout(reloj);
        const motivo = status === 200 ? null : motivoApns(cuerpo);
        resolve({ clase: clasificarApns(status, motivo), status, motivo });
      });
      req.on("error", (err) => sinRespuesta(motivoDeError(err)));
      req.on("close", () => sinRespuesta("conexion_cerrada"));
      req.end(JSON.stringify(pedido.body));
    } catch (err) {
      sinRespuesta(motivoDeError(err));
    }
  });
}

/**
 * Envía el mismo mensaje a varios dispositivos por UNA sesión HTTP/2, que se cierra siempre. Un
 * resultado por token, en el mismo orden.
 */
export async function enviarApns(
  cfg: ConfigApns,
  tokens: string[],
  mensaje: MensajePush,
  opts: { conectar?: () => ClientHttp2Session; timeoutMs?: number } = {},
): Promise<ResultadoEnvio[]> {
  if (tokens.length === 0) return [];
  const paraTodos = (r: ResultadoEnvio) => tokens.map(() => r);
  if (!rutaInterna(mensaje.ruta)) {
    return paraTodos({ clase: "config", status: null, motivo: "ruta_invalida" });
  }

  const ahoraSeg = Math.floor(Date.now() / 1000);
  let jwt: string;
  try {
    jwt = jwtVigente(cfg, ahoraSeg);
  } catch {
    return paraTodos({ clase: "config", status: null, motivo: "firma_fallo" });
  }

  let sesion: ClientHttp2Session | null = null;
  try {
    const abierta = (opts.conectar ?? (() => connect(APNS_URL)))();
    sesion = abierta;
    // Sin este oyente, un corte de conexión tumba el proceso. El motivo le llega a cada pedido.
    abierta.on("error", () => {});
    const resultados = await Promise.all(
      tokens.map(async (token): Promise<ResultadoEnvio> => {
        const pedido = armarPedidoApns(token, jwt, mensaje, ahoraSeg)!;
        return pedir(abierta, pedido, opts.timeoutMs ?? TIMEOUT_MS);
      }),
    );
    if (resultados.some((r) => r.status === 403 && r.motivo === "ExpiredProviderToken")) {
      olvidarJwtApns();
    }
    return resultados;
  } catch (err) {
    return paraTodos({ clase: "reintentable", status: null, motivo: motivoDeError(err) });
  } finally {
    // destroy y no close: a esta altura todos los pedidos ya resolvieron, y close esperaría a uno
    // que venció por tiempo.
    sesion?.destroy();
  }
}
