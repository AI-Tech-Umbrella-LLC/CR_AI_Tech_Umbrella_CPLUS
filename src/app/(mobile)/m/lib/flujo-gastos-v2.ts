/**
 * Flujo · Gastos de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`flujo-gastos-v2.tsx`) no decide un texto, una caja ni un color.
 *
 * La pantalla es la del mockup `Flujo-Gastos.dc.html`: lo gastado contra lo presupuestado con el
 * veredicto del ritmo, el mapa «En qué se fue» (un rectángulo por sobre, del tamaño de lo que se
 * gastó en él) y los sobres que piden atención.
 *
 * Nada se suma de nuevo: lo gastado por sobre es el mismo árbol de gasto de la web
 * (`arbolDeGasto`), el presupuesto y lo gastado de cada sobre son los de los frascos
 * (`getExpenseJarsAsOf`), y el titular del mes en curso es «libre para gastar».
 */
import { cifraCorta } from "./hoy-panel-v2";

/** Cuántos sobres llevan caja propia en el mapa; los demás se juntan en «Otros». */
export const SOBRES_EN_EL_MAPA = 7;
/** Cuántos sobres se listan en «piden atención»; el resto queda detrás de «Ver los N». */
export const SOBRES_A_LA_VISTA = 3;

/** El lienzo del mapa en el mockup: 318 × 190 px. Las cajas se entregan en porcentaje de él. */
export const LIENZO_DEL_MAPA = { ancho: 318, alto: 190, separacion: 3 } as const;

/**
 * Los colores del mapa, en el orden del mockup (del sobre mayor al menor), y cuáles piden texto
 * oscuro encima (`dk`): el ocre y el turquesa son claros y el blanco no se lee sobre ellos.
 */
const COLORES: { color: string; oscuro: boolean }[] = [
  { color: "var(--c1)", oscuro: false },
  { color: "var(--c2)", oscuro: false },
  { color: "var(--c4)", oscuro: false },
  { color: "var(--c5)", oscuro: false },
  { color: "var(--c3)", oscuro: true },
  { color: "var(--c6)", oscuro: true },
  { color: "var(--muted)", oscuro: false },
];

export type CajaDelMapa = {
  id: string;
  nombre: string;
  /** «₡420.000», o corto («₡48 mil») si la caja es angosta. */
  monto: string;
  /** Posición y tamaño, en porcentaje del lienzo. */
  izquierda: number;
  arriba: number;
  ancho: number;
  alto: number;
  color: string;
  /** Texto oscuro encima (colores claros). */
  oscuro: boolean;
  /** La caja gris de lo que queda: en modo oscuro el gris es claro y pide texto oscuro. */
  resto: boolean;
  /** Qué cabe escrito en el lienzo del mockup. «fila»: ancha y baja, nombre y monto lado a lado. Con «nada» el texto queda en el `aria-label` y solo
   *  se ve si la caja real es más grande (computadora): lo decide la hoja de estilo. */
  rotulo: "completo" | "corto" | "fila" | "nada";
  /** Menos de 80 px de ancho en el lienzo del mockup: lleva el relleno chico (`8px 7px`). */
  angosta: boolean;
  /** Para quien no ve el mapa: «Vivienda: ₡420.000». */
  descripcion: string;
  /** Retraso de entrada, en segundos: las cajas aparecen una tras otra, como en el mockup. */
  retraso: number;
};

export type SobreQuePideAtencion = {
  id: string;
  nombre: string;
  /** «Pasado por ₡8.500» (se pasó) o «₡92.000 de ₡120.000». */
  detalle: string;
  /** Se pasó de su presupuesto: el detalle va en un chip rojo y la barra, llena y en rojo. */
  pasado: boolean;
  /** Largo de la barra, 0–100. */
  barra: number;
};

export type FlujoGastosV2 = {
  /** «Día 18 de 31» / «Mes cerrado». */
  ojo: string;
  /** «Gastado · de ₡1.105.000 presupuestados». */
  etiqueta: string;
  gastado: number;
  veredicto: { texto: string; tono: "pos" | "neg" | "aviso" | "neutro" };
  mapa: CajaDelMapa[];
  sobres: SobreQuePideAtencion[];
  /** Cuántos sobres con presupuesto hay en total, para «Ver los 7». */
  cuantosSobres: number;
  /** Dónde cae hoy en las barras, 0–100; `null` en un mes ya cerrado. */
  marcaHoy: number | null;
};

