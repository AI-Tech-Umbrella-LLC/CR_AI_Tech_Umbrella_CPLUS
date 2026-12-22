/**
 * Páginas de la web que con la web v2 encendida se sirven desde otra carpeta, SIN cambiar la
 * dirección. Las consume `next.config.ts` (`beforeFiles`), así que se deciden al compilar.
 *
 * Hoy es una: `/suscripcion`. No puede vivir bajo `/m` como las demás (su camino termina en Stripe
 * y la app nativa es un WebView de `/m`: Apple 3.1.1), y tampoco puede elegir su armazón con un
 * `if`: el AppShell lo pone el layout de `(dashboard)`, y Next carga el CSS que un archivo importa
 * aunque no se use. Con la bandera apagada no hay reescritura y se sirve la página de siempre.
 */
export const RUTA_SUSCRIPCION_V2 = "/suscripcion-v2";

export function reescriturasWebV2(encendida: boolean): { source: string; destination: string }[] {
  return encendida ? [{ source: "/suscripcion", destination: RUTA_SUSCRIPCION_V2 }] : [];
}
