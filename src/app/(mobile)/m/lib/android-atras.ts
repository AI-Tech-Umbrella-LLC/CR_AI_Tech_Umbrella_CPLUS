/**
 * La regla del botón Atrás de Android, sin React ni Capacitor, para poder probarla.
 * `AndroidBackHandler` la consulta en cada toque y ejecuta lo que devuelve.
 *
 * Hay dos "inicios": `/m` con sesión y `/m/login` sin ella. Las pantallas sin sesión
 * (`/m/signup`, `/m/reset-password`) vuelven al login, no a `/m`: `/m` sin sesión
 * redirige al login, así que desde ahí Atrás nunca llegaba a salir (A-21).
 *
 * `/m/sin-plan` es el tercero: es adonde el muro de plan manda a una cuenta sin suscripción,
 * así que para esa persona ES el inicio. Si Atrás la mandara a `/m`, la navegación suave no
 * vuelve a pasar por el muro (vive en el layout, que no se re-renderiza) y le mostraría el
 * inicio completo. Desde ahí Atrás avisa y sale, como en `/m`.
 */

/** Pantallas sin sesión. Su inicio es el login. */
export const RUTAS_SIN_SESION = ["/m/login", "/m/signup", "/m/reset-password"];

/** La pantalla de quien no tiene plan. Es su propio inicio. */
export const RUTA_SIN_PLAN = "/m/sin-plan";

/** Ventana para el segundo toque. Dos segundos es lo que usa Android de fábrica. */
export const MARGEN_SALIDA_MS = 2000;

/** El inicio de la pantalla: a dónde vuelve Atrás sin historial, y desde dónde sale. */
export function inicioDe(pathname: string): "/m" | "/m/login" | "/m/sin-plan" {
  if (pathname === RUTA_SIN_PLAN) return RUTA_SIN_PLAN;
  return RUTAS_SIN_SESION.some((r) => pathname === r || pathname.startsWith(r + "/"))
    ? "/m/login"
    : "/m";
}

export type AccionAtras =
  | { tipo: "atras" }
  | { tipo: "ir"; destino: string }
  | { tipo: "salir" }
  | { tipo: "avisar-salida" };

/**
 * Qué hace Atrás cuando no hay nada encima (las hojas y menús los cierra antes
 * `closeTopOverlay`):
 *  1. Fuera del inicio, vuelve en el historial, o al inicio si no hay a dónde.
 *  2. Ya en el inicio, salir exige dos toques en menos de `MARGEN_SALIDA_MS`.
 */
export function decidirAtras(e: {
  pathname: string;
  canGoBack: boolean;
  msDesdeUltimoToque: number;
}): AccionAtras {
  const inicio = inicioDe(e.pathname);
  if (e.pathname !== inicio) {
    // `canGoBack` lo dice la WebView. Si no hay historial —entrada por deep link,
    // por ejemplo— volver al inicio es mejor que cerrar la app.
    return e.canGoBack ? { tipo: "atras" } : { tipo: "ir", destino: inicio };
  }

  return e.msDesdeUltimoToque < MARGEN_SALIDA_MS ? { tipo: "salir" } : { tipo: "avisar-salida" };
}
