import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Esperas entre intentos. Crecen para darle aire a un servicio saturado, y suman 1,4 s porque detrás
 * hay una página cargando: con una sola de 200 ms, un corte de 300 ms ya mandaba a la entrada.
 */
const ESPERAS_MS: readonly number[] = [200, 400, 800];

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
 * tiene. Acá se reintenta hasta tres veces, y solo ante esas fallas: una sesión ausente, vencida o
 * revocada se respeta apenas Auth lo dice. Si ningún intento contesta, devuelve null (falla cerrada).
 *
 * El registro lleva solo tipo, estado y código del error: nunca el correo, el id ni el token.
 */
export async function leerUsuario(
  auth: Auth,
  esperasMs: readonly number[] = ESPERAS_MS,
): Promise<User | null> {
  let falla: ErrorDeAuth | null = null;

  for (let intento = 0; ; intento++) {
    const { data, error } = await auth.getUser();
    if (data.user) {
      if (falla) registrar(`recuperada al reintento ${intento}`, falla);
      return data.user;
    }

    const actual = error as ErrorDeAuth | null | undefined;
    if (!actual || !esErrorPasajero(actual)) {
      if (actual && actual.name !== "AuthSessionMissingError") {
        registrar("sesión rechazada", actual);
      }
      return null;
    }

    falla = actual;
    const espera = esperasMs[intento];
    if (espera === undefined) {
      registrar("sin respuesta tras reintentar", falla);
      return null;
    }
    await new Promise((listo) => setTimeout(listo, espera));
  }
}

function registrar(que: string, error: ErrorDeAuth): void {
  console.warn(
    `[sesion] ${que}: ${error.name ?? "error"} ${error.status ?? "-"} ${error.code ?? "-"}`,
  );
}
