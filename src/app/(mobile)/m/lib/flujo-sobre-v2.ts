/**
 * Flujo · Sobre de `/m` v2 — el detalle de un sobre. Todo lo que la pantalla escribe sale de acá;
 * el componente (`flujo-sobre-v2.tsx`) no decide un texto, un trazo ni un color.
 *
 * La pantalla es la del mockup `Flujo-Sobre.dc.html`: lo gastado contra el sobre, «Cómo se fue
 * llenando» (lo acumulado día a día contra el ritmo ideal y el límite), lo inusual y «Dónde más».
 *
 * Nada se decide de nuevo: el presupuesto y lo gastado son los del frasco, lo inusual es lo que ya
 * detecta `detectarAnomaliasDeGasto`, y los comercios son los de `agregarComercios`.
 */

import { puntoEnLienzo, type PuntoExplorable } from "./explorar-v2";
import { ejeDelRitmo } from "./hoy-panel-v2";

/** El lienzo del gráfico del mockup: 318 × 120, con la base en 110 y el límite del sobre en 30. */
export const LIENZO_DEL_SOBRE = {
  ancho: 318,
  alto: 120,
  x0: 6,
  x1: 312,
  base: 110,
  limite: 30,
  techo: 8,
} as const;
/** Cuántos comercios se listan en «Dónde más». */
export const COMERCIOS_DEL_SOBRE = 3;

const DIA_LARGO = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/** «Sábado 13» a partir de `2026-12-13`. */
export function diaLargo(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return `${DIA_LARGO[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]!} ${d}`;
}

/** «el doble de», «el triple de», «4 veces»: cuánto más que lo habitual, listo para una frase. */
export function vecesEnPalabras(veces: number): string {
  const n = Math.round(veces);
  return n <= 2 ? "el doble de" : n === 3 ? "el triple de" : `${n} veces`;
}

