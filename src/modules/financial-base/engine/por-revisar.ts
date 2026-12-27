/**
 * Lo que comparten las dos bandejas «Por revisar» (web y /m). Puro.
 */

import { formatMoney } from "@/lib/format";

/** El importe que se va a registrar, sin redondear: con céntimos solo si los trae. */
export function importeExacto(monto: number, moneda: string): string {
  return formatMoney(monto, moneda, Number.isInteger(monto) ? 0 : 2);
}

/**
 * Desde cuántos pagos se ofrecen las fechas y la selección múltiple. Son para cargar de una vez un
 * historial largo. Con cuatro o menos la lista entera entra casi en una pantalla de teléfono y cada
 * pago se resuelve con dos toques: ahí las casillas y los filtros estorban más de lo que ayudan.
 */
export const MINIMO_PARA_LOTE = 5;

export function ofreceLote(cuantos: number): boolean {
  return cuantos >= MINIMO_PARA_LOTE;
}

/** La ayuda de la bandeja: cierta para lo que llega desde el teléfono (Apple Pay, una
 *  notificación) y por el correo del banco. */
export const AYUDA_POR_REVISAR =
  "Son pagos que llegaron solos, desde tu teléfono o por los correos de tu banco. Todavía no suman en tus gastos: elegí el sobre y confirmalos.";

/** Lo que se agrega al aviso de un lote cuando algo falló. */
export function losQueSiguen(fallidas: number): string {
  if (fallidas === 0) return "";
  return fallidas === 1
    ? ". Uno no se pudo y sigue acá"
    : `. ${fallidas} no se pudieron y siguen acá`;
}

export type ResultadoDeLote = {
  hechas: number;
  fallidas: number;
  /** Las que siguen en la bandeja: fallaron, o hay que preguntar si son el mismo pago. */
  pendientes?: string[];
  message?: string;
};

/**
 * Registra una selección, cada pago con el sobre que ya se le eligió. Va todo en un solo pedido: el
 * mismo pago puede estar dos veces en la bandeja (Apple Pay y el aviso del banco), y el servidor
 * solo lo nota si los ve juntos.
 */
export async function registrarSeleccion<O>(
  ids: string[],
  conSobre: (id: string) => O | undefined,
  enLote: (ids: string[], sobres: Record<string, O>) => Promise<ResultadoDeLote>,
): Promise<ResultadoDeLote> {
  const sobres: Record<string, O> = {};
  for (const id of ids) {
    const datos = conSobre(id);
    if (datos !== undefined) sobres[id] = datos;
  }
  return enLote(ids, sobres);
}

/** Los que se sabe que salieron de la bandeja. Si algo falló y no se sabe qué, ninguno. */
export function losQueSalieron(ids: string[], r: ResultadoDeLote): string[] {
  if (r.pendientes) return ids.filter((id) => !r.pendientes!.includes(id));
  return r.fallidas === 0 ? ids : [];
}

type Fechado = {
  merchant: string | null;
  occurredOn: string;
  currency: string;
  creado?: string;
};

/** El pago más reciente de las dos listas: por fecha y, el mismo día, por cuándo entró. */
export function elMasReciente(pagos: {
  proposals: readonly (Fechado & { amount: number; kind: "gasto" | "ingreso" })[];
  sinMonto: readonly Fechado[];
}): (Fechado & { amount: number | null; kind: "gasto" | "ingreso" }) | null {
  const todos = [
    ...pagos.proposals,
    ...pagos.sinMonto.map((p) => ({ ...p, amount: null, kind: "gasto" as const })),
  ];
  const clave = (p: Fechado) => `${p.occurredOn}|${p.creado ?? ""}`;
  return todos.reduce<(typeof todos)[number] | null>(
    (mejor, p) => (mejor && clave(mejor) >= clave(p) ? mejor : p),
    null,
  );
}
