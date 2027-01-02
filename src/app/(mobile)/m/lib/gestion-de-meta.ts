/**
 * Planes · Metas de `/m` v2: aportarle a una meta, retirarle y corregirla desde su hoja, sin ir a
 * la pantalla de siempre. Puro; arma lo que se les manda a las acciones de siempre
 * (`addGoalContributionAction`, `withdrawGoalAction`, `editGoalAction`).
 *
 * Todo va en la moneda PROPIA de la meta (`currency`), no en la de visualización: la tarjeta
 * muestra importes convertidos, y guardar uno de esos bajo la moneda de la meta lo multiplicaría
 * por el tipo de cambio.
 */
import { parseMonto } from "@/lib/parse-monto";

/** Lo que la hoja necesita de una meta, tal como está guardada. */
export type MetaGestionable = {
  id: string;
  name: string;
  goalType?: string | null;
  kind: "meta" | "sobre";
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  currency: string;
  targetDate?: string | null;
  priority?: "alta" | "media" | "baja" | null;
  recurrence: "ninguna" | "mensual" | "trimestral" | "semestral" | "anual";
  periodAmount?: number | null;
  defaultCategoryId?: string | null;
  policyId?: string | null;
  isEssential?: boolean;
  storedIn?: string | null;
};

type Error = { ok: false; error: string };

const centavos = (n: number) => Math.round(n * 100) / 100;

function monto(texto: string, { ceroVale = false } = {}): number | null {
  const n = parseMonto(texto);
  if (n === undefined || n < 0 || (!ceroVale && n === 0)) return null;
  return centavos(n);
}

function fechaValida(fecha: string, hoyISO: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return "Elegí una fecha válida.";
  const d = new Date(`${fecha}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha)
    return "Elegí una fecha válida.";
  if (fecha > hoyISO) return "La fecha no puede ser futura.";
  return null;
}

/** Aportarle a la meta: crea el gasto vinculado y sube lo ahorrado. */
export function cargaDelAporte(
  meta: MetaGestionable,
  texto: string,
  fecha: string,
  hoyISO: string,
):
  | {
      ok: true;
      carga: { goalId: string; amount: number; contributionDate: string; currency: string };
    }
  | Error {
  const m = monto(texto);
  if (m === null) return { ok: false, error: "Escribí cuánto aportás." };
  const f = fechaValida(fecha, hoyISO);
  if (f) return { ok: false, error: f };
  return {
    ok: true,
    carga: { goalId: meta.id, amount: m, contributionDate: fecha, currency: meta.currency },
  };
}

/** Retirarle a la meta: baja lo ahorrado y devuelve la plata como ingreso vinculado. */
export function cargaDelRetiro(
  meta: MetaGestionable,
  texto: string,
  fecha: string,
  nota: string,
  hoyISO: string,
):
  | { ok: true; carga: { goalId: string; amount: number; withdrawalDate: string; note?: string } }
  | Error {
  const m = monto(texto);
  if (m === null) return { ok: false, error: "Escribí cuánto retirás." };
  if (m > meta.currentAmount)
    return { ok: false, error: "No podés retirar más de lo que tiene ahorrado." };
  const f = fechaValida(fecha, hoyISO);
  if (f) return { ok: false, error: f };
  const n = nota.trim().slice(0, 280);
  return {
    ok: true,
    carga: { goalId: meta.id, amount: m, withdrawalDate: fecha, ...(n ? { note: n } : {}) },
  };
}

/** Lo que la hoja deja corregir de una meta. */
export type CambiosDeMeta = {
  nombre: string;
  objetivo: string;
  aporte: string;
  /** `YYYY-MM-DD` o vacío (sin fecha). */
  fecha: string;
};

export function cambiosIniciales(meta: MetaGestionable): CambiosDeMeta {
  const t = (n: number) => (n > 0 ? String(n).replace(".", ",") : "");
  return {
    nombre: meta.name,
    objetivo: meta.kind === "sobre" ? "" : t(meta.targetAmount),
    aporte: t(meta.monthlyContribution),
    fecha: meta.targetDate ?? "",
  };
}

/**
 * La meta completa para `editGoalAction`, con lo corregido encima. Completa y no solo lo que
 * cambió: la acción reescribe la fila entera, así que todo lo demás (lo ahorrado, la recurrencia,
 * la categoría, la póliza) viaja tal cual estaba, para que corregir el nombre no borre nada.
 */
export function cargaDeLaEdicionDeMeta(meta: MetaGestionable, c: CambiosDeMeta) {
  const nombre = c.nombre.trim();
  if (!nombre) return { ok: false as const, error: "Ponele un nombre." };
  if (nombre.length > 120) return { ok: false as const, error: "El nombre es demasiado largo." };
  const objetivo = meta.kind === "sobre" ? null : monto(c.objetivo, { ceroVale: true });
  if (meta.kind !== "sobre" && objetivo === null)
    return { ok: false as const, error: "Escribí el monto de la meta." };
  const aporte = c.aporte.trim() ? monto(c.aporte, { ceroVale: true }) : 0;
  if (aporte === null) return { ok: false as const, error: "Escribí el aporte mensual." };
  if (c.fecha && !/^\d{4}-\d{2}-\d{2}$/.test(c.fecha))
    return { ok: false as const, error: "Elegí una fecha válida." };
  return {
    ok: true as const,
    carga: {
      name: nombre,
      ...(meta.goalType ? { goalType: meta.goalType } : {}),
      kind: meta.kind,
      targetAmount: objetivo,
      currentAmount: meta.currentAmount,
      monthlyContribution: aporte,
      currency: meta.currency,
      ...(c.fecha ? { targetDate: c.fecha } : {}),
      ...(meta.priority ? { priority: meta.priority } : {}),
      recurrence: meta.recurrence,
      ...(meta.periodAmount != null ? { periodAmount: meta.periodAmount } : {}),
      defaultCategoryId: meta.defaultCategoryId ?? null,
      policyId: meta.policyId ?? null,
      ...(meta.isEssential !== undefined ? { isEssential: meta.isEssential } : {}),
      storedIn: meta.storedIn ?? null,
    },
  };
}

/** ¿Cambió algo? Sin cambios, «Guardar» no hace falta. */
export function metaCambio(meta: MetaGestionable, c: CambiosDeMeta): boolean {
  const i = cambiosIniciales(meta);
  return (
    c.nombre.trim() !== i.nombre ||
    monto(c.objetivo, { ceroVale: true }) !== monto(i.objetivo, { ceroVale: true }) ||
    monto(c.aporte, { ceroVale: true }) !== monto(i.aporte, { ceroVale: true }) ||
    c.fecha !== i.fecha
  );
}
