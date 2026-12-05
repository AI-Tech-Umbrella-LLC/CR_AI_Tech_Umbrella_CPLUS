/**
 * Explorar un gráfico con el dedo (o con el puntero en la web): el `scrub` del mockup
 * `Movimiento.dc.html`, ahora para todos los gráficos que cuentan algo a lo largo del tiempo.
 *
 * Al apoyar y arrastrar aparecen el cursor (`cx`), un punto sobre el trazo y la etiqueta (`tip`)
 * del momento más cercano. Este módulo es puro: cada motor de pantalla arma sus puntos con el
 * texto ya dicho y en qué lugar del lienzo cae; el componente (`GraficoExplorableV2`) solo elige
 * el más cercano al dedo.
 */

export type PuntoExplorable = {
  /** Único dentro del gráfico (el día, el mes, el año). */
  clave: string;
  /** Dónde va el cursor, en % del ancho del gráfico. */
  izquierda: number;
  /** Dónde va el punto, en % del alto del gráfico; `null` si no lleva punto (barras apiladas). */
  arriba: number | null;
  /** Dónde va la etiqueta: sigue al cursor, pero sin salirse de la tarjeta. */
  etiqueta: number;
  /** Lo que dice la etiqueta: «Ago · ₡18.250.000». */
  texto: string;
};

/**
 * Hasta dónde puede seguir la etiqueta al cursor. El ritmo de Hoy (el del mockup) la deja entre el
 * 40 y el 60 %; con textos más largos (dos cifras) hace falta un poco más de aire hacia el centro,
 * así que el tope se calcula por el largo del texto: nunca se sale del gráfico.
 */
export const LIMITES_DE_LA_ETIQUETA = { minimo: 22, maximo: 78 } as const;

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * La mitad del ancho de la etiqueta, en % del gráfico, para un texto de `largo` caracteres. La
 * etiqueta del mockup es Manrope 600 a 11,5 px (≈ 6,4 px por carácter) con 9 px de relleno a cada
 * lado; el gráfico mide 318 px de ancho en un teléfono de 390.
 */
export function mitadDeLaEtiqueta(largo: number, anchoDelGrafico = 318): number {
  return ((largo * 6.4 + 18) / 2 / anchoDelGrafico) * 100;
}

/** La posición de la etiqueta: sigue al cursor sin que la etiqueta se salga por ningún lado. */
export function etiquetaEn(izquierda: number, texto: string, anchoDelGrafico = 318): number {
  const mitad = mitadDeLaEtiqueta(texto.length, anchoDelGrafico);
  const desde = Math.max(LIMITES_DE_LA_ETIQUETA.minimo, Math.min(50, mitad));
  const hasta = Math.min(LIMITES_DE_LA_ETIQUETA.maximo, Math.max(50, 100 - mitad));
  return r1(Math.min(hasta, Math.max(desde, izquierda)));
}

/** Un punto a partir de sus coordenadas en el lienzo del gráfico (el `viewBox`). */
export function puntoEnLienzo(
  clave: string,
  x: number,
  y: number | null,
  texto: string,
  lienzo: { ancho: number; alto: number } = { ancho: 318, alto: 120 },
): PuntoExplorable {
  const izquierda = r1((x / lienzo.ancho) * 100);
  return {
    clave,
    izquierda,
    arriba: y === null ? null : r1((y / lienzo.alto) * 100),
    etiqueta: etiquetaEn(izquierda, texto),
    texto,
  };
}

/**
 * Los puntos de un gráfico de barras del mockup (`.vb`: columnas iguales separadas por 12 px):
 * el cursor va al centro de cada columna y el punto sobre la barra más alta.
 */
export function puntosDeBarras(
  barras: { clave: string; alto: number; texto: string }[],
  anchoDelGrafico = 318,
  separacion = 12,
): PuntoExplorable[] {
  const n = barras.length;
  if (n === 0) return [];
  const columna = (anchoDelGrafico - separacion * (n - 1)) / n;
  return barras.map((b, i) => {
    const izquierda = r1(((i * (columna + separacion) + columna / 2) / anchoDelGrafico) * 100);
    return {
      clave: b.clave,
      izquierda,
      arriba: r1(100 - Math.max(0, Math.min(100, b.alto))),
      etiqueta: etiquetaEn(izquierda, b.texto, anchoDelGrafico),
      texto: b.texto,
    };
  });
}

/** El punto más cercano a `donde` (en % del ancho); `null` si no hay puntos. */
export function puntoMasCercano(
  puntos: readonly PuntoExplorable[],
  donde: number,
): PuntoExplorable | null {
  let cercano: PuntoExplorable | null = null;
  for (const p of puntos)
    if (!cercano || Math.abs(p.izquierda - donde) < Math.abs(cercano.izquierda - donde))
      cercano = p;
  return cercano;
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];

/** «Ago» o «Ago 25» (con año cuando la serie cruza de año) para un mes `2026-08`. */
export function mesDeLaEtiqueta(mes: string, conAnio = false): string {
  const nombre = MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
  return conAnio ? `${nombre} ${mes.slice(2, 4)}` : nombre;
}

/** «12 dic» para una fecha `2026-12-12`. */
export function diaDeLaEtiqueta(fecha: string): string {
  const mes = (MESES[Number(fecha.slice(5, 7)) - 1] ?? "").toLowerCase();
  return `${Number(fecha.slice(8, 10))} ${mes}`.trim();
}
