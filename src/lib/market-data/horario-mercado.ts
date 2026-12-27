/**
 * ¿Está abierto el mercado de Nueva York? Lunes a viernes, de 9:30 a 16:00 hora de Nueva York.
 *
 * La hora sale de `Intl` con la zona `America/New_York`, así que el cambio de hora lo resuelve la
 * base de zonas y no una resta fija de UTC (la apertura es 14:30 UTC en invierno y 13:30 en verano).
 *
 * Los feriados de la bolsa NO están: ese día se consulta igual y el proveedor devuelve el último
 * cierre. Cuesta unas llamadas de más y no cambia ningún precio.
 */
const RELOJ_NY = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const APERTURA_MIN = 9 * 60 + 30;
const CIERRE_MIN = 16 * 60;

export function mercadoAbierto(ms: number): boolean {
  const partes = RELOJ_NY.formatToParts(new Date(ms));
  const de = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === tipo)?.value ?? "";
  const dia = de("weekday");
  if (dia === "Sat" || dia === "Sun") return false;
  const minuto = Number(de("hour")) * 60 + Number(de("minute"));
  return minuto >= APERTURA_MIN && minuto < CIERRE_MIN;
}

/** Minutos de mercado en un día hábil. */
export const MINUTOS_DE_MERCADO = CIERRE_MIN - APERTURA_MIN;

/** Cuánto sigue el refresco de acciones después del cierre, para que quede guardado ese precio. */
export const MINUTOS_VENTANA_CIERRE = 20;

/**
 * ¿El mercado cerró hace menos de `MINUTOS_VENTANA_CIERRE`? Lunes a viernes, de 16:00 a 16:19 de
 * Nueva York: está cerrado y esos minutos antes estaba abierto.
 */
export function enVentanaDeCierre(ms: number): boolean {
  return !mercadoAbierto(ms) && mercadoAbierto(ms - MINUTOS_VENTANA_CIERRE * 60_000);
}
