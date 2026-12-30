/**
 * Dónde va cada punto de una serie en el eje horizontal, de 0 a 1, según su fecha: dos valores
 * separados por un año quedan lejos y dos de la misma semana, juntos. Puro.
 *
 * Con todas las fechas iguales, o alguna que no se entiende, se reparten por orden.
 */
export function fraccionesPorFecha(fechas: readonly string[]): number[] {
  const dias = fechas.map((f) => Date.parse(`${f.slice(0, 10)}T00:00:00Z`));
  const desde = Math.min(...dias);
  const tramo = Math.max(...dias) - desde;
  if (tramo > 0) return dias.map((d) => (d - desde) / tramo);
  return fechas.map((_, i) => (fechas.length > 1 ? i / (fechas.length - 1) : 0.5));
}

/** El punto más cercano a `x`. En un empate, el último: es el dato más nuevo. */
export function masCercano(xs: readonly number[], x: number): number {
  let mejor = 0;
  xs.forEach((v, i) => {
    if (Math.abs(v - x) <= Math.abs(xs[mejor]! - x)) mejor = i;
  });
  return mejor;
}
