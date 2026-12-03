/**
 * El gasto como árbol: grupo → sobre. Es lo que dibuja el treemap de Flujo · Gastos.
 *
 * Sale de los MISMOS totales por categoría que la dona de composición y los KPI de arriba
 * (`expenseByKey`), agrupados con el árbol de categorías: no hay una segunda suma del gasto. Puro.
 *
 * Tres decisiones que no son obvias:
 *
 *   1. **Lo que no tiene grupo no se pierde.** Un gasto sin categoría, o cuya categoría ya no está
 *      en el árbol, va a un grupo propio («Sin grupo»). Si se descartara, el total del treemap
 *      dejaría de cuadrar con el titular de la misma pantalla.
 *   2. **Un área no puede ser negativa ni cero.** Las hojas con valor ≤ 0 no se dibujan; su suma
 *      se devuelve en `fueraDelArbol` para que quien pinta pueda decirlo en vez de callarlo.
 *   3. **El orden es por monto**, de mayor a menor, en los dos niveles: un treemap es un ranking.
 */
import type { CategoryNode } from "@/modules/financial-base/services/categories-service";

export type TotalesPorCategoria = Record<string, { label: string; value: number }>;

export type HojaDeGasto = {
  /** La categoría (el sobre). `sin_categoria` cuando el gasto no tiene ninguna. */
  id: string;
  nombre: string;
  valor: number;
  /** Parte del TOTAL del árbol, 0…1. */
  parte: number;
};

export type GrupoDeGasto = {
  id: string;
  nombre: string;
  valor: number;
  /** Parte del TOTAL del árbol, 0…1. */
  parte: number;
  hojas: HojaDeGasto[];
};

export type ArbolDeGasto = {
  grupos: GrupoDeGasto[];
  /** Suma de lo dibujado. */
  total: number;
  /** Suma de las categorías con valor ≤ 0, que un área no puede representar. */
  fueraDelArbol: number;
};

export const GRUPO_SIN_GRUPO = "__sin_grupo__";

const round2 = (n: number) => Math.round(n * 100) / 100;

export function arbolDeGasto(
  porCategoria: TotalesPorCategoria,
  tree: CategoryNode[],
): ArbolDeGasto {
  const grupoDe = (catId: string): CategoryNode | undefined =>
    tree.find((g) => g.id === catId || g.children.some((c) => c.id === catId));

  const porGrupo = new Map<string, { nombre: string; hojas: HojaDeGasto[] }>();
  let fueraDelArbol = 0;

  for (const [id, { label, value }] of Object.entries(porCategoria)) {
    if (!(value > 0)) {
      fueraDelArbol += Number.isFinite(value) ? value : 0;
      continue;
    }
    const g = grupoDe(id);
    const clave = g?.id ?? GRUPO_SIN_GRUPO;
    const grupo = porGrupo.get(clave) ?? {
      nombre: g?.name ?? "Sin grupo",
      hojas: [],
    };
    grupo.hojas.push({ id, nombre: label, valor: round2(value), parte: 0 });
    porGrupo.set(clave, grupo);
  }

  const total = round2(
    [...porGrupo.values()].reduce((s, g) => s + g.hojas.reduce((t, h) => t + h.valor, 0), 0),
  );
  const parte = (v: number) => (total > 0 ? v / total : 0);

  const grupos: GrupoDeGasto[] = [...porGrupo.entries()]
    .map(([id, g]) => {
      const valor = round2(g.hojas.reduce((s, h) => s + h.valor, 0));
      const hojas = g.hojas
        .map((h) => ({ ...h, parte: parte(h.valor) }))
        .sort((a, b) => b.valor - a.valor || a.nombre.localeCompare(b.nombre, "es"));
      return { id, nombre: g.nombre, valor, parte: parte(valor), hojas };
    })
    .sort((a, b) => b.valor - a.valor || a.nombre.localeCompare(b.nombre, "es"));

  return { grupos, total, fueraDelArbol: round2(fueraDelArbol) };
}

/** `42 %`, `0,4 %`, `< 0,1 %`: un sobre chico no puede leerse «0 %» si gastó algo. */
export function parteLegible(parte: number): string {
  const pct = parte * 100;
  if (pct >= 10) return `${Math.round(pct)} %`;
  if (pct >= 0.1) return `${pct.toFixed(1).replace(".", ",")} %`;
  return pct > 0 ? "< 0,1 %" : "0 %";
}

/** La frase que resume el árbol para quien no lo ve: es el `aria-label` del gráfico. */
export function describirArbolDeGasto(
  arbol: ArbolDeGasto,
  fmt: (n: number) => string,
  activo: GrupoDeGasto | null = null,
): string {
  if (arbol.grupos.length === 0) return "Gasto por grupo y sobre: sin gastos en el periodo.";
  if (activo) {
    const mayor = activo.hojas[0];
    const n = activo.hojas.length;
    return (
      `${activo.nombre}: ${fmt(activo.valor)} en ${n} ${n === 1 ? "sobre" : "sobres"}, ` +
      `${parteLegible(activo.parte)} del gasto.` +
      (mayor ? ` El mayor es ${mayor.nombre}, con ${fmt(mayor.valor)}.` : "")
    );
  }
  const mayor = arbol.grupos[0]!;
  const n = arbol.grupos.length;
  return (
    `Gasto por grupo y sobre: ${fmt(arbol.total)} en ${n} ${n === 1 ? "grupo" : "grupos"}. ` +
    `El mayor es ${mayor.nombre}, con ${fmt(mayor.valor)} (${parteLegible(mayor.parte)}).`
  );
}

/**
 * La tabla del árbol: una fila por sobre, con su grupo. Es la alternativa accesible del treemap y
 * la única forma de recorrerlo con lector, así que lleva TODO lo que el gráfico dibuja.
 *
 * La primera columna es el SOBRE porque es el encabezado de cada fila y tiene que ser único: dos
 * grupos pueden tener cada uno su «Otros», y entonces se dice de cuál es.
 */
export function tablaDelArbolDeGasto(
  arbol: ArbolDeGasto,
  fmt: (n: number) => string,
  activo: GrupoDeGasto | null = null,
): { encabezados: string[]; filas: string[][]; titulo: string } {
  const grupos = activo ? [activo] : arbol.grupos;
  const veces = new Map<string, number>();
  for (const g of grupos)
    for (const h of g.hojas) veces.set(h.nombre, (veces.get(h.nombre) ?? 0) + 1);
  const usados = new Map<string, number>();
  const unico = (nombre: string, grupo: string) => {
    let base = (veces.get(nombre) ?? 0) > 1 ? `${nombre} (${grupo})` : nombre;
    const n = (usados.get(base) ?? 0) + 1;
    usados.set(base, n);
    if (n > 1) base = `${base} · ${n}`;
    return base;
  };
  return {
    titulo: activo ? `Gasto de ${activo.nombre}, por sobre` : "Gasto por grupo y sobre",
    encabezados: ["Sobre", "Grupo", "Gasto", "Parte del total"],
    filas: grupos.flatMap((g) =>
      g.hojas.map((h) => [
        unico(h.nombre, g.nombre),
        g.nombre,
        fmt(h.valor),
        parteLegible(h.parte),
      ]),
    ),
  };
}
