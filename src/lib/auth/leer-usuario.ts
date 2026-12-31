import type { SupabaseClient, User } from "@supabase/supabase-js";

/** Espera antes del segundo intento: corta, porque detrás hay una página cargando. */
const ESPERA_MS = 200;

type Auth = Pick<SupabaseClient["auth"], "getUser">;
type ErrorDeAuth = { name?: string; status?: number; code?: string };

/**
 * ¿El servicio de sesiones no pudo contestar? Es distinto de «no hay sesión»: la red se cortó, el
 * servidor dio 5xx o pidió esperar (429). La librería marca como reintentables la red y los 502 a 504;
 * un 500 (Auth no pudo leer su base) o una respuesta ilegible llegan con otro nombre.
 */
function esErrorPasajero(error: ErrorDeAuth): boolean {
  return (
    error.name === "AuthRetryableFetchError" ||
    error.name === "AuthUnknownError" ||
    error.status === 429 ||
    (error.status ?? 0) >= 500
  );
}

/**
 * El usuario de la sesión, revalidado con Auth, o null.
 *
 * `getUser()` de Supabase no lanza: ante una falla pasajera devuelve `user: null` más un `error`.
 * Quien solo mira `user` la confunde con «sin sesión» y manda a la entrada a alguien que sí la
 * tiene. Acá se reintenta UNA vez, y solo ante esas fallas: una sesión ausente, vencida o revocada
 * se respeta a la primera. Si el segundo intento también falla, devuelve null (falla cerrada).
 *
 * El registro lleva solo tipo, estado y código del error: nunca el correo, el id ni el token.
 */
export async function leerUsuario(auth: Auth, esperaMs = ESPERA_MS): Promise<User | null> {
  const primero = await auth.getUser();
  if (primero.data.user) return primero.data.user;

  const error = primero.error as ErrorDeAuth | null | undefined;
  if (!error || !esErrorPasajero(error)) {
    if (error && error.name !== "AuthSessionMissingError") registrar("sesión rechazada", error);
    return null;
  }

  await new Promise((listo) => setTimeout(listo, esperaMs));
  const segundo = await auth.getUser();
  registrar(
    segundo.data.user ? "recuperada al reintentar" : "sin respuesta tras reintentar",
    error,
  );
  return segundo.data.user;
}

function registrar(que: string, error: ErrorDeAuth): void {
  console.warn(
    `[sesion] ${que}: ${error.name ?? "error"} ${error.status ?? "-"} ${error.code ?? "-"}`,
  );
}
