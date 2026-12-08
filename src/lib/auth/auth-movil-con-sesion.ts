import { safeInternalPath } from "@/lib/security/safe-redirect";

/**
 * Pantallas de entrada del móvil. Con sesión abierta no tienen nada que mostrar: quien llega a
 * una —por un historial viejo, un enlace guardado o Atrás— va a la app.
 *
 * Coincidencia EXACTA, como `AUTH_PAGES` de la web, y por la misma razón: el enlace de
 * recuperación del correo abre `/reset-password/nueva` con una sesión de recuperación, y esa
 * pantalla tiene que mostrarse para poner la contraseña nueva. `/m/reset-password` es solo el
 * pedido del enlace (el correo nunca vuelve ahí), así que redirigirla no toca ese camino.
 */
export const PANTALLAS_AUTH_MOVIL = ["/m/login", "/m/signup", "/m/reset-password"] as const;

/** Las de la web, para no mandar a nadie de una pantalla de entrada a otra. */
const PANTALLAS_AUTH = [...PANTALLAS_AUTH_MOVIL, "/login", "/signup", "/reset-password"];

/**
 * A dónde mandar a quien abre una pantalla de entrada del móvil con sesión, o `null` si la ruta
 * no es una de ellas. El destino es `next` si es una ruta interna válida (`safeInternalPath`)
 * que no sea otra pantalla de entrada —eso sería un bucle—, y si no, `/m`.
 */
export function destinoAuthMovilConSesion(pathname: string, next: string | null): string | null {
  if (!(PANTALLAS_AUTH_MOVIL as readonly string[]).includes(pathname)) return null;
  const destino = safeInternalPath(next, "/m");
  const ruta = destino.split(/[?#]/, 1)[0]!;
  return PANTALLAS_AUTH.includes(ruta) ? "/m" : destino;
}
