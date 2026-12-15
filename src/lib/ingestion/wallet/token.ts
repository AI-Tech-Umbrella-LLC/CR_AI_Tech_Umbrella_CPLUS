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

/** Token de `Authorization: Bearer <token>`, o null si la cabecera no lo trae. */
export function tokenDeAutorizacion(header: string | null): string | null {
  const m = header?.match(/^Bearer\s+(\S+)\s*$/i);
  const token = m?.[1] ?? null;
  if (!token || !token.startsWith(PREFIJO) || token.length > 200) return null;
  return token;
}
