import "server-only";

import { createHash } from "node:crypto";

import { claveDeFila, type FilaDelArchivo } from "@/modules/financial-base/engine/comparar-archivo";

/**
 * El id con el que se guarda una fila de un archivo del banco. Sale de la cuenta (el hogar o la
 * persona), del contenido de la fila y de cuántas iguales vienen antes en el archivo: la misma
 * fila da siempre el mismo id, y dos cargos iguales del mismo día dan dos distintos. La clave
 * primaria hace el resto, sin columna ni migración nuevas.
 */
export function idDeFila(
  cuenta: string,
  fila: Omit<FilaDelArchivo, "currency"> & { currency?: string },
  repeticion: number,
  monedaPrincipal: string,
): string {
  const clave = claveDeFila({ ...fila, currency: fila.currency ?? monedaPrincipal });
  const h = createHash("sha256").update(`${cuenta}|${clave}|${repeticion}`).digest("hex");
  // Formato UUID versión 8 (contenido propio), variante RFC 9562.
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
