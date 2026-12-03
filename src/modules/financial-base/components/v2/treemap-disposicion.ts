/**
 * Dónde va cada rectángulo del treemap de gasto, en píxeles. Puro: recibe el árbol y el tamaño
 * del lienzo, devuelve cajas. El componente solo las pinta.
 *
 * Dos niveles en la vista total —cada grupo es una banda con su rótulo y adentro sus sobres— y uno
 * solo al entrar a un grupo: sus sobres ocupan el lienzo entero.
 *
 * Las tejas (los sobres) son SIEMPRE las mismas, con la misma identidad, en las dos vistas: lo que
 * cambia es su caja y si se ven. Por eso entrar a un grupo se lee como un acercamiento —las tejas
 * crecen desde donde estaban— y no como un cambio de gráfico.
 */
import {
  encoger,
  repartirEnCajas,
  rotuloDeCaja,
  type Caja,
  type RotuloDeCaja,
} from "@/components/charts/core";
import type { ArbolDeGasto } from "@/modules/financial-base/engine/arbol-gasto";

/**
 * Color por PUESTO, no por grupo: los seis grupos más grandes llevan la paleta categórica de los
 * gráficos —la que está calibrada para distinguirse entre sí, también con daltonismo— y del
 * séptimo en adelante van en neutro. Los colores propios de los grupos (los de sus frascos) no
 * sirven acá: Vivienda, Alimentación y Deudas son tres ocres casi iguales, y son justamente los
 * tres rectángulos más grandes.
 */
export const PALETA_TREEMAP = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
] as const;
export const COLOR_NEUTRO_TREEMAP = "var(--muted-2)";

export const colorDePuesto = (i: number): string => PALETA_TREEMAP[i] ?? COLOR_NEUTRO_TREEMAP;

/** Medidas del dibujo, en px. */
export const TM = {
  /** Aire entre grupos. */
  entreGrupos: 6,
  /** Aire entre los sobres de un grupo. */
  entreTejas: 2,
  /** Aire entre sobres cuando ocupan el lienzo entero. */
  entreTejasSolo: 3,
  /** Grosor de la banda del grupo alrededor de sus sobres. */
  borde: 3,
  /** Alto de la franja del rótulo del grupo. */
  rotuloGrupo: 22,
  /** Un grupo más chico que esto no lleva rótulo: se identifica por su botón y el tooltip. */
  grupoConRotulo: { ancho: 72, alto: 58 },
  /** Ancho desde el cual, además del nombre, cabe el monto del grupo. */
  grupoConMonto: 150,
} as const;

export type BandaTreemap = {
  id: string;
  nombre: string;
  valor: number;
  parte: number;
  color: string;
  caja: Caja;
  conRotulo: boolean;
  conMonto: boolean;
  visible: boolean;
};

export type TejaTreemap = {
  /** `grupo/sobre`: único en todo el árbol. */
  id: string;
  grupoId: string;
  grupoNombre: string;
  nombre: string;
  valor: number;
  parte: number;
  color: string;
  caja: Caja;
  rotulo: RotuloDeCaja;
  visible: boolean;
};

export type DisposicionTreemap = { bandas: BandaTreemap[]; tejas: TejaTreemap[] };

export function disponerTreemap(
  arbol: ArbolDeGasto,
  { ancho, alto, activoId }: { ancho: number; alto: number; activoId: string | null },
): DisposicionTreemap {
  if (!(ancho > 0) || !(alto > 0)) return { bandas: [], tejas: [] };
  const activo = arbol.grupos.find((g) => g.id === activoId) ?? null;

  // El aire ENTRE cajas sale de encoger cada una medio aire por lado; para que el borde exterior
  // quede a ras del lienzo, se reparte sobre un rectángulo medio aire más grande.
  const conAire = (caja: Caja, aire: number): Caja => ({
    x: caja.x - aire / 2,
    y: caja.y - aire / 2,
    w: caja.w + aire,
    h: caja.h + aire,
  });

  const lienzo: Caja = { x: 0, y: 0, w: ancho, h: alto };
  const grupos = repartirEnCajas(
    arbol.grupos.map((g, i) => ({ dato: { g, i }, valor: g.valor })),
    conAire(lienzo, TM.entreGrupos),
  );

  const bandas: BandaTreemap[] = [];
  const tejas: TejaTreemap[] = [];

  for (const { dato, caja: cruda } of grupos) {
    const { g, i } = dato;
    const color = colorDePuesto(i);
    const caja = encoger(cruda, TM.entreGrupos / 2);
    const conRotulo = caja.w >= TM.grupoConRotulo.ancho && caja.h >= TM.grupoConRotulo.alto;
    bandas.push({
      id: g.id,
      nombre: g.nombre,
      valor: g.valor,
      parte: g.parte,
      color,
      caja,
      conRotulo,
      conMonto: conRotulo && caja.w >= TM.grupoConMonto,
      visible: activo === null,
    });

    // Adentro de la banda: su borde, y arriba la franja del rótulo si la lleva.
    const interior = encoger(caja, TM.borde);
    const arriba = conRotulo ? TM.rotuloGrupo - TM.borde : 0;
    const paraSobres: Caja = {
      x: interior.x,
      y: interior.y + arriba,
      w: interior.w,
      h: Math.max(0, interior.h - arriba),
    };
    const esActivo = activo?.id === g.id;
    const [donde, aire] = esActivo ? [lienzo, TM.entreTejasSolo] : [paraSobres, TM.entreTejas];

    for (const h of repartirEnCajas(
      g.hojas.map((hoja) => ({ dato: hoja, valor: hoja.valor })),
      conAire(donde, aire),
    )) {
      const cajaTeja = encoger(h.caja, aire / 2);
      tejas.push({
        id: `${g.id}/${h.dato.id}`,
        grupoId: g.id,
        grupoNombre: g.nombre,
        nombre: h.dato.nombre,
        valor: h.dato.valor,
        parte: h.dato.parte,
        color,
        caja: cajaTeja,
        rotulo: rotuloDeCaja(cajaTeja),
        visible: activo === null || esActivo,
      });
    }
  }
  return { bandas, tejas };
}
