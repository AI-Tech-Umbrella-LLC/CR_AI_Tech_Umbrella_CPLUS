/**
 * La hoja de un movimiento en Flujo · Transacciones de `/m` v2: de lo que la persona corrigió a lo
 * que se le manda a `editTransactionAction`. Puro; aparte del motor de la pantalla porque lee el
 * monto con la única regla del repositorio (`parseMonto`).
 */
import { parseMonto } from "@/lib/parse-monto";

import type { EdicionDeMovimiento } from "./flujo-transacciones-v2";

/** Los orígenes que la acción de editar acepta; cualquier otro se guarda como `manual`. */
const ORIGENES = [
  "manual",
  "scanned",
  "imported",
  "recurring",
  "ai_assisted",
  "apple_wallet",
] as const;
type Origen = (typeof ORIGENES)[number];

/** Lo que la persona escribió en la hoja de edición, tal cual (el monto como texto). */
export type CambiosDeMovimiento = {
  monto: string;
  fecha: string;
  comercio: string;
  nota: string;
  cuentaId: string | null;
};

/**
 * El monto escrito en la hoja, con la única regla del repositorio (`parseMonto`: la coma decimal
 * de Costa Rica, el punto de miles). `null` si no queda un número mayor a cero.
 */
export function montoEscrito(texto: string): number | null {
  const n = parseMonto(texto);
  return n !== undefined && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** YYYY-MM-DD de un día que existe. */
function esFecha(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

/**
 * Lo que se le manda a `editTransactionAction` desde la hoja: lo que estaba guardado, con lo que
 * la persona corrigió. Conserva el sobre, la moneda y el origen; queda confirmado. Devuelve el
 * error a mostrar si algo no se puede guardar.
 */
export function cargaDeLaEdicion(
  e: EdicionDeMovimiento,
  cambios: CambiosDeMovimiento,
):
  | {
      ok: true;
      carga: {
        kind: "gasto" | "ingreso";
        amount: number;
        currency: string;
        occurredOn: string;
        categoryId: string | null;
        accountId: string | null;
        merchantOrSource: string;
        description: string;
        status: "confirmed";
        origin: Origen;
      };
    }
  | { ok: false; error: string } {
  const monto = montoEscrito(cambios.monto);
  if (monto === null) return { ok: false, error: "Escribí un monto mayor a cero." };
  if (!esFecha(cambios.fecha)) return { ok: false, error: "Elegí una fecha válida." };
  const comercio = cambios.comercio.trim();
  const nota = cambios.nota.trim();
  if (comercio.length > 160) return { ok: false, error: "El comercio es demasiado largo." };
  if (nota.length > 280) return { ok: false, error: "La nota es demasiado larga." };
  return {
    ok: true,
    carga: {
      kind: e.tipo,
      amount: monto,
      currency: e.moneda,
      occurredOn: cambios.fecha,
      categoryId: e.sobreId,
      accountId: cambios.cuentaId,
      merchantOrSource: comercio,
      description: nota,
      status: "confirmed",
      origin: (ORIGENES as readonly string[]).includes(e.origen) ? (e.origen as Origen) : "manual",
    },
  };
}

/** ¿La persona cambió algo? Sin cambios, «Guardar» no hace falta. */
export function huboCambios(e: EdicionDeMovimiento, cambios: CambiosDeMovimiento): boolean {
  return (
    montoEscrito(cambios.monto) !== e.monto ||
    cambios.fecha !== e.fecha ||
    cambios.comercio.trim() !== e.comercio ||
    cambios.nota.trim() !== e.nota ||
    cambios.cuentaId !== e.cuentaId
  );
}
