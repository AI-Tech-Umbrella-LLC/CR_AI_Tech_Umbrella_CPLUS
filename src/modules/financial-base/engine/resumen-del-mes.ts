/**
 * El resumen del mes de Flujo: ¿entró más de lo que salió?, ¿cuánto va de lo esperado?, ¿cómo
 * vienen los últimos meses? y ¿qué falta pagar? Puro: recibe números y devuelve lo que la pantalla
 * escribe y dibuja.
 *
 * No calcula nada nuevo sobre el dinero: el ingreso real es el de «Ingresos, leídos», el gasto y
 * los compromisos son los de «libre para gastar». Lo único propio es el BALANCE a hoy (entró −
 * salió), que es un hecho del mes y no una promesa: por eso no se llama «ahorro».
 */

export type TonoResumen = "pos" | "neg" | "neutro";

export type EntradaResumenDelMes = {
  ingresoReal: number;
  ingresoEsperado: number;
  gastoAHoy: number;
  presupuestoGasto: number;
  /** Día de hoy dentro del mes (1…n) y días del mes. */
  hoy: number;
  diasDelMes: number;
  /** Meses anteriores CERRADOS, del más viejo al más nuevo. */
  historia: { mes: string; entra: number; sale: number }[];
  /** El mes en curso, `YYYY-MM`. */
  mes: string;
  compromisos: { id: string; nombre: string; pendiente: number }[];
};

export type AvanceDelMes = {
  real: number;
  de: number;
  /** Largo de la barra, 0…100 (se topa en 100: lo que se pasa se dice con palabras). */
  barra: number;
  /** «80 %», o `null` si no hay contra qué medir. */
  porcentaje: string | null;
  excedido: boolean;
};

export type ResumenDelMes = {
  balance: number;
  frase: string;
  tono: TonoResumen;
  ingresos: AvanceDelMes;
  gastos: AvanceDelMes & { /** Dónde cae hoy en la barra, 0…100. */ marcaHoy: number };
  meses: {
    mes: string;
    etiqueta: string;
    /** Altos 0…100 relativos al mayor valor de toda la serie. */
    entra: number;
    sale: number;
    enCurso: boolean;
    detalle: string;
  }[];
  descripcionMeses: string;
  compromisos: { id: string; nombre: string; monto: string }[];
  /** Cuántos compromisos pendientes hay en total, y cuánto suman. */
  totalCompromisos: { cuantos: number; monto: string };
};

/** Cuántos compromisos se listan antes de «y N más». */
export const COMPROMISOS_A_LA_VISTA = 3;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesCorto = (m: string) => MESES[Number(m.slice(5, 7)) - 1] ?? m;

function avance(real: number, de: number): AvanceDelMes {
  const r = Math.max(0, real);
  const tiene = de > 0;
  return {
    real: r,
    de: Math.max(0, de),
    barra: tiene ? Math.min(100, Math.round((r / de) * 100)) : 0,
    porcentaje: tiene ? `${Math.round((r / de) * 100)} %` : null,
    excedido: tiene && r > de,
  };
}

export function leerResumenDelMes(
  e: EntradaResumenDelMes,
  fmt: (n: number) => string,
): ResumenDelMes {
  const balance = Math.round((e.ingresoReal - e.gastoAHoy) * 100) / 100;
  const sinMovimientos = !(e.ingresoReal > 0) && !(e.gastoAHoy > 0);
  const frase = sinMovimientos
    ? "Todavía no hay movimientos este mes."
    : balance > 0
      ? `Entró más de lo que salió: ${fmt(e.ingresoReal)} contra ${fmt(e.gastoAHoy)}.`
      : balance < 0
        ? `Salió más de lo que entró: ${fmt(e.gastoAHoy)} contra ${fmt(e.ingresoReal)}.`
        : "Entró lo mismo que salió.";
  const tono: TonoResumen =
    sinMovimientos || balance === 0 ? "neutro" : balance > 0 ? "pos" : "neg";

  const todos = [
    ...e.historia.map((h) => ({ ...h, enCurso: false })),
    { mes: e.mes, entra: e.ingresoReal, sale: e.gastoAHoy, enCurso: true },
  ];
  const mayor = Math.max(0, ...todos.flatMap((m) => [m.entra, m.sale]));
  const alto = (v: number) => (mayor > 0 && v > 0 ? Math.max(3, Math.round((v / mayor) * 100)) : 0);
  const meses = todos.map((m) => ({
    mes: m.mes,
    etiqueta: mesCorto(m.mes),
    entra: alto(m.entra),
    sale: alto(m.sale),
    enCurso: m.enCurso,
    detalle: `${mesCorto(m.mes)}${m.enCurso ? " (en curso)" : ""}: entró ${fmt(m.entra)}, salió ${fmt(m.sale)}`,
  }));

  const pendientes = e.compromisos
    .filter((c) => c.pendiente > 0)
    .sort((a, b) => b.pendiente - a.pendiente || a.nombre.localeCompare(b.nombre, "es"));

  return {
    balance,
    frase,
    tono,
    ingresos: avance(e.ingresoReal, e.ingresoEsperado),
    gastos: {
      ...avance(e.gastoAHoy, e.presupuestoGasto),
      marcaHoy:
        e.diasDelMes > 0 ? Math.min(100, Math.max(0, Math.round((e.hoy / e.diasDelMes) * 100))) : 0,
    },
    meses,
    descripcionMeses: `Lo que entró y lo que salió por mes. ${meses.map((m) => m.detalle).join("; ")}.`,
    compromisos: pendientes
      .slice(0, COMPROMISOS_A_LA_VISTA)
      .map((c) => ({ id: c.id, nombre: c.nombre, monto: fmt(c.pendiente) })),
    totalCompromisos: {
      cuantos: pendientes.length,
      monto: fmt(pendientes.reduce((s, c) => s + c.pendiente, 0)),
    },
  };
}
