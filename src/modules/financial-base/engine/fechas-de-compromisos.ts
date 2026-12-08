/**
 * ¿Qué día del mes se paga cada compromiso? Puro: recibe los compromisos del mes (los de «libre
 * para gastar»), los días que la app SÍ tiene guardados y los pagos de los meses anteriores, y
 * devuelve un día por compromiso —o nada, si no hay de dónde sacarlo.
 *
 * Dos fuentes, en este orden:
 *
 *  1. **Fijado.** El día que la persona le puso a la deuda (`pay_day`, o el día en que empezó).
 *     Es un dato, y manda.
 *  2. **Costumbre.** Para lo demás —aportes a metas, pólizas, sobres recurrentes— la app no
 *     guarda un día de pago, pero sí cuándo se pagó cada mes. Si se pagó al menos dos meses, el
 *     día habitual es la mediana (un pago corrido por un feriado no lo mueve). Con un solo mes no
 *     hay costumbre: no se afirma una fecha.
 *
 * Un compromiso sin día no lleva fecha en la pantalla. Nunca se inventa una.
 */

/** Un pago ya hecho, de un mes anterior. */
export type PagoPasado = {
  /** `YYYY-MM-DD`. */
  fecha: string;
  categoriaId: string | null;
  /** A qué está vinculado: `debt`, `goal`, `policy`, `holding`… y el id de esa entidad. */
  vinculo: string | null;
  vinculoId: string | null;
};

export type FechaDeCompromiso = {
  /** Día del mes en curso, ya recortado al largo del mes (un «31» en febrero es el 28). */
  dia: number;
  /** `YYYY-MM-DD` en el mes en curso. */
  fecha: string;
  fuente: "fijado" | "costumbre";
};

export const FECHA_DE_COMPROMISO = {
  /** Meses distintos con pago para hablar de costumbre. */
  mesesMinimos: 2,
} as const;

function mediana(valores: number[]): number {
  const o = [...valores].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 === 1 ? o[m]! : Math.round((o[m - 1]! + o[m]!) / 2);
}

/**
 * El día del mes en que algo suele ocurrir, a partir de las fechas en que ocurrió: el primer
 * movimiento de cada mes, y la mediana entre meses. `null` si no se repitió en al menos dos meses
 * distintos. Sirve igual para un pago que para un cobro (el día en que suele entrar un ingreso).
 */
export function diaHabitual(fechas: string[]): number | null {
  const primeroPorMes = new Map<string, number>();
  for (const f of fechas) {
    const mes = f.slice(0, 7);
    const dia = Number(f.slice(8, 10)) || 1;
    const previo = primeroPorMes.get(mes);
    if (previo === undefined || dia < previo) primeroPorMes.set(mes, dia);
  }
  return primeroPorMes.size >= FECHA_DE_COMPROMISO.mesesMinimos
    ? mediana([...primeroPorMes.values()])
    : null;
}

/** ¿Este pago es de este compromiso? El id lo arma `imputarCompromisos`: `<origen>:<id>`. */
function esDelCompromiso(id: string, p: PagoPasado): boolean {
  const corte = id.indexOf(":");
  if (corte < 1) return false;
  const origen = id.slice(0, corte);
  const resto = id.slice(corte + 1);
  // Un sobre recurrente se reconoce por su categoría; una entidad, por su vínculo.
  if (origen === "sobre") return p.categoriaId === resto;
  // Lo demás es una entidad (`debt`, `goal`, `policy`). Una línea suelta (`linea:<id>`) cambia de
  // id cada mes y ningún pago se vincula a ella: no hay cómo seguirle el rastro, y no coincide.
  return p.vinculo === origen && p.vinculoId === resto;
}

export function fechasDeCompromisos(entrada: {
  /** El mes en curso, `YYYY-MM`. */
  mes: string;
  diasDelMes: number;
  compromisos: { id: string }[];
  /** Los días que la app tiene guardados, por id de compromiso (`debt:<id>` → 22). */
  diasFijados?: ReadonlyMap<string, number>;
  /** Pagos de meses ANTERIORES; los del mes en curso o posteriores se ignoran. */
  pagos: PagoPasado[];
}): Map<string, FechaDeCompromiso> {
  const { mes, diasDelMes } = entrada;
  const enElMes = (dia: number, fuente: FechaDeCompromiso["fuente"]): FechaDeCompromiso => {
    const d = Math.min(Math.max(1, Math.round(dia)), diasDelMes);
    return { dia: d, fecha: `${mes}-${String(d).padStart(2, "0")}`, fuente };
  };
  const previos = entrada.pagos.filter((p) => p.fecha.slice(0, 7) < mes);

  const fechas = new Map<string, FechaDeCompromiso>();
  for (const { id } of entrada.compromisos) {
    const fijado = entrada.diasFijados?.get(id);
    if (fijado !== undefined && fijado >= 1 && fijado <= 31) {
      fechas.set(id, enElMes(fijado, "fijado"));
      continue;
    }
    // El primer pago de cada mes: si un mes se pagó en dos partes, la fecha es la de la primera.
    const habitual = diaHabitual(previos.filter((p) => esDelCompromiso(id, p)).map((p) => p.fecha));
    if (habitual !== null) fechas.set(id, enElMes(habitual, "costumbre"));
  }
  return fechas;
}
