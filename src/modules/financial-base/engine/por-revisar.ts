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

/** La ayuda de la bandeja: cierta para lo que llega por Apple Pay y por el correo del banco. */
export const AYUDA_POR_REVISAR =
  "Son pagos que llegaron solos, por Apple Pay o por los correos de tu banco. Todavía no suman en tus gastos: elegí el sobre y confirmalos.";

/** Lo que se agrega al aviso de un lote cuando algo falló. */
export function losQueSiguen(fallidas: number): string {
  if (fallidas === 0) return "";
  return fallidas === 1
    ? ". Uno no se pudo y sigue acá"
    : `. ${fallidas} no se pudieron y siguen acá`;
}

type Resultado = { ok: boolean };
type ResultadoDeLote = { hechas: number; fallidas: number };

/**
 * Registra una selección con las acciones de siempre. El lote no lleva sobre, así que los pagos a
 * los que ya se les eligió uno van de a uno, con el suyo; el resto, en el lote. `hechos` trae solo
 * los que se sabe que quedaron: del lote, todos o ninguno, porque no dice cuáles fallaron.
 */
export async function registrarSeleccion<O>(
  ids: string[],
  conSobre: (id: string) => O | undefined,
  confirmar: (id: string, datos: O) => Promise<Resultado>,
  enLote: (ids: string[]) => Promise<ResultadoDeLote>,
): Promise<ResultadoDeLote & { hechos: string[] }> {
  const hechos: string[] = [];
  const sinSobre: string[] = [];
  let hechas = 0;
  let fallidas = 0;
  for (const id of ids) {
    const datos = conSobre(id);
    if (datos === undefined) {
      sinSobre.push(id);
      continue;
    }
    // Uno que se corta no esconde a los que ya quedaron: cuenta como fallido y se sigue.
    const r = await confirmar(id, datos).catch(() => ({ ok: false }));
    if (r.ok) {
      hechas += 1;
      hechos.push(id);
    } else fallidas += 1;
  }
  if (sinSobre.length > 0) {
    const r = await enLote(sinSobre).catch(() => ({ hechas: 0, fallidas: sinSobre.length }));
    hechas += r.hechas;
    fallidas += r.fallidas;
    if (r.fallidas === 0 && r.hechas === sinSobre.length) hechos.push(...sinSobre);
  }
  return { hechas, fallidas, hechos };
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
