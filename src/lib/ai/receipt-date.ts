/**
 * La fecha IMPRESA en un recibo → YYYY-MM-DD.
 *
 * En Costa Rica (y en toda Latinoamérica) un recibo dice día/mes/año. Si se le pide al modelo la
 * fecha ya convertida, «05/12/2026» puede volver como 12 de mayo: lee el orden de Estados Unidos y
 * nadie se entera, porque las dos son fechas válidas. Por eso el modelo devuelve ADEMÁS el texto
 * tal como está impreso, y el orden lo decide esta función, no él.
 *
 * Pura: el día de hoy entra por parámetro.
 */
import { fechaValida } from "@/lib/ai/batch-rows";

/** Lo que se le explica al modelo; lo comparten los dos lectores de recibos. */
export const INSTRUCCION_FECHA_RECIBO =
  "La fecha del recibo está escrita en el orden de Costa Rica: día/mes/año, nunca mes/día/año " +
  "(05/12/2026 es el 5 de diciembre de 2026). En dateText copiá la fecha EXACTAMENTE como está " +
  "impresa, sin convertirla ni reordenarla; en date, esa misma fecha como YYYY-MM-DD.";

const DOS = (n: number) => String(n).padStart(2, "0");

function armar(y: number, m: number, d: number): string | null {
  const iso = `${y < 100 ? 2000 + y : y}-${DOS(m)}-${DOS(d)}`;
  return fechaValida(iso) ? iso : null;
}

/**
 * Del texto impreso, si son números: primero día/mes/año. Mes/día/año solo cuando el otro orden es
 * imposible (12/21/2026) o da un día que todavía no llegó: un recibo no puede ser del futuro.
 * `null` si el texto no trae una fecha en números (con el mes en letras no hay nada que confundir).
 */
export function fechaImpresa(texto: string | null | undefined, hoy: string): string | null {
  const t = (texto ?? "").trim();
  const iso = t.match(/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/);
  if (iso) return armar(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const m = t.match(/(?<!\d)(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?!\d)/);
  if (!m) return null;
  const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const diaMes = armar(y, b, a);
  const mesDia = armar(y, a, b);
  if (diaMes && (diaMes <= hoy || !mesDia || mesDia > hoy)) return diaMes;
  return mesDia;
}

/** La fecha del recibo: la impresa manda; si no se pudo leer en números, la que convirtió el modelo. */
export function fechaDeRecibo(
  leido: { date?: unknown; dateText?: unknown },
  hoy: string,
): string | null {
  const impresa = typeof leido.dateText === "string" ? fechaImpresa(leido.dateText, hoy) : null;
  return impresa ?? (typeof leido.date === "string" ? leido.date : null);
}

/**
 * Hoy en Costa Rica, para decidir si una fecha es futura. No es la fecha del movimiento (esa la
 * valida la tarjeta contra la zona del perfil): solo desempata el orden.
 */
export function hoyParaRecibo(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(ahora);
}
