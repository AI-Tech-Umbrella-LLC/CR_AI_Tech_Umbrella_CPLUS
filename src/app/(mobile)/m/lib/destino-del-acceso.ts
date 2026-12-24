import { safeInternalPath } from "@/lib/security/safe-redirect";

/** Las pantallas de entrada: volver a una de ellas después de entrar sería un bucle. */
const ENTRADAS = [
  "/login",
  "/signup",
  "/reset-password",
  "/m/login",
  "/m/signup",
  "/m/reset-password",
];

/**
 * A dónde va quien entra por el Acceso de `/m`: el `next` que trae la URL si es una ruta interna
 * válida (`safeInternalPath`) y no otra pantalla de entrada; si no, `/m`. Las acciones de entrada
 * lo vuelven a validar: esto decide qué se escribe en el formulario, no qué se obedece.
 */
export function destinoDelAcceso(next: string | undefined | null): string {
  const destino = safeInternalPath(next ?? null, "/m");
  const ruta = destino.split(/[?#]/, 1)[0]!;
  return ENTRADAS.includes(ruta) ? "/m" : destino;
}
