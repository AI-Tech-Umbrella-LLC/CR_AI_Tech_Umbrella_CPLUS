/**
 * Flujo · Ingresos de `/m` v2: anotar lo recibido de una fuente y corregir su nombre o su monto
 * esperado desde su renglón, sin ir a la pantalla de siempre. Puro; arma lo que se les manda a
 * `receivePartialIncomeAction` y `updateIncomeSourceAction`.
 *
 * Todo en la moneda PROPIA de la fuente (la línea de presupuesto), no en la de visualización.
 * Corregir viaja con la fuente entera tal cual estaba (tipo, recurrencia, frecuencia, ancla y
 * subcategoría): cambiar el nombre o el monto no mueve su calendario, así que no puede dejar la
 * línea de este mes fuera de fase.
 */
import { parseMonto } from "@/lib/parse-monto";

export type FuenteEditable = {
  /** La línea de presupuesto del mes (budget_items). */
  id: string;
  name: string;
  /** Lo esperado este mes, en la moneda de la fuente. */
  amount: number;
  currency: string;
  periodYear: number;
  periodMonth: number;
  incomeType: "activo" | "pasivo" | "extraordinario";
  recurrent: boolean;
  frequency: string;
  nextDate: string | null;
  categoryId: string | null;
  /** Lo que ya entró este mes, en la moneda de la fuente. */
  recibido: number;
};

const centavos = (n: number) => Math.round(n * 100) / 100;
const texto = (n: number) => (n > 0 ? String(centavos(n)).replace(".", ",") : "");

/** Lo que se ofrece anotar de entrada: lo que falta de lo esperado. */
export function recibidoSugerido(f: FuenteEditable): string {
  return texto(Math.max(0, f.amount - f.recibido));
}

export function cargaDeLoRecibido(
  f: FuenteEditable,
  monto: string,
  fecha: string,
  hoyISO: string,
):
  | { ok: true; carga: { budgetItemId: string; amount: number; date: string } }
  | { ok: false; error: string } {
  const n = parseMonto(monto);
  if (n === undefined || !(n > 0)) return { ok: false, error: "Escribí cuánto recibiste." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: "Elegí una fecha válida." };
  if (fecha > hoyISO) return { ok: false, error: "La fecha no puede ser futura." };
  return { ok: true, carga: { budgetItemId: f.id, amount: centavos(n), date: fecha } };
}

export type CambiosDeFuente = { nombre: string; esperado: string };

export function cambiosIniciales(f: FuenteEditable): CambiosDeFuente {
  return { nombre: f.name, esperado: texto(f.amount) || "0" };
}

export function fuenteCambio(f: FuenteEditable, c: CambiosDeFuente): boolean {
  const n = parseMonto(c.esperado);
  return c.nombre.trim() !== f.name || (n !== undefined && centavos(n) !== f.amount);
}

export function cargaDeLaFuente(f: FuenteEditable, c: CambiosDeFuente) {
  const nombre = c.nombre.trim();
  if (!nombre) return { ok: false as const, error: "Ponele un nombre." };
  if (nombre.length > 120) return { ok: false as const, error: "El nombre es demasiado largo." };
  const n = parseMonto(c.esperado);
  if (n === undefined || n < 0) return { ok: false as const, error: "Escribí el monto esperado." };
  return {
    ok: true as const,
    carga: {
      name: nombre,
      amount: centavos(n),
      currency: f.currency,
      occurredOn: `${f.periodYear}-${String(f.periodMonth).padStart(2, "0")}-01`,
      incomeType: f.incomeType,
      recurrent: f.recurrent,
      frequency: f.frequency,
      nextDate: f.nextDate,
      categoryId: f.categoryId,
    },
  };
}
