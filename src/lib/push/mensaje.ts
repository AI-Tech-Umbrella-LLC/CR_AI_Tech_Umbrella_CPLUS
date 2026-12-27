import "server-only";

/**
 * Lo que comparten los dos emisores de push (FCM para Android, APNs para iOS): el mensaje único, el
 * resultado de un envío y las piezas puras chicas. Sin red y sin llaves.
 */
import { sign, type KeyObject } from "node:crypto";
import { safeInternalPath } from "@/lib/security/safe-redirect";
import type { TextoDeGasto } from "@/lib/push/texto-de-gasto";
import type { RhythmNotificationKind } from "@/lib/rhythm/notification-log";

/** Tope de cada llamada de red a un proveedor. */
export const TIMEOUT_MS = 5000;

type Comun = {
  /** Pantalla que abre el aviso. Ruta INTERNA: empieza con "/" y no con "//". Si no, no se envía. */
  ruta: string;
  /** Pasado este plazo el proveedor lo descarta en vez de entregarlo tarde. */
  venceEnSegundos: number;
  /**
   * Un aviso con la misma clave reemplaza al anterior en el teléfono. Sin decirlo es el tipo: el
   * recordatorio de hoy tapa al de ayer. Hasta 64 bytes (tope de APNs).
   */
  reemplaza?: string;
  /**
   * Llega a la lista sin sonar ni prender la pantalla. Solo en iPhone: en Android el sonido es del
   * canal, no de cada aviso.
   */
  sinSonido?: boolean;
};

/**
 * Los avisos que salen por push: los tres del ritmo y el gasto que llegó por el correo del banco. El
 * del gasto solo admite sus frases cerradas: un monto, un comercio o un sobre no compilan.
 */
export type MensajePush = Comun &
  (
    | { tipo: RhythmNotificationKind; titulo: string; cuerpo: string }
    | ({ tipo: "gasto_detectado" } & TextoDeGasto)
  );

/**
 * Qué hacer con la respuesta del proveedor:
 *  - entregado: el proveedor lo aceptó.
 *  - token_muerto: ese teléfono ya no recibe; se borra la fila.
 *  - reintentable: falla pasajera (límite, caída, red); el dispositivo se conserva.
 *  - config: algo nuestro está mal (llave, tema, mensaje); el dispositivo se conserva.
 */
export type Clasificacion = "entregado" | "token_muerto" | "reintentable" | "config";

export type ResultadoEnvio = {
  clase: Clasificacion;
  /** Status HTTP; null si no se llamó o no hubo respuesta. */
  status: number | null;
  /** Código corto del proveedor o de la red. Nunca un mensaje libre: podría traer el token. */
  motivo: string | null;
};

/**
 * La ruta tal como se envía, o null si no es interna. Usa el validador compartido: además de "//"
 * rechaza las contrabarras, que un navegador lee como "/".
 */
export function rutaInterna(ruta: unknown): string | null {
  return safeInternalPath(ruta, "") || null;
}

/** Segundos enteros y no negativos, como los piden los dos proveedores. */
export function segundosDeVida(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Deja pasar solo un código corto (`BadDeviceToken`, `INVALID_ARGUMENT`, `invalid_grant`). */
export function codigoCorto(v: unknown): string | null {
  return typeof v === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(v) ? v : null;
}

/** Código (o nombre) de un error de red o de firma, sin su mensaje. */
export function motivoDeError(err: unknown): string {
  const e = err as { name?: unknown; code?: unknown; cause?: { code?: unknown } } | null;
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return "timeout";
  return codigoCorto(e?.cause?.code) ?? codigoCorto(e?.code) ?? codigoCorto(e?.name) ?? "red";
}

/** Firma un JWT compacto. ES256 lleva la firma en r||s (IEEE P1363), no en DER; RS256 no cambia. */
export function firmarJwt(
  cabecera: { alg: "RS256" | "ES256" } & Record<string, string>,
  cuerpo: Record<string, string | number>,
  llave: KeyObject,
): string {
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const datos = `${parte(cabecera)}.${parte(cuerpo)}`;
  const firma = sign(
    "sha256",
    Buffer.from(datos),
    cabecera.alg === "ES256" ? { key: llave, dsaEncoding: "ieee-p1363" } : llave,
  );
  return `${datos}.${firma.toString("base64url")}`;
}
