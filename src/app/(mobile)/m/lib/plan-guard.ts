/**
 * El muro de plan del MÓVIL.
 *
 * Corre en el MIDDLEWARE (`lib/supabase/middleware.ts`), en cada pedido a una pantalla de `/m`:
 * cargas completas y también navegaciones suaves, que piden la página por RSC y pasan por el
 * middleware igual. Antes vivía solo en el layout de `(app)`, y eso dejaba dos huecos: un layout
 * no se vuelve a renderizar al navegar entre páginas que lo comparten (de `/m/sin-plan` a `/m`
 * con un enlace o con Atrás se veía la app entera), y las pantallas de `/m` que no cuelgan de
 * `(app)` —`/m/asistente`, `/m/perfil-financiero`— no tenían muro. El layout lo sigue llamando
 * como segunda defensa. La decisión se aísla acá para poder probarla sin montar Next.
 *
 * Y NO es el mismo muro: la web manda a `/empezar` (checkout de Stripe), y la app
 * nativa no puede dirigir a comprar fuera de la tienda (Apple 3.1.1, Google Payments).
 * La compra dentro de la app es el paywall nativo de `/m/sin-plan` (`components/v2/elegir-plan-v2.tsx`),
 * que solo se renderiza dentro de Capacitor. En un navegador, y solo ahí, esa pantalla ofrece
 * «Ver planes» hacia `/suscripcion` (`components/ver-planes-navegador.tsx`).
 */

/**
 * Lo único que alcanza una cuenta sin plan activo en el móvil.
 *
 * `/m/perfil` está adentro por la misma razón que `/configuracion` en la web: ahí viven
 * exportar los datos y borrar la cuenta. Encerrar a alguien sin dejarlo llevarse su
 * información sería usar sus propios datos como rehén.
 */
export const RUTAS_MOVIL_SIN_PLAN = ["/m/perfil", "/m/sin-plan"];

/**
 * ¿Hay que mandar a `/m/sin-plan`?
 *
 * Falla ABIERTO a propósito en los dos casos dudosos: sin perfil todavía (registro a
 * medias) y sin pathname conocido. Lo segundo no es teórico — si el header no llegara,
 * `/m/sin-plan` tampoco podría reconocerse a sí misma y la redirección se volvería un
 * bucle infinito. Ante la duda, dejar pasar: un muro que falla encierra, y encerrar a
 * alguien en su propia app es peor que mostrarle de más por un rato.
 */
export function debeRedirigirSinPlan(
  plan: string | null | undefined,
  pathname: string | null | undefined,
): boolean {
  if (plan !== "ninguno") return false;
  if (!pathname) return false;
  return !RUTAS_MOVIL_SIN_PLAN.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/** Pantallas sin sesión: con sesión no se muestran, así que el muro de plan no las mira. */
const PANTALLAS_SIN_SESION = ["/m/login", "/m/signup", "/m/reset-password"];

/**
 * ¿Es una pantalla de la app móvil, de las que mira el muro de plan? Todo `/m` y `/m/*`, menos
 * las pantallas de entrada. `/m2` o `/mi-perfil` no: se comparan segmentos enteros.
 */
export function esPantallaAppMovil(pathname: string): boolean {
  if (pathname !== "/m" && !pathname.startsWith("/m/")) return false;
  return !PANTALLAS_SIN_SESION.some((r) => pathname === r || pathname.startsWith(r + "/"));
}
