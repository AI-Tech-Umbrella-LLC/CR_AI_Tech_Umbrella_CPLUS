/**
 * Los importes de UNA posición en la moneda en que se lee, para la fila, el selector de «Aportar»
 * y la hoja de «Administrar inversiones». Puro y sin red: lo consumen componentes de cliente.
 *
 * El motor entrega la posición convertida a la moneda principal (`HoldingPerformance`); la fila
 * guardada (`HoldingNativo`) trae lo pagado y el valor manual en la moneda de la posición. El valor
 * se calcula directo de esos datos y nunca a través del rendimiento: con costo cero no hay
 * rendimiento que aplicar y la posición salía en $0.
 *
 * MONEDA: la de `holdingDisplayCurrency` (dólares si cotiza; si no, la registrada), y los importes
 * se CONVIERTEN a ella, igual que en el contexto de la IA (`holdings-context.ts`).
 */
import { posicionCerrada } from "@/lib/finance/posicion-cerrada";
import { formatPercent } from "@/lib/format";
import { holdingDisplayCurrency } from "@/modules/wealth/engine/quote-currency";
import type { HoldingNativo, HoldingPerformance } from "@/modules/wealth/types";

export type ImportesDePosicion = {
  /** Moneda de todos los importes de abajo. */
  moneda: string;
  invertido: number;
  /** Cotizada: cantidad × precio. Manual: su valor manual. Sin ninguno de los dos, lo invertido. */
  valor: number;
  ganancia: number;
  /** Precio de mercado por unidad; `null` si no cotiza o no hay precio. */
  precio: number | null;
  /** Pasa a `moneda` otro importe de la posición (un pago, una compra); `null` si falta la tasa. */
  enSuMoneda: (monto: number, desde: string) => number | null;
};

/** Convierte, o `null` si falta una tasa: jamás un monto sin convertir con otra etiqueta. */
function convertir(
  monto: number,
  desde: string,
  hacia: string,
  tasas: Record<string, number>,
): number | null {
  if (desde === hacia) return monto;
  const d = tasas[desde];
  const h = tasas[hacia];
  return d && h ? (monto / d) * h : null;
}

export function importesDePosicion(
  posicion: HoldingPerformance,
  nativa: HoldingNativo,
  /** Moneda en la que el motor entregó `posicion`. */
  primaria: string,
  tasas: Record<string, number>,
): ImportesDePosicion {
  const registrada = nativa.currency || primaria;
  const moneda = holdingDisplayCurrency(nativa.assetType, registrada);
  const enSuMoneda = (monto: number, desde: string) => convertir(monto, desde, moneda, tasas);

  const conPrecio = posicion.currentPrice != null && !posicion.priceUnavailable;
  const precio = conPrecio ? enSuMoneda(posicion.currentPrice!, primaria) : null;
  const invertido = enSuMoneda(nativa.quantity * nativa.averageCost, registrada);
  // Vendida entera: nada, aunque le haya quedado un valor escrito a mano (igual que en los totales).
  const manual =
    nativa.currentValueManual == null || posicionCerrada(nativa)
      ? invertido
      : enSuMoneda(nativa.currentValueManual, registrada);

  // Falta una tasa: la posición entera queda en la principal, bien etiquetada.
  if (invertido === null || manual === null || (conPrecio && precio === null)) {
    return {
      moneda: primaria,
      invertido: posicion.costBasis,
      valor: posicion.currentValue,
      ganancia: posicion.profitLoss,
      precio: conPrecio ? posicion.currentPrice! : null,
      enSuMoneda: (monto, desde) => convertir(monto, desde, primaria, tasas),
    };
  }

  const valor = precio !== null ? nativa.quantity * precio : manual;
  return { moneda, invertido, valor, ganancia: valor - invertido, precio, enSuMoneda };
}

/**
 * El rendimiento como se lee, con un decimal: su signo y su color. Lo que se lee 0,0 no es ganancia
 * ni pérdida, así que va sin signo y en neutro.
 */
export function rendimientoLegible(pct: number): { clase: "pos" | "neg" | "muted"; texto: string } {
  const texto = formatPercent(Math.abs(pct), 1);
  if (parseFloat(texto) === 0) return { clase: "muted", texto };
  return pct > 0 ? { clase: "pos", texto: `+${texto}` } : { clase: "neg", texto: `−${texto}` };
}
