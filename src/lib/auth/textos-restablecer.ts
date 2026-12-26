/**
 * Textos de restablecer la contraseña para quien entra con Google o Apple.
 *
 * Los dos primeros son de pantallas PÚBLICAS: son fijos, iguales para cualquier correo. Nunca
 * deben depender de si la cuenta existe ni de con qué entra. Con qué entra solo se dice en
 * `/reset-password/nueva`, donde el enlace del correo ya demostró de quién es la cuenta.
 */
export const AYUDA_CON_GOOGLE =
  "¿Entrás con Google? No necesitás contraseña: volvé y tocá «Continuar con Google».";

/**
 * Sin el dominio de la dirección a propósito: Apple usa @privaterelay.appleid.com y también
 * @private.icloud.com. La ruta en el iPhone es la de support.apple.com/es-lamr/105078.
 */
export const AYUDA_NO_LLEGO =
  "¿No te llegó? Revisá el correo no deseado. Si creaste tu cuenta con Apple y ocultaste tu correo, usá la dirección que te dio Apple para CARTERA+. Está en la Configuración de tu iPhone: tocá tu nombre y después «Iniciar sesión con Apple».";

/**
 * El subtítulo de «Creá una contraseña» para una cuenta que entra solo con Google o Apple, o
 * `null` si va el texto de siempre (tiene identidad de correo, o no se sabe con qué entra).
 *
 * Supabase no agrega la identidad `email` al poner una contraseña por este camino: quien ya la
 * tiene puede seguir figurando solo con Google. Por eso ningún texto dice que no tiene.
 * Con Google y Apple a la vez gana Google, que sirve en la web y en la app.
 */
export function subtituloSinCorreo(
  identidades: ReadonlyArray<{ provider?: string }> | null | undefined,
): string | null {
  const entraCon = (proveedor: string) =>
    identidades?.some((i) => i.provider === proveedor) ?? false;
  if (entraCon("email")) return null;
  if (entraCon("google")) {
    return "Tu cuenta entra con Google. Si creás una contraseña, vas a poder entrar de las dos formas.";
  }
  if (entraCon("apple")) {
    return "Tu cuenta entra con Apple en el iPhone. Con una contraseña vas a poder entrar también desde la web.";
  }
  return null;
}
