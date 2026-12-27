/**
 * La hora de un precio de mercado, para decirla cuando el precio no es reciente. Puro.
 *
 * Con un precio reciente no se dice nada: cripto, hasta 90 minutos; acción o ETF, si es de la
 * última sesión que cerró (`vigencia.ts`), que es su precio aunque hayan pasado días.
 */
import { formatDayMonth, formateadorFecha } from "@/lib/format";
import { esDeLaUltimaSesion, type TipoMercado } from "@/lib/market-data/vigencia";
import { todayISOInTz } from "@/lib/time/user-time-core";

/** El colector corre cada hora: pasado esto, el precio no se actualizó cuando tocaba. */
const CRIPTO_RECIENTE_MS = 90 * 60 * 1000;

export function precioReciente(tipo: TipoMercado, fetchedAt: string, ahora: number): boolean {
  const t = Date.parse(fetchedAt);
  return tipo === "crypto" ? ahora - t <= CRIPTO_RECIENTE_MS : esDeLaUltimaSesion(t, ahora);
}

/** «Precio del 26 dic, 14:05», en la zona `tz`. La fecha y la hora no se parten entre renglones. */
export function precioConHora(fetchedAt: string, tz: string): string {
  const momento = new Date(fetchedAt);
  const hora = formateadorFecha({
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(momento);
  const cuando = `${formatDayMonth(todayISOInTz(tz, momento))}, ${hora}`;
  return `Precio del ${cuando.replaceAll(" ", "\u00a0")}`;
}