type Caja = { x: number; y: number; w: number; h: number };

/**
 * El reparto del mapa, tal como lo dibuja el mockup: el sobre mayor ocupa una columna a la
 * izquierda, a lo alto; los demás se apilan a su derecha en filas de uno, dos, tres… sobres. El
 * ancho de la columna, el alto de cada fila y el ancho de cada caja dentro de su fila son
 * proporcionales a lo gastado, así que el ÁREA de cada caja es su parte del gasto.
 *
 * No es el reparto «squarified» del treemap de la web a propósito: con siete sobres aquel da cajas
 * angostas donde el nombre no entra; este es el dibujo que se aprobó. Recibe los valores ya
 * ordenados de mayor a menor y todos positivos.
 */
export function repartirComoElMockup(valores: number[], ancho: number, alto: number): Caja[] {
  const total = valores.reduce((s, v) => s + v, 0);
  if (valores.length === 0 || !(total > 0)) return [];
  const [mayor, ...resto] = valores as [number, ...number[]];
  if (resto.length === 0) return [{ x: 0, y: 0, w: ancho, h: alto }];

  const columna = (ancho * mayor) / total;
  const cajas: Caja[] = [{ x: 0, y: 0, w: columna, h: alto }];
  const delResto = total - mayor;
  let y = 0;
  for (let i = 0, enFila = 1; i < resto.length; i += enFila, enFila += 1) {
    const fila = resto.slice(i, i + enFila);
    const deLaFila = fila.reduce((s, v) => s + v, 0);
    const h = (alto * deLaFila) / delResto;
    let x = columna;
    for (const v of fila) {
      const w = ((ancho - columna) * v) / deLaFila;
      cajas.push({ x, y, w, h });
      x += w;
    }
    y += h;
  }
  return cajas;
}

/** Qué cabe escrito en una caja de `ancho × alto` píxeles del lienzo del mockup. */
function rotuloDe(ancho: number, alto: number): CajaDelMapa["rotulo"] {
  if (ancho >= 120 && alto >= 26 && alto < 40) return "fila";
  if (ancho < 44 || alto < 40) return "nada";
  return ancho < 70 ? "corto" : "completo";
}

