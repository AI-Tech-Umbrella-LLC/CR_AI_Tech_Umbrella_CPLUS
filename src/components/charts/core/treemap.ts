/**
 * La geometría de un treemap: repartir un rectángulo entre valores, con áreas proporcionales y
 * cajas lo más cuadradas posible («squarified», Bruls, Huizing y van Wijk, 2000). Puro.
 *
 * Por qué a mano y no con una librería de gráficos: un treemap de dos niveles son veinte o treinta
 * rectángulos. Dibujados como elementos del DOM, el texto es texto (se recorta con elipsis de
 * verdad, hereda la tipografía y el tema), el movimiento es una transición de CSS y no entra ni un
 * kB nuevo al paquete. Lo único que hace falta es esta cuenta.
 */

export type Caja = { x: number; y: number; w: number; h: number };

export type Colocado<T> = { dato: T; valor: number; caja: Caja };

/** La peor proporción (≥ 1) de una fila de áreas apoyada sobre un lado de largo `lado`. */
function peorProporcion(areas: number[], lado: number): number {
  const suma = areas.reduce((s, a) => s + a, 0);
  if (suma <= 0 || lado <= 0) return Infinity;
  const grosor = suma / lado;
  let peor = 1;
  for (const a of areas) {
    const largo = a / grosor;
    const r = largo > grosor ? largo / grosor : grosor / largo;
    if (r > peor) peor = r;
  }
  return peor;
}

/**
 * Reparte `caja` entre `items` según su `valor`. Los valores ≤ 0 no se colocan: un área no puede
 * ser negativa. Devuelve las cajas en orden de mayor a menor valor (empates: orden de entrada).
 *
 * Invariantes, que son las que prueba el test: las cajas no se pisan, no se salen de `caja`, y el
 * área de cada una es `valor / total` del área disponible.
 */
export function repartirEnCajas<T>(items: { dato: T; valor: number }[], caja: Caja): Colocado<T>[] {
  const validos = items
    .map((it, i) => ({ ...it, i }))
    .filter((it) => it.valor > 0 && Number.isFinite(it.valor))
    .sort((a, b) => b.valor - a.valor || a.i - b.i);
  const total = validos.reduce((s, it) => s + it.valor, 0);
  if (validos.length === 0 || !(caja.w > 0) || !(caja.h > 0) || !(total > 0)) return [];

  const escala = (caja.w * caja.h) / total;
  const salida: Colocado<T>[] = [];
  let libre: Caja = { ...caja };
  let desde = 0;

  while (desde < validos.length) {
    // La fila se apoya sobre el lado CORTO de lo que queda libre: así las cajas salen cuadradas.
    const lado = Math.min(libre.w, libre.h);
    let hasta = desde + 1;
    let areas = [validos[desde]!.valor * escala];
    while (hasta < validos.length) {
      const con = [...areas, validos[hasta]!.valor * escala];
      // Se suma a la fila mientras no empeore la proporción de la peor caja.
      if (peorProporcion(con, lado) > peorProporcion(areas, lado)) break;
      areas = con;
      hasta++;
    }

    const sumaFila = areas.reduce((s, a) => s + a, 0);
    const grosor = sumaFila / lado;
    const horizontal = libre.w >= libre.h; // la fila ocupa una columna a la izquierda
    let cursor = horizontal ? libre.y : libre.x;
    for (let k = 0; k < areas.length; k++) {
      const largo = areas[k]! / grosor;
      const it = validos[desde + k]!;
      salida.push({
        dato: it.dato,
        valor: it.valor,
        caja: horizontal
          ? { x: libre.x, y: cursor, w: grosor, h: largo }
          : { x: cursor, y: libre.y, w: largo, h: grosor },
      });
      cursor += largo;
    }
    libre = horizontal
      ? { x: libre.x + grosor, y: libre.y, w: Math.max(0, libre.w - grosor), h: libre.h }
      : { x: libre.x, y: libre.y + grosor, w: libre.w, h: Math.max(0, libre.h - grosor) };
    desde = hasta;
  }
  return salida;
}

/** Encoge la caja `margen` px por cada lado, sin dejarla en negativo. */
export function encoger(caja: Caja, margen: number): Caja {
  const mx = Math.min(margen, caja.w / 2);
  const my = Math.min(margen, caja.h / 2);
  return { x: caja.x + mx, y: caja.y + my, w: caja.w - 2 * mx, h: caja.h - 2 * my };
}

/**
 * Qué texto cabe en una caja. Un nombre cortado a tres letras («Ele…») no informa: es ruido que
 * además parece un dato. Si no cabe algo legible, la caja va muda — su valor sigue en el tooltip y
 * en la tabla.
 *
 * - `completo`: nombre y monto.
 * - `nombre`: solo el nombre (la caja es baja).
 * - `nada`.
 */
export type RotuloDeCaja = "completo" | "nombre" | "nada";

export const ROTULO = {
  /** Ancho mínimo para que entren ~6 caracteres más la elipsis, con el relleno de la caja. */
  anchoMinimo: 64,
  altoNombre: 28,
  altoCompleto: 46,
} as const;

export function rotuloDeCaja(caja: Caja): RotuloDeCaja {
  if (caja.w < ROTULO.anchoMinimo || caja.h < ROTULO.altoNombre) return "nada";
  return caja.h >= ROTULO.altoCompleto ? "completo" : "nombre";
}
