/**
 * La cifra que rueda (`roll` del mockup `Movimiento.dc.html`): cuando la cifra grande de una
 * pantalla cambia —se registró un gasto, se cambió de mes—, no salta: corre de la anterior a la
 * nueva en 600 ms, frenando al final, en pasos redondos. Puro: el componente
 * (`cifra-que-rueda-v2.tsx`) solo pide el cuadro de cada instante.
 *
 * Trabaja sobre el texto ya escrito («₡505.000»), no sobre el número: así rueda cualquier cifra
 * grande de cualquier pantalla sin que cada una tenga que saber de monedas. Lo que no es un entero
 * con sus separadores («5,2 %», «Jun 2028») no rueda: cambia de una vez.
 */

/** Cuánto dura la rueda, en milisegundos: lo del mockup. */
export const DURACION_DE_LA_RUEDA = 600;

export type CifraLeida = {
  /** Lo que va antes del número: el signo y el símbolo («−₡»). Nunca letras. */
  antes: string;
  valor: number;
  /** Lo que va después (« %»). Nunca letras. */
  despues: string;
  /** Con qué se separan los miles en ese texto; vacío si el número no los lleva. */
  miles: string;
};

// Antes y después solo admiten lo que no es letra ni cifra: «Jun 2028» o «3 de 5» no son una
// cifra que ruede. El número es un entero, agrupado de a tres o corrido.
const CIFRA = /^([^\p{L}\d]*)(\d{1,3}(?:([.,   ])\d{3})(?:\3\d{3})*|\d+)([^\p{L}\d]*)$/u;

/** Lee «₡505.000» como una cifra que puede rodar; `null` si el texto no lo es. */
export function leerCifra(texto: string): CifraLeida | null {
  const m = CIFRA.exec(texto);
  if (!m) return null;
  const miles = m[3] ?? "";
  const valor = Number(miles ? m[2]!.split(miles).join("") : m[2]);
  return Number.isSafeInteger(valor) ? { antes: m[1]!, valor, despues: m[4]!, miles } : null;
}

/** Escribe un valor con la forma de una cifra leída: su símbolo, sus separadores y su cola. */
export function escribirCifra(forma: CifraLeida, valor: number): string {
  const entero = String(Math.round(Math.abs(valor)));
  const cuerpo = forma.miles ? entero.replace(/\B(?=(\d{3})+(?!\d))/g, forma.miles) : entero;
  return `${forma.antes}${cuerpo}${forma.despues}`;
}

/** El paso redondo de una magnitud: 5 para los miles, 50 para las decenas de mil, 500 para las centenas de mil. */
function pasoDe(magnitud: number): number {
  return magnitud < 1000 ? 1 : 5 * 10 ** (Math.floor(Math.log10(magnitud)) - 3);
}

/**
 * De a cuánto salta la rueda: medio millar para cifras de seis dígitos, como el mockup (₡505.000
 * rueda de a ₡500), y en proporción para las demás. Si lo que cambia es poco frente a la cifra
 * —₡38.500 sobre ₡665 millones—, manda el cambio: con el paso de la cifra no se vería rodar.
 * Una cifra chica rueda de a uno.
 */
export function pasoDeLaRueda(desde: number, hasta: number): number {
  const porLaCifra = pasoDe(Math.max(Math.abs(desde), Math.abs(hasta)));
  const porElCambio = pasoDe(Math.abs(hasta - desde)) * 10;
  return Math.max(1, Math.min(porLaCifra, porElCambio));
}

/**
 * La cifra en un instante de la rueda (`progreso` de 0 a 1): arranca rápido y frena al final
 * (cúbica, como el mockup), en pasos redondos. Al terminar es EXACTAMENTE la cifra nueva.
 */
export function cuadroDeLaRueda(desde: number, hasta: number, progreso: number): number {
  if (progreso >= 1) return hasta;
  const p = Math.max(0, progreso);
  const frenado = 1 - (1 - p) ** 3;
  const paso = pasoDeLaRueda(desde, hasta);
  return Math.round((desde + (hasta - desde) * frenado) / paso) * paso;
}

/**
 * Si se puede rodar de un texto a otro: los dos son cifras, con el mismo símbolo y la misma cola
 * (de «₡38.000» a «−₡12.000» no se rueda: cambió el signo, que es otra cosa), y no son la misma.
 */
export function ruedaEntre(
  anterior: string,
  nuevo: string,
): { desde: number; hasta: number; forma: CifraLeida } | null {
  const a = leerCifra(anterior);
  const b = leerCifra(nuevo);
  if (!a || !b || a.antes !== b.antes || a.despues !== b.despues || a.valor === b.valor)
    return null;
  // La forma es la de la cifra nueva; si la nueva no lleva separador (es chica) y la anterior sí,
  // los cuadros intermedios lo necesitan igual.
  return { desde: a.valor, hasta: b.valor, forma: { ...b, miles: b.miles || a.miles } };
}