export function flujoGastosV2(
  entrada: {
    enCurso: boolean;
    hoy: number;
    diasDelMes: number;
    gastado: number;
    presupuesto: number;
    /** El veredicto del ritmo del mes en curso, ya como etiqueta; `null` en un mes cerrado. */
    ritmo: { texto: string; tono: "pos" | "neg" | "aviso" | "neutro" } | null;
    /** Lo gastado en cada sobre, del árbol de gasto. */
    gastoPorSobre: { id: string; nombre: string; valor: number }[];
    /** Cada sobre con presupuesto: lo que tiene y lo que lleva gastado. */
    sobres: { id: string; nombre: string; presupuesto: number; gastado: number }[];
    moneda: string;
  },
  fmt: (n: number) => string,
): FlujoGastosV2 {
  const e = entrada;

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  let veredicto: FlujoGastosV2["veredicto"];
  if (e.ritmo) veredicto = e.ritmo;
  else if (!(e.presupuesto > 0))
    veredicto = {
      texto: e.gastado > 0 ? "Mes sin presupuesto de gasto" : "Sin gastos ese mes",
      tono: "neutro",
    };
  else {
    const diferencia = Math.round(e.gastado - e.presupuesto);
    veredicto =
      diferencia > 0
        ? { texto: `Cerró ${fmt(diferencia)} por encima del presupuesto`, tono: "neg" }
        : diferencia < 0
          ? { texto: `Cerró ${fmt(-diferencia)} por debajo del presupuesto`, tono: "pos" }
          : { texto: "Cerró justo en el presupuesto", tono: "pos" };
  }

  // ── En qué se fue ───────────────────────────────────────────────────────────────────────
  const conGasto = e.gastoPorSobre.filter((s) => s.valor > 0).sort((a, b) => b.valor - a.valor);
  const propios = conGasto.slice(
    0,
    SOBRES_EN_EL_MAPA - (conGasto.length > SOBRES_EN_EL_MAPA ? 1 : 0),
  );
  const resto = conGasto.slice(propios.length);
  const piezas = [
    ...propios,
    ...(resto.length > 0
      ? [{ id: "otros", nombre: "Otros", valor: resto.reduce((s, x) => s + x.valor, 0) }]
      : []),
  ];
  const { ancho: W, alto: H, separacion } = LIENZO_DEL_MAPA;
  const mapa: CajaDelMapa[] = repartirComoElMockup(
    piezas.map((p) => p.valor),
    W,
    H,
  ).map((caja, i) => {
    const pieza = piezas[i]!;
    // La separación del mockup: cada caja cede 3 px a su derecha y abajo, salvo en el borde.
    const w = caja.x + caja.w >= W - 0.5 ? caja.w : caja.w - separacion;
    const h = caja.y + caja.h >= H - 0.5 ? caja.h : caja.h - separacion;
    const rotulo = rotuloDe(w, h);
    const { color, oscuro } = COLORES[Math.min(i, COLORES.length - 1)]!;
    const pct = (v: number, de: number) => Math.round((v / de) * 10_000) / 100;
    return {
      id: pieza.id,
      nombre: pieza.nombre,
      monto: rotulo === "corto" ? cifraCorta(pieza.valor, e.moneda) : fmt(pieza.valor),
      izquierda: pct(caja.x, W),
      arriba: pct(caja.y, H),
      ancho: pct(Math.max(0, w), W),
      alto: pct(Math.max(0, h), H),
      color,
      oscuro,
      resto: i >= COLORES.length - 1,
      rotulo,
      // Una caja angosta lleva el relleno chico del mockup para que el nombre entre.
      angosta: w < 80,
      descripcion: `${pieza.nombre}: ${fmt(pieza.valor)}`,
      retraso: Math.round(i * 5) / 100,
    };
  });

  // ── Los sobres que piden atención: primero los pasados, después los más usados ───────────
  const conPresupuesto = e.sobres.filter((s) => s.presupuesto > 0);
  const ordenados = [...conPresupuesto].sort((a, b) => {
    // Entre los que se pasaron manda POR CUÁNTO (en plata, no en proporción); los demás van por
    // lo usado de su presupuesto. Un pasado siempre queda antes: su proporción supera el 100 %.
    if (a.gastado > a.presupuesto && b.gastado > b.presupuesto)
      return b.gastado - b.presupuesto - (a.gastado - a.presupuesto);
    return (
      b.gastado / b.presupuesto - a.gastado / a.presupuesto ||
      a.nombre.localeCompare(b.nombre, "es")
    );
  });

  return {
    ojo: e.enCurso ? `Día ${e.hoy} de ${e.diasDelMes}` : "Mes cerrado",
    etiqueta:
      e.presupuesto > 0 ? `Gastado · de ${fmt(e.presupuesto)} presupuestados` : "Gastado este mes",
    gastado: e.gastado,
    veredicto,
    mapa,
    sobres: ordenados.slice(0, SOBRES_A_LA_VISTA).map((s) => {
      const pasado = s.gastado > s.presupuesto;
      return {
        id: s.id,
        nombre: s.nombre,
        detalle: pasado
          ? `Pasado por ${fmt(s.gastado - s.presupuesto)}`
          : `${fmt(Math.max(0, s.gastado))} de ${fmt(s.presupuesto)}`,
        pasado,
        barra: pasado
          ? 100
          : Math.min(100, Math.max(0, Math.round((s.gastado / s.presupuesto) * 100))),
      };
    }),
    cuantosSobres: conPresupuesto.length,
    marcaHoy:
      e.enCurso && e.diasDelMes > 0
        ? Math.min(100, Math.max(0, Math.round((e.hoy / e.diasDelMes) * 100)))
        : null,
  };
}
