/**
 * Flujo · Recurrentes — «un cargo que se repite»: lo que se cobra solo todos los meses y todavía
 * nadie anotó como recurrente. Puro: recibe movimientos de gasto y devuelve candidatos a sumar.
 *
 * Qué cuenta como un cargo que se repite (las tres condiciones, cada mes de la racha):
 *
 *  1. **Mismo comercio** — la misma clave de `claveDeComercio` (sin tildes, mayúsculas ni razón
 *     social; la cadena absorbe a sus sucursales al agregarse, acá no hace falta).
 *  2. **Un solo cobro en el mes.** El supermercado aparece todos los meses, pero cinco veces: eso
 *     es un hábito, no una suscripción. Un cargo que se repite llega una vez.
 *  3. **Casi el mismo monto que el mes anterior** (±10 %). Deja pasar el ajuste de precio de una
 *     suscripción o el vaivén del tipo de cambio en una cuota en dólares; no deja pasar la
 *     gasolina de un mes en que se llenó el tanque una sola vez.
 *
 * La racha tiene que llegar hasta HOY: termina en el mes en curso o, si este mes todavía no cobró,
 * en el anterior. Un cargo que dejó de llegar hace dos meses ya no «se repite».
 *
 * No propone lo que ya está anotado: quien llama pasa las categorías que ya tienen una línea
 * recurrente (`categoriasYaRecurrentes`) y deja afuera los movimientos vinculados a una deuda, una
 * meta o una póliza —esos ya son compromisos por su entidad.
 */
import { mesAnterior, type MovimientoDeGasto } from "./anomalias-gasto";
import { claveDeComercio } from "./comercios";

export type CargoRepetido = {
  /** La clave del comercio. */
  clave: string;
  /** El nombre tal como vino en el cobro más reciente. */
  nombre: string;
  /** Lo que cobró la última vez: es lo que va a cobrar la próxima. */
  monto: number;
  /** Meses seguidos con un cobro, contando el más reciente. */
  mesesSeguidos: number;
  /** El día del mes en que suele llegar (la mediana de la racha). */
  diaHabitual: number;
  /** El último mes en que cobró, `YYYY-MM`: el mes en curso o el anterior. */
  ultimoMes: string;
  /** El sobre del cobro más reciente, para proponer la línea en el mismo sobre. */
  categoriaId: string | null;
};

export const CARGO_REPETIDO = {
  /** «Tercer mes seguido»: con dos puede ser casualidad. */
  mesesMinimos: 3,
  /** Variación máxima contra el mes anterior. */
  tolerancia: 0.1,
  /** Cuántos se proponen a la vez: más que esto es una lista de tareas, no una sugerencia. */
  maximo: 3,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

function mediana(valores: number[]): number {
  const o = [...valores].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 === 1 ? o[m]! : Math.round((o[m - 1]! + o[m]!) / 2);
}

export function detectarCargosRepetidos(entrada: {
  /** El mes en curso, `YYYY-MM`. */
  mes: string;
  movimientos: MovimientoDeGasto[];
  /** Sobres que ya tienen una línea recurrente: lo que cae ahí ya está anotado. */
  categoriasYaRecurrentes?: Iterable<string>;
  /** Monto mínimo para proponer (depende de la moneda; lo pone quien llama). */
  pisoRelevante?: number;
}): CargoRepetido[] {
  const anotadas = new Set(entrada.categoriasYaRecurrentes ?? []);
  const piso = entrada.pisoRelevante ?? 0;

  // comercio → mes → sus cobros de ese mes.
  const porComercio = new Map<string, Map<string, MovimientoDeGasto[]>>();
  for (const m of entrada.movimientos) {
    if (!(m.valor > 0)) continue;
    const mes = m.fecha.slice(0, 7);
    const clave = claveDeComercio(m.comercio);
    if (!clave) continue;
    let meses = porComercio.get(clave);
    if (!meses) porComercio.set(clave, (meses = new Map()));
    const delMes = meses.get(mes);
    if (delMes) delMes.push(m);
    else meses.set(mes, [m]);
  }

  const candidatos: CargoRepetido[] = [];
  for (const [clave, meses] of porComercio) {
    // La racha arranca en el mes en curso; si este mes todavía no cobró, en el anterior. Y se
    // camina hacia atrás: un movimiento fechado a futuro nunca entra.
    const arranque = meses.has(entrada.mes) ? entrada.mes : mesAnterior(entrada.mes);
    const racha: MovimientoDeGasto[] = [];
    for (let mes = arranque; ; mes = mesAnterior(mes)) {
      const delMes = meses.get(mes);
      if (!delMes || delMes.length !== 1) break;
      const cobro = delMes[0]!;
      const siguiente = racha[racha.length - 1]; // el mes que viene DESPUÉS de este
      if (
        siguiente &&
        Math.abs(siguiente.valor - cobro.valor) > cobro.valor * CARGO_REPETIDO.tolerancia
      )
        break;
      racha.push(cobro);
    }
    if (racha.length < CARGO_REPETIDO.mesesMinimos) continue;

    const ultimo = racha[0]!;
    if (ultimo.valor < piso) continue;
    // Si CUALQUIER cobro de la racha cae en un sobre ya recurrente, está anotado: no se propone.
    if (racha.some((c) => c.categoriaId && anotadas.has(c.categoriaId))) continue;

    candidatos.push({
      clave,
      nombre: (ultimo.comercio ?? "").trim(),
      monto: round2(ultimo.valor),
      mesesSeguidos: racha.length,
      diaHabitual: mediana(racha.map((c) => Number(c.fecha.slice(8, 10)) || 1)),
      ultimoMes: ultimo.fecha.slice(0, 7),
      categoriaId: ultimo.categoriaId,
    });
  }

  return candidatos
    .sort(
      (a, b) =>
        b.monto - a.monto ||
        b.mesesSeguidos - a.mesesSeguidos ||
        a.nombre.localeCompare(b.nombre, "es"),
    )
    .slice(0, CARGO_REPETIDO.maximo);
}
