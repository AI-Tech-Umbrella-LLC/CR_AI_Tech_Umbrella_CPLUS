/**
 * Cómo se LEEN los comercios y las anomalías del gasto: las filas y las frases que pinta Flujo ·
 * Gastos. Puro: el componente no arma un porcentaje ni redacta una oración.
 */
import type { AnomaliaDeGasto } from "@/modules/financial-base/engine/anomalias-gasto";
import { parteLegible } from "@/modules/financial-base/engine/parte-legible";
import type { ComerciosDelPeriodo } from "@/modules/financial-base/engine/comercios";

export type FilaDeComercio = {
  clave: string;
  nombre: string;
  monto: string;
  /** «3 movimientos · ₡12.000 cada uno» / «1 movimiento». */
  detalle: string;
  /** «12 %» del gasto del mes. */
  parte: string;
  /** Largo de la barra, 0…100, relativo al comercio más grande de la lista. */
  barra: number;
};

export type LecturaDeComercios = {
  filas: FilaDeComercio[];
  /** «4 comercios más: ₡38.000», o `null`. */
  resto: string | null;
  /** «Sin comercio anotado: ₡120.000 (31 %)», o `null`. */
  sinComercio: string | null;
};

const veces = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function leerComercios(
  c: ComerciosDelPeriodo,
  fmt: (n: number) => string,
): LecturaDeComercios {
  const mayor = c.comercios[0]?.total ?? 0;
  return {
    filas: c.comercios.map((x) => ({
      clave: x.clave,
      nombre: x.nombre,
      monto: fmt(x.total),
      detalle:
        x.movimientos === 1
          ? "1 movimiento"
          : `${x.movimientos} movimientos · ${fmt(x.ticketPromedio)} cada uno`,
      parte: parteLegible(x.parte),
      // Nunca menos de 2: una barra de 0,4 % no se ve, y el comercio existe.
      barra: mayor > 0 ? Math.max(2, Math.round((x.total / mayor) * 100)) : 0,
    })),
    resto:
      c.resto.comercios > 0
        ? `${veces(c.resto.comercios, "comercio más", "comercios más")}: ${fmt(c.resto.total)}`
        : null,
    sinComercio:
      c.sinComercio.total > 0 && c.total > 0
        ? `Sin comercio anotado: ${fmt(c.sinComercio.total)} (${parteLegible(c.sinComercio.total / c.total)})`
        : null,
  };
}

export type FilaDeAnomalia = {
  clave: string;
  titulo: string;
  monto: string;
  /** La comparación, escrita: contra qué se mide y cuánto se pasó. */
  detalle: string;
  /** La evidencia: los movimientos de esa categoría. */
  href: string;
};

/** «2,4 ×», «1,5 ×», «12 ×»: una cifra decimal hasta 10, entero después. */
function multiplo(v: number): string {
  return `${v >= 10 ? Math.round(v) : (Math.round(v * 10) / 10).toString().replace(".", ",")} ×`;
}

/** «4 dic» a partir de `2026-12-04`, sin pasar por `Date` (la zona del servidor no opina). */
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function diaCorto(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1] ?? ""}`.trim();
}

export function leerAnomalias(
  anomalias: (AnomaliaDeGasto & { categoriaNombre: string })[],
  fmt: (n: number) => string,
  { limite = 4 }: { limite?: number } = {},
): { filas: FilaDeAnomalia[]; mas: number } {
  const filas = anomalias.slice(0, limite).map((a): FilaDeAnomalia => {
    const href = `/transacciones?cat=${encodeURIComponent(a.categoriaId)}`;
    if (a.tipo === "movimiento") {
      return {
        clave: `mov:${a.id}`,
        titulo: a.comercio ?? a.categoriaNombre,
        monto: fmt(a.valor),
        detalle:
          `${diaCorto(a.fecha)} · ${multiplo(a.veces)} lo habitual en ${a.categoriaNombre} ` +
          `(${fmt(a.media)} por movimiento)`,
        href,
      };
    }
    return {
      clave: `cat:${a.categoriaId}`,
      titulo: a.categoriaNombre,
      monto: fmt(a.valor),
      detalle: `Este mes va ${multiplo(a.veces)} su promedio de 3 meses (${fmt(a.promedio)})`,
      href,
    };
  });
  return { filas, mas: Math.max(0, anomalias.length - filas.length) };
}