export type FlujoSobreV2 = {
  nombre: string;
  /** «Gastado · sobre de ₡70.000». */
  etiqueta: string;
  gastado: number;
  veredicto: { texto: string; tono: "pos" | "neg" | "aviso" | "neutro" };
  /** Se pasó de su presupuesto: el gráfico va en rojo, como en el mockup. */
  pasado: boolean;
  grafico: {
    /** El `d` de lo acumulado, y el del área debajo. */
    linea: string;
    area: string;
    /** Dónde termina lo real (el punto de hoy). */
    punto: { x: number; y: number };
    /** La altura del límite del sobre y el `d` del ritmo ideal; `null` sin presupuesto. */
    limiteY: number | null;
    ideal: string | null;
    descripcion: string;
    eje: { texto: string; hoy: boolean }[];
    /** Cada día del 1 a hoy, para explorarlo con el dedo: «Día 13 · ₡60.500 de ₡70.000». */
    explorar: PuntoExplorable[];
  } | null;
  /** Lo inusual del mes en este sobre, en una frase; `null` si no hubo. */
  inusual: string | null;
  comercios: { clave: string; nombre: string; detalle: string; monto: string }[];
  /** «14 movimientos». */
  movimientos: string;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

export function flujoSobreV2(
  entrada: {
    nombre: string;
    presupuesto: number;
    /** Lo gastado en el sobre según el frasco (el mismo número de la lista de Gastos). */
    gastado: number;
    hoy: number;
    diasDelMes: number;
    /** Los movimientos del mes en este sobre. */
    movimientos: { fecha: string; valor: number }[];
    /** El movimiento más fuera de lo normal del mes en este sobre, si lo hubo. */
    inusual: { fecha: string; valor: number; veces: number; comercio: string | null } | null;
    /** Los comercios del sobre este mes, de mayor a menor. */
    comercios: { clave: string; nombre: string; total: number; movimientos: number }[];
  },
  fmt: (n: number) => string,
): FlujoSobreV2 {
  const e = entrada;
  const { x0, x1, base, limite, techo } = LIENZO_DEL_SOBRE;
  const conPresupuesto = e.presupuesto > 0;
  const pasado = conPresupuesto && e.gastado > e.presupuesto;
  const faltan = Math.max(0, e.diasDelMes - e.hoy);
  const quedan =
    faltan === 0 ? "último día del mes" : faltan === 1 ? "falta 1 día" : `faltan ${faltan} días`;

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  const idealAHoy = conPresupuesto ? (e.presupuesto * e.hoy) / e.diasDelMes : 0;
  const veredicto: FlujoSobreV2["veredicto"] = !conPresupuesto
    ? { texto: "Sin presupuesto para comparar", tono: "neutro" }
    : pasado
      ? { texto: `Pasado por ${fmt(e.gastado - e.presupuesto)} · ${quedan}`, tono: "neg" }
      : {
          texto: `Quedan ${fmt(e.presupuesto - e.gastado)} · ${quedan}`,
          // Por encima del ritmo ideal todavía no se pasó, pero va más rápido que el mes.
          tono: e.gastado > idealAHoy ? "aviso" : "pos",
        };

  // ── Cómo se fue llenando ────────────────────────────────────────────────────────────────
  const porDia = new Map<number, number>();
  for (const m of e.movimientos) {
    const dia = Number(m.fecha.slice(8, 10));
    if (dia >= 1 && dia <= e.hoy && m.valor > 0) porDia.set(dia, (porDia.get(dia) ?? 0) + m.valor);
  }
  let grafico: FlujoSobreV2["grafico"] = null;
  const total = [...porDia.values()].reduce((s, v) => s + v, 0);
  if (total > 0 || conPresupuesto) {
    // El límite del sobre va en `limite` (30). Si lo gastado lo supera, la escala se estira lo
    // justo para que el punto más alto quepa bajo el techo del lienzo.
    const referencia = conPresupuesto ? e.presupuesto : total;
    const maximo = Math.max(referencia, total);
    const altoDeReferencia = Math.min(base - limite, ((base - techo) * referencia) / maximo);
    const x = (dia: number) => r1(x0 + ((x1 - x0) * (dia - 1)) / Math.max(1, e.diasDelMes - 1));
    const y = (valor: number) => r1(base - (altoDeReferencia * valor) / referencia);

    // Un punto por día con gasto, desde el día 1 (en cero) hasta hoy.
    let acumulado = 0;
    const puntos: { x: number; y: number }[] = [{ x: x(1), y: y(porDia.get(1) ?? 0) }];
    acumulado = porDia.get(1) ?? 0;
    let cruzo: number | null = conPresupuesto && acumulado > e.presupuesto ? 1 : null;
    for (let dia = 2; dia <= e.hoy; dia++) {
      const delDia = porDia.get(dia);
      if (!delDia && dia !== e.hoy) continue;
      acumulado += delDia ?? 0;
      if (cruzo === null && conPresupuesto && acumulado > e.presupuesto) cruzo = dia;
      puntos.push({ x: x(dia), y: y(acumulado) });
    }
    const linea = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join("");
    const ultimo = puntos[puntos.length - 1]!;
    const explorar: PuntoExplorable[] = [];
    let llevado = 0;
    for (let dia = 1; dia <= e.hoy; dia++) {
      llevado += porDia.get(dia) ?? 0;
      explorar.push(
        puntoEnLienzo(
          String(dia),
          x(dia),
          y(llevado),
          conPresupuesto
            ? `Día ${dia} · ${fmt(llevado)} de ${fmt(e.presupuesto)}`
            : `Día ${dia} · ${fmt(llevado)}`,
        ),
      );
    }
    grafico = {
      linea,
      area: `${linea}L${ultimo.x} ${base}L${puntos[0]!.x} ${base}Z`,
      punto: ultimo,
      limiteY: conPresupuesto ? y(e.presupuesto) : null,
      ideal: conPresupuesto ? `M${x0} ${base}L${x1} ${y(e.presupuesto)}` : null,
      descripcion: !conPresupuesto
        ? `Gasto acumulado del sobre: lleva ${fmt(total)} al día ${e.hoy}`
        : cruzo !== null
          ? `Gasto acumulado del sobre: cruzó su límite el día ${cruzo}`
          : `Gasto acumulado del sobre: lleva ${fmt(total)} de ${fmt(e.presupuesto)} al día ${e.hoy}`,
      eje: ejeDelRitmo(e.hoy, e.diasDelMes),
      explorar,
    };
  }

  const n = e.movimientos.length;
  return {
    nombre: e.nombre,
    etiqueta: conPresupuesto
      ? `Gastado · sobre de ${fmt(e.presupuesto)}`
      : "Gastado · sin presupuesto",
    gastado: e.gastado,
    veredicto,
    pasado,
    grafico,
    inusual: e.inusual
      ? `${diaLargo(e.inusual.fecha)}: ${
          e.inusual.comercio
            ? `${fmt(e.inusual.valor)} en ${e.inusual.comercio}`
            : `un gasto de ${fmt(e.inusual.valor)}`
        }, ${vecesEnPalabras(e.inusual.veces)} lo habitual en este sobre.`
      : null,
    comercios: e.comercios.slice(0, COMERCIOS_DEL_SOBRE).map((c) => ({
      clave: c.clave,
      nombre: c.nombre,
      detalle: c.movimientos === 1 ? "1 visita" : `${c.movimientos} visitas`,
      monto: fmt(c.total),
    })),
    movimientos: n === 1 ? "1 movimiento" : `${n} movimientos`,
  };
}
