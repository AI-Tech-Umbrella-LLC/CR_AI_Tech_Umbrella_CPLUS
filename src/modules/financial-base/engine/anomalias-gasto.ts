/**
 * Qué gasto del mes se sale de lo normal. Puro.
 *
 * Las dos reglas del blueprint, tal cual, más lo que hace falta para que no griten por nada:
 *
 *   A. **Un movimiento** es anómalo si supera la media + 2σ de los movimientos de SU categoría en
 *      los 6 meses anteriores. Con menos de `MIN_MOVIMIENTOS` de historia no hay distribución que
 *      valga, y con σ = 0 (el alquiler: siempre lo mismo) cualquier centavo de más sería «anómalo»:
 *      ahí se exige además que supere la media en un `MARGEN_SIN_DISPERSION`.
 *   B. **Una categoría** es anómala si su gasto del mes supera 1,3 × su promedio mensual de los 3
 *      meses anteriores. Los meses sin gasto cuentan como cero —es el promedio de tres meses, no
 *      de los meses en que hubo algo— y hace falta que al menos dos tengan gasto: contra un solo
 *      mes no hay «lo normal».
 *
 * El mes en curso se compara a medias contra meses enteros. Eso juega a favor de la regla B (si a
 * mitad de mes ya se pasó de 1,3 ×, pasó de verdad) y no afecta a la A, que mira movimientos.
 *
 * Un piso de materialidad (`pisoRelevante`) evita avisar por diferencias que no mueven la aguja;
 * lo pone quien llama, porque depende de la moneda.
 */

export type MovimientoDeGasto = {
  id: string;
  categoriaId: string | null;
  /** Ya en la moneda de visualización. */
  valor: number;
  /** `YYYY-MM-DD`. */
  fecha: string;
  comercio?: string | null;
};

export type AnomaliaDeMovimiento = {
  tipo: "movimiento";
  id: string;
  categoriaId: string;
  valor: number;
  /** Media de los movimientos de la categoría en la ventana. */
  media: number;
  /** El umbral que superó: media + 2σ (o media × margen si no hay dispersión). */
  umbral: number;
  /** Cuántas veces la media. */
  veces: number;
  fecha: string;
  comercio: string | null;
};

export type AnomaliaDeCategoria = {
  tipo: "categoria";
  categoriaId: string;
  valor: number;
  /** Promedio mensual de los 3 meses anteriores. */
  promedio: number;
  umbral: number;
  veces: number;
};

export type AnomaliaDeGasto = AnomaliaDeMovimiento | AnomaliaDeCategoria;

export const ANOMALIA = {
  sigmas: 2,
  mesesMovimiento: 6,
  minMovimientos: 5,
  margenSinDispersion: 1.3,
  factorCategoria: 1.3,
  mesesCategoria: 3,
  minMesesConGasto: 2,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;
const mesDe = (fecha: string) => fecha.slice(0, 7);

/** `YYYY-MM` de `n` meses antes de `mes`. */
export function mesAnterior(mes: string, n = 1): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const indice = a * 12 + (m - 1) - n;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, "0")}`;
}

export function detectarAnomaliasDeGasto({
  mes,
  movimientos,
  pisoRelevante = 0,
}: {
  /** El mes que se juzga, `YYYY-MM`. */
  mes: string;
  /** Movimientos de gasto del mes Y de los 6 anteriores. Lo que caiga fuera se ignora. */
  movimientos: MovimientoDeGasto[];
  /** Exceso mínimo sobre la referencia para que valga la pena decirlo. */
  pisoRelevante?: number;
}): AnomaliaDeGasto[] {
  const desdeMov = mesAnterior(mes, ANOMALIA.mesesMovimiento);
  const mesesCat = Array.from({ length: ANOMALIA.mesesCategoria }, (_, i) =>
    mesAnterior(mes, i + 1),
  );

  const delMes: MovimientoDeGasto[] = [];
  const historia = new Map<string, number[]>();
  const porMes = new Map<string, Map<string, number>>();
  const totalDelMes = new Map<string, number>();

  for (const m of movimientos) {
    if (!m.categoriaId || !(m.valor > 0) || !Number.isFinite(m.valor)) continue;
    const suMes = mesDe(m.fecha);
    if (suMes === mes) {
      delMes.push(m);
      totalDelMes.set(m.categoriaId, (totalDelMes.get(m.categoriaId) ?? 0) + m.valor);
      continue;
    }
    if (suMes > mes || suMes < desdeMov) continue;
    const lista = historia.get(m.categoriaId) ?? [];
    lista.push(m.valor);
    historia.set(m.categoriaId, lista);
    if (mesesCat.includes(suMes)) {
      const meses = porMes.get(m.categoriaId) ?? new Map<string, number>();
      meses.set(suMes, (meses.get(suMes) ?? 0) + m.valor);
      porMes.set(m.categoriaId, meses);
    }
  }

  const salida: AnomaliaDeGasto[] = [];

  // A · movimientos
  for (const m of delMes) {
    const previos = historia.get(m.categoriaId!) ?? [];
    if (previos.length < ANOMALIA.minMovimientos) continue;
    const media = previos.reduce((s, v) => s + v, 0) / previos.length;
    const sigma = Math.sqrt(previos.reduce((s, v) => s + (v - media) ** 2, 0) / previos.length);
    const umbral = Math.max(media + ANOMALIA.sigmas * sigma, media * ANOMALIA.margenSinDispersion);
    if (!(m.valor > umbral) || m.valor - media < pisoRelevante) continue;
    salida.push({
      tipo: "movimiento",
      id: m.id,
      categoriaId: m.categoriaId!,
      valor: round2(m.valor),
      media: round2(media),
      umbral: round2(umbral),
      veces: media > 0 ? m.valor / media : 0,
      fecha: m.fecha,
      comercio: m.comercio?.trim() || null,
    });
  }

  // B · categorías
  for (const [categoriaId, valor] of totalDelMes) {
    const meses = porMes.get(categoriaId);
    if (!meses || meses.size < ANOMALIA.minMesesConGasto) continue;
    const promedio = [...meses.values()].reduce((s, v) => s + v, 0) / ANOMALIA.mesesCategoria;
    const umbral = promedio * ANOMALIA.factorCategoria;
    if (!(valor > umbral) || valor - promedio < pisoRelevante) continue;
    salida.push({
      tipo: "categoria",
      categoriaId,
      valor: round2(valor),
      promedio: round2(promedio),
      umbral: round2(umbral),
      veces: promedio > 0 ? valor / promedio : 0,
    });
  }

  // Lo que más se pasó en plata, primero: es el orden en que conviene mirarlas.
  const exceso = (a: AnomaliaDeGasto) => a.valor - (a.tipo === "movimiento" ? a.media : a.promedio);
  return salida.sort((a, b) => exceso(b) - exceso(a) || a.categoriaId.localeCompare(b.categoriaId));
}
