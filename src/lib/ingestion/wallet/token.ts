/**
 * Token del atajo de Apple Wallet. Se le muestra UNA vez a la persona y solo se
 * guarda su sha256: con la base de datos en la mano no se puede reconstruir.
 * Nunca se loguea. Puro (node:crypto), sin "server-only" para poder probarlo.
 */
import { createHash, randomBytes } from "node:crypto";

const PREFIJO = "cpw_";

/** Token nuevo: prefijo + 32 bytes aleatorios en base64url (43 caracteres). */
export function generarTokenWallet(): string {
  return PREFIJO + randomBytes(32).toString("base64url");
}

/** sha256 hex del token, que es lo único que se guarda. */
export function hashTokenWallet(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Comillas que puede dejar un copiar/pegar (rectas y tipográficas, que iOS pone solas).
const COMILLAS = new Set(['"', "'", "\u201C", "\u201D", "\u2018", "\u2019", "`"]);
// base64url: lo único que puede traer un token después del prefijo.
const CUERPO_VALIDO = /^[A-Za-z0-9_-]+$/;
const MAX_CABECERA = 1000;

/** Una pasada de limpieza: espacios, un par de comillas y un «Bearer» delante. */
function pelarUnaVez(s: string): string {
  let t = s.trim();
  if (t.length >= 2 && COMILLAS.has(t[0]!) && COMILLAS.has(t[t.length - 1]!)) {
    t = t.slice(1, -1).trim();
  }
  if (t.slice(0, 6).toLowerCase() === "bearer") t = t.slice(6).trim();
  return t;
}

/**
 * Token de la cabecera `Authorization`, o null si no trae uno válido.
 *
 * Tolerante con lo que deja armar un atajo a mano o pegar desde el portapapeles: acepta
 * «Bearer cpw_…», «cpw_…» sola, «Bearer Bearer cpw_…» (la persona pegó la cabecera entera donde
 * el atajo ya pone «Bearer»), espacios o saltos de línea alrededor y comillas. Lo que queda tiene
 * que ser el prefijo + base64url, sin nada en medio. Sin regex con retroceso: solo cortes de texto.
 * Nunca se loguea ni se devuelve en un error.
 */
export function tokenDeAutorizacion(header: string | null): string | null {
  if (!header || header.length > MAX_CABECERA) return null;
  let t = header;
  // Unas pocas pasadas alcanzan para «"Bearer Bearer cpw_…"»; el tope evita un bucle largo.
  for (let i = 0; i < 4; i += 1) {
    const siguiente = pelarUnaVez(t);
    if (siguiente === t) break;
    t = siguiente;
  }
  if (!t.startsWith(PREFIJO) || t.length > 200) return null;
  if (!CUERPO_VALIDO.test(t.slice(PREFIJO.length))) return null;
  return t;
}
