/**
 * «Mis gastos del año» de Planes · Fondos: crear de una vez los fondos de los gastos que llegan una
 * vez al año (marchamo, entrada a clases, Navidad…). Puro: la fecha de hoy llega por parámetro.
 *
 * Cada gasto se vuelve un fondo anual de los que ya existen (`recurrence: "anual"`): el monto es
 * el del período, la fecha es el ÚLTIMO día del mes elegido en su próxima ocurrencia, y el aporte
 * mensual es el monto entre los meses que faltan. El último día y no el primero: el fondo se
 * reinicia en su `targetDate`, y con el primer día pasaría al año siguiente antes de usarlo.
 *
 * Crear el fondo no mueve plata: arranca en cero, sin aporte ni transacción.
 */
import { parseMonto } from "@/lib/parse-monto";

export type PlantillaDeGasto = {
  id: string;
  nombre: string;
  /** El mes propuesto, 1–12; `null` si se elige. */
  mes: number | null;
  /** «Otro»: el nombre lo escribe la persona. */
  libre: boolean;
};

/** Las plantillas, en el orden en que se ofrecen. Sin montos sugeridos. */
export const PLANTILLAS: readonly PlantillaDeGasto[] = [
  { id: "marchamo", nombre: "Marchamo", mes: 12, libre: false },
  { id: "clases", nombre: "Entrada a clases", mes: 2, libre: false },
  { id: "navidad", nombre: "Navidad", mes: 12, libre: false },
  { id: "seguros", nombre: "Seguros", mes: null, libre: false },
  { id: "carro", nombre: "Mantenimiento del carro", mes: null, libre: false },
  { id: "otro", nombre: "Otro", mes: null, libre: true },
];

export const NOMBRES_DE_LOS_MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/** Monedas cuyo aporte se redondea a la unidad; las demás, a dos decimales. */
const SIN_DECIMALES = new Set(["CRC", "COP"]);

export function decimalesDelAporte(moneda: string): 0 | 2 {
  return SIN_DECIMALES.has(moneda.toUpperCase()) ? 0 : 2;
}

const partes = (iso: string) => {
  const [a, m] = iso.split("-").map(Number) as [number, number];
  return { a, m };
};
const dosCifras = (n: number) => String(n).padStart(2, "0");

/**
 * El último día del mes `mes` (1–12) en su próxima ocurrencia vista desde `hoyISO`: este año si
 * todavía no llegó; el año que viene si es el mes en curso o ya pasó.
 */
export function fechaDelGasto(mes: number, hoyISO: string): string {
  const hoy = partes(hoyISO);
  const ano = mes > hoy.m ? hoy.a : hoy.a + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${dosCifras(mes)}-${dosCifras(ultimo)}`;
}

/** Meses de calendario de `hoyISO` a `fechaISO`, como mínimo 1. */
export function mesesQueFaltan(hoyISO: string, fechaISO: string): number {
  const hoy = partes(hoyISO);
  const fecha = partes(fechaISO);
  return Math.max(1, fecha.a * 12 + fecha.m - (hoy.a * 12 + hoy.m));
}

/** El monto entre los meses, redondeado hacia arriba a la unidad (CRC, COP) o al centavo. */
export function aporteMensual(monto: number, meses: number, moneda: string): number {
  const crudo = monto / Math.max(1, meses);
  if (decimalesDelAporte(moneda) === 0) return Math.ceil(Number(crudo.toFixed(6)));
  // `toFixed` limpia el ruido del punto flotante (10 × 100 = 1000.0000000001) antes de subir.
  return Math.ceil(Number((crudo * 100).toFixed(6))) / 100;
}

/** El nombre para comparar: sin mayúsculas, sin tildes y sin espacios de más. */
export function nombreComparable(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** ¿Ya hay un fondo con este nombre? */
export function yaLoTenes(nombre: string, existentes: readonly string[]): boolean {
  const buscado = nombreComparable(nombre);
  return buscado !== "" && existentes.some((e) => nombreComparable(e) === buscado);
}

/** Lo que la persona marcó y escribió en una fila de la hoja. */
export type FilaDeGasto = {
  /** El nombre del fondo: el de la plantilla o, en «Otro», el escrito. */
  nombre: string;
  libre: boolean;
  monto: string;
  mes: number | null;
};

/** Lo que recibe `addGoalAction`: un fondo anual que arranca en cero. */
export type CargaDeFondoAnual = {
  name: string;
  kind: "meta";
  recurrence: "anual";
  targetAmount: number;
  periodAmount: number;
  currentAmount: 0;
  monthlyContribution: number;
  currency: string;
  targetDate: string;
};

export type FilaValidada =
  { ok: true; carga: CargaDeFondoAnual; aporte: number } | { ok: false; error: string };

export function validarFila(fila: FilaDeGasto, hoyISO: string, moneda: string): FilaValidada {
  const nombre = fila.nombre.trim();
  if (fila.libre && nombre === "") return { ok: false, error: "Escribí el nombre del gasto." };
  const quien = nombre || "este gasto";

  const monto = parseMonto(fila.monto);
  if (monto === undefined) return { ok: false, error: `Escribí el monto de ${quien}.` };
  if (!(monto > 0)) {
    return { ok: false, error: `El monto de ${quien} tiene que ser mayor que cero.` };
  }
  if (fila.mes === null || !(fila.mes >= 1 && fila.mes <= 12)) {
    return { ok: false, error: `Elegí el mes de ${quien}.` };
  }

  const montoRedondo = Math.round(monto * 100) / 100;
  const targetDate = fechaDelGasto(fila.mes, hoyISO);
  const aporte = aporteMensual(montoRedondo, mesesQueFaltan(hoyISO, targetDate), moneda);
  return {
    ok: true,
    aporte,
    carga: {
      name: nombre,
      kind: "meta",
      recurrence: "anual",
      targetAmount: montoRedondo,
      periodAmount: montoRedondo,
      currentAmount: 0,
      monthlyContribution: aporte,
      currency: moneda,
      targetDate,
    },
  };
}

/** «Apartá ₡X por mes»: la suma de los aportes de las filas que ya están completas. */
export function totalPorMes(filas: readonly FilaDeGasto[], hoyISO: string, moneda: string): number {
  const suma = filas.reduce((s, f) => {
    const v = validarFila(f, hoyISO, moneda);
    return v.ok ? s + v.aporte : s;
  }, 0);
  return Math.round(suma * 100) / 100;
}
