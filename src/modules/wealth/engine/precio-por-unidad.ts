/**
 * El PRECIO de una unidad (una acción, una moneda), que no se lee como un monto: `formatMoney` va
 * sin decimales y deja «$28» por 28,10 y «$0» por una moneda de quince centavos. Solo para precios
 * por unidad; los totales siguen con `formatMoney`. Puro y client-safe.
 */
import { formatMoney } from "@/lib/format";

/** Decimales desde 1. */
const DECIMALES = 2;
/** Por debajo de 1: cuatro cifras significativas (nunca menos de tres a la vista). */
const CIFRAS = 4;
/** Tope: los decimales con que se guarda un precio de mercado. */
const TOPE = 8;

export function precioPorUnidad(precio: number, moneda: string): string {
  const abs = Math.abs(precio);
  if (!(abs > 0) || abs >= 1) return formatMoney(precio, moneda, DECIMALES);
  const necesarios = Math.min(TOPE, CIFRAS - 1 - Math.floor(Math.log10(abs)));
  // Sin ceros de relleno: 0,15 y no 0,1500.
  const redondeado = Number(abs.toFixed(necesarios));
  let decimales = DECIMALES;
  while (decimales < necesarios && Number(abs.toFixed(decimales)) !== redondeado) decimales += 1;
  return formatMoney(precio, moneda, decimales);
}
