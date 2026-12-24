/**
 * REANUDAR: cuándo se vuelve a preguntar por el aviso del ritmo y cuándo se puede pintar lo que
 * llegó. Puro y sin `server-only` (como engine.ts y nudge-copy.ts): lo usa el hook de cliente
 * `useAvisoRitmo`. Nunca se importa del barrel `@/lib/rhythm`.
 *
 * El aviso se consulta al montar. Sin esto, quien deja la app abierta en el fondo y vuelve horas
 * después ve el aviso de cuando la abrió, o ninguno aunque ya le toque el del registro diario.
 */

/** Tiempo mínimo fuera de la app para que el regreso vuelva a consultar. */
export const AUSENCIA_MINIMA_MS = 60_000;

/**
 * ¿El regreso amerita una consulta nueva? Solo si hubo una salida registrada y duró al menos
 * `AUSENCIA_MINIMA_MS`. Un regreso sin salida previa (la segunda señal del mismo regreso, o un
 * `visible` sin `hidden` antes) no consulta.
 */
export function debeReevaluar(ocultoDesde: number | null, ahora: number): boolean {
  return ocultoDesde !== null && ahora - ocultoDesde >= AUSENCIA_MINIMA_MS;
}

/**
 * ¿Se puede pintar el resultado de una consulta? Las marcas son de un reloj lógico del cliente
 * que sube con cada consulta y cada respuesta, así que el orden es exacto aunque dos cosas pasen
 * en el mismo milisegundo.
 *
 * Un resultado SIN aviso siempre se puede aplicar: quitar un aviso nunca revive nada. Uno CON
 * aviso se descarta si la persona respondió a un aviso después de que la consulta salió, o si
 * cuando salió había un silenciado todavía en vuelo: en los dos casos el servidor pudo contestar
 * sin saber de esa respuesta, y pintarlo haría reaparecer lo que la persona acaba de cerrar.
 */
export function sePuedePintar(c: {
  hayAviso: boolean;
  /** Marca del reloj cuando salió la consulta. */
  consultaIniciada: number;
  /** Silenciados sin terminar cuando salió la consulta. */
  silenciosEnVueloAlIniciar: number;
  /** Marca de la última respuesta de la persona; `null` si no respondió en esta sesión. */
  ultimaRespuesta: number | null;
}): boolean {
  if (!c.hayAviso) return true;
  if (c.silenciosEnVueloAlIniciar > 0) return false;
  return c.ultimaRespuesta === null || c.consultaIniciada > c.ultimaRespuesta;
}
