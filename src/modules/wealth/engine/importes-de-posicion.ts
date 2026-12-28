/**
 * Los importes de UNA posición en su propia moneda, para la fila, el selector de «Aportar» y la
 * hoja de «Administrar inversiones». Puro y sin red: lo consumen componentes de cliente.
 *
 * El motor entrega la posición convertida a la moneda principal (`HoldingPerformance`); la fila
 * guardada (`HoldingNativo`) trae lo pagado y el valor manual en la moneda de la posición. El valor
 * se calcula directo de esos datos y nunca a través del rendimiento: con costo cero no hay
 * rendimiento que aplicar y la posición salía en $0.
 */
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
  const moneda = nativa.currency || primaria;
  const conPrecio = posicion.currentPrice != null && !posicion.priceUnavailable;
  const precio = conPrecio ? convertir(posicion.currentPrice!, primaria, moneda, tasas) : null;

  // Sin tasa para el precio: la posición entera queda en la principal, bien etiquetada.
  if (conPrecio && precio === null) {
    return {
      moneda: primaria,
      invertido: posicion.costBasis,
      valor: posicion.currentValue,
      ganancia: posicion.profitLoss,
      precio: posicion.currentPrice!,
    };
  }

  const invertido = nativa.quantity * nativa.averageCost;
  const valor =
    precio !== null ? nativa.quantity * precio : (nativa.currentValueManual ?? invertido);
  return { moneda, invertido, valor, ganancia: valor - invertido, precio };
}
