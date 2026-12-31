/**
 * Enlaces de correo que se confirman en `/auth/confirm` con `token_hash` + `verifyOtp`.
 *
 * Lista CERRADA de tipos: el `type` llega en la URL y decide qué verifica Supabase. Para sumar
 * otro (cambio de correo), se agrega acá con su destino y se cambia su plantilla.
 */
import { safeInternalPath } from "@/lib/security/safe-redirect";

/** Tipo aceptado → a dónde va si el enlace no trae un `next` válido. */
const DESTINO_POR_TIPO = {
  recovery: "/reset-password/nueva",
  signup: "/bienvenida",
} as const;

export type TipoEnlace = keyof typeof DESTINO_POR_TIPO;

export type EnlaceCorreo = { type: TipoEnlace; tokenHash: string; next: string };

/**
 * La plantilla del alta manda en `next` el `{{ .RedirectTo }}` de Supabase, que es la URL entera
 * de `/auth/callback` con el destino adentro. Se saca ese destino, y no se cambia lo que pide el
 * alta, para que los correos ya enviados y la plantilla anterior sigan sirviendo.
 */
function destinoPedido(next: unknown): unknown {
  if (typeof next !== "string" || !/^https?:\/\//i.test(next)) return next;
  try {
    const url = new URL(next);
    return url.pathname === "/auth/callback" ? url.searchParams.get("next") : null;
  } catch {
    return null;
  }
}

/** El enlace ya validado, o `null` si no se puede usar. No habla con Supabase. */
export function leerEnlaceCorreo(crudo: {
  type: unknown;
  tokenHash: unknown;
  next: unknown;
}): EnlaceCorreo | null {
  const { type, tokenHash } = crudo;
  if (typeof type !== "string" || !Object.hasOwn(DESTINO_POR_TIPO, type)) return null;
  if (typeof tokenHash !== "string" || !tokenHash.trim()) return null;
  const tipo = type as TipoEnlace;
  return {
    type: tipo,
    tokenHash: tokenHash.trim(),
    next: safeInternalPath(destinoPedido(crudo.next), DESTINO_POR_TIPO[tipo]),
  };
}
