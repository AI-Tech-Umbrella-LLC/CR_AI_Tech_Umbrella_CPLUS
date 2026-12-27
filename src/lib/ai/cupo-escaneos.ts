/**
 * El tope de escaneos del mes: qué planes lo tienen, cuándo se renueva y qué se le dice a la
 * persona. Puro. Los textos salen también en la app: informan y dan salida, no invitan a pagar
 * (Apple 3.1.1).
 */
import { scanLimit } from "@/lib/ai/limits";

/** Desde cuántos se avisa. */
export const AVISO_QUEDAN = 10;

const CON_TOPE = ["ess", "essplus", "progrupo", "wealth"];

/** El tope del plan, o null si ese plan no lo tiene (los anteriores y las cuentas sin plan). */
export function topeDeEscaneos(plan: string | null): number | null {
  return plan && CON_TOPE.includes(plan) ? scanLimit(plan) : null;
}

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/**
 * El mes en curso y cuándo se renueva. En hora de Costa Rica y no en la de cada persona: el cupo es
 * del hogar, y dos zonas distintas no pueden estar en meses distintos.
 */
export function mesDeEscaneos(ahora: Date): { periodo: string; renueva: string } {
  const [anio, mes] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
  })
    .format(ahora)
    .split("-");
  return { periodo: `${anio}-${mes}-01`, renueva: `1.º de ${MESES[Number(mes) % 12]}` };
}

export function avisoDeEscaneos(usados: number, tope: number, renueva: string): string | null {
  const quedan = tope - usados;
  if (quedan > AVISO_QUEDAN) return null;
  if (quedan <= 0)
    return `Ese fue el último escaneo del mes de tu hogar. Se renuevan el ${renueva}.`;
  return quedan === 1
    ? "A tu hogar le queda 1 escaneo este mes."
    : `A tu hogar le quedan ${quedan} escaneos este mes.`;
}

export function mensajeDeTope(tope: number, renueva: string): string {
  return `Tu hogar ya usó los ${tope} escaneos de este mes. Se renuevan el ${renueva}. Podés registrar el gasto a mano.`;
}

export function mensajeDeIlegibles(renueva: string): string {
  return `Este mes hubo demasiadas fotos que no se pudieron leer, así que el escaneo queda en pausa hasta el ${renueva}. Podés registrar el gasto a mano.`;
}
