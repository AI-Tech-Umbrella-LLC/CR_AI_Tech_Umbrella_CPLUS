/**
 * Banderas de interfaz que el build de PRODUCCIÓN enciende por su cuenta.
 *
 * La app de iOS y de Android es un WebView de `/m` de producción (ver
 * `mobile-shell/capacitor.config.ts`), así que lo que ve quien la descarga lo decide el build de
 * Vercel, no el binario de la tienda. La interfaz nueva de `/m` (shell móvil v2) estuvo apagada
 * en producción mientras Apple revisaba la 1.0; Apple la aprobó el 14-dic-2026 y Memo decidió el
 * 15-dic encenderla desde el código, para que no dependa de una variable que hay que acordarse de
 * poner a mano en la cuenta de Vercel.
 *
 * Tres límites, a propósito:
 *
 * - **Solo en el build de producción de Vercel** (`VERCEL_ENV=production`). CI, local y las
 *   vistas previas siguen como estaban: cada job de CI decide sus banderas, y un E2E que mide la
 *   interfaz anterior no se entera de este cambio.
 * - **Solo si nadie fijó la variable.** Si `NEXT_PUBLIC_M_SHELL_V2` está puesta en Vercel con
 *   cualquier valor (por ejemplo `0`), manda ese valor: es el interruptor para apagarla sin tocar
 *   código. Vacía cuenta como no puesta, igual que en `src/lib/qa/banderas.ts`.
 * - **Solo la bandera del teléfono.** La web de escritorio (`NEXT_PUBLIC_WEB_V2`) es otra
 *   decisión y no se toca aquí.
 *
 * La dirección C de Experience 2.0 (`NEXT_PUBLIC_DIRECCION_C`, decisión de Memo del 26-dic) va
 * al revés: **se enciende sola en las vistas previas de Vercel y queda apagada en producción**.
 * En producción no cambia nada hasta que se porte cada pantalla (M5 no migra pantallas); en una
 * vista previa se ve la capa C sobre las pantallas de hoy. Un valor puesto en Vercel manda.
 *
 * Devuelve lo que hay que encender (vacío si nada); quien llama lo aplica al entorno del build.
 */
export function banderasDeProduccion(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const puesta = (nombre: string) => env[nombre] !== undefined && env[nombre] !== "";
  if (env.VERCEL_ENV === "preview") {
    return puesta("NEXT_PUBLIC_DIRECCION_C") ? {} : { NEXT_PUBLIC_DIRECCION_C: "1" };
  }
  if (env.VERCEL_ENV !== "production") return {};
  if (puesta("NEXT_PUBLIC_M_SHELL_V2")) return {};
  return { NEXT_PUBLIC_M_SHELL_V2: "1" };
}
