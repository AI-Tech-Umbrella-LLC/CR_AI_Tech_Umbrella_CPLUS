"use server";

/**
 * Comparar el archivo del banco antes de guardar, y agregar solo lo que falta.
 *
 * Las filas llegan del navegador y acá se validan de nuevo. Al agregar se vuelve a comparar: si
 * mientras tanto entró el aviso del banco, si se tocó dos veces o si la página se recargó, lo que
 * ya está no se guarda otra vez.
 */
import { isSupabaseConfigured } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import { importTransactionsAction } from "@/modules/financial-base/api/v2-actions";
import {
  repeticiones,
  type Comparacion,
  type FilaDelArchivo,
} from "@/modules/financial-base/engine/comparar-archivo";
import { csvTxnSchema } from "@/modules/financial-base/schemas";
import { compararConLoRegistrado } from "@/modules/financial-base/services/comparar-archivo-service";

export type ArchivoLeido = { filas: unknown[]; sinEntender: number };
export type RespuestaComparar =
  { ok: true; comparacion: Comparacion } | { ok: false; message: string };
export type RespuestaAgregar =
  | { ok: true; comparacion: Comparacion; agregados: number; sinAgregar: number }
  | { ok: false; message: string };

const TOPE_DE_FILAS = 5000;
const NO_SE_PUDO_COMPARAR =
  "No pudimos comparar el archivo con tus movimientos. No se guardó nada. Revisá la conexión y probá de nuevo.";

/** ¿Existe ese día? «2026-02-31» tiene forma de fecha, y la base rechazaría el archivo entero. */
function fechaReal(iso: string): boolean {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === iso;
}

/** Las filas que valen, y cuántas no. El orden es siempre el mismo: con él se eligen cuáles agregar. */
function validar(archivo: ArchivoLeido): { filas: FilaDelArchivo[]; sinEntender: number } {
  const filas: FilaDelArchivo[] = [];
  let sinEntender = Math.max(0, Math.trunc(Number(archivo?.sinEntender)) || 0);
  for (const cruda of Array.isArray(archivo?.filas) ? archivo.filas : []) {
    const r = csvTxnSchema.safeParse(cruda);
    if (r.success && r.data.currency && fechaReal(r.data.occurredOn)) {
      const { kind, amount, occurredOn, description, currency } = r.data;
      filas.push({ kind, amount, occurredOn, description, currency });
    } else sinEntender++;
  }
  return { filas, sinEntender };
}

/** Lo que impide comparar, dicho a la persona; null si se puede. */
function impedimento(filas: FilaDelArchivo[]): string | null {
  if (!isSupabaseConfigured()) return NO_SE_PUDO_COMPARAR;
  if (filas.length === 0) return "No encontramos movimientos en el archivo.";
  if (filas.length > TOPE_DE_FILAS)
    return "El archivo tiene más de 5.000 movimientos. Subilo en partes, por ejemplo un mes a la vez.";
  return null;
}

function registrarFallo(donde: string, err: unknown): void {
  logger.error(`${donde} fallido`, { message: err instanceof Error ? err.message : "?" });
}

export async function compararArchivoAction(archivo: ArchivoLeido): Promise<RespuestaComparar> {
  const { filas, sinEntender } = validar(archivo);
  const message = impedimento(filas);
  if (message) return { ok: false, message };
  try {
    return { ok: true, comparacion: await compararConLoRegistrado(filas, sinEntender) };
  } catch (err) {
    registrarFallo("compararArchivo", err);
    return { ok: false, message: NO_SE_PUDO_COMPARAR };
  }
}

export async function agregarDelArchivoAction(
  archivo: ArchivoLeido,
  elegidas: number[],
  accountId?: string,
): Promise<RespuestaAgregar> {
  const { filas, sinEntender } = validar(archivo);
  const message = impedimento(filas);
  if (message) return { ok: false, message };
  const pedidas = new Set(Array.isArray(elegidas) ? elegidas : []);
  const sinRegistrar = (c: Comparacion) =>
    [...c.faltantes, ...c.porDecidir].map((f) => f.indice).filter((i) => pedidas.has(i));
  try {
    const antes = await compararConLoRegistrado(filas, sinEntender);
    const agregar = sinRegistrar(antes);
    if (agregar.length === 0) return { ok: true, comparacion: antes, agregados: 0, sinAgregar: 0 };
    const repeticion = repeticiones(filas);
    const { count } = await importTransactionsAction(
      agregar.map((i) => ({ ...filas[i]!, repeticion: repeticion[i]! })),
      accountId,
    );
    const comparacion = await compararConLoRegistrado(filas, sinEntender);
    return {
      ok: true,
      comparacion,
      agregados: count,
      sinAgregar: sinRegistrar(comparacion).length,
    };
  } catch (err) {
    registrarFallo("agregarDelArchivo", err);
    return {
      ok: false,
      message:
        "No pudimos terminar de agregar. Volvé a subir el archivo: te mostramos solo lo que falte.",
    };
  }
}
