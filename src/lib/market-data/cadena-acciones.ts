/**
 * Precio de una acción o ETF: proveedores en serie con un tope TOTAL.
 *
 * Van de a uno porque tienen cuota (Finnhub gratis, 60 llamadas por minuto; AlphaVantage, muy pocas
 * por día): el siguiente se llama solo si el anterior no dio precio. Cada eslabón tiene además su
 * parte del tope, para que uno colgado no deje sin turno a los que siguen.
 */
import {
  alphaVantage,
  configuredStockQuote,
  yahoo,
  type Limite,
  type Quote,
} from "@/lib/market-data/providers";

export const TOPE_ACCIONES_MS = 4000;

const ESLABONES: { pedir: (s: string, l: Limite) => Promise<Quote | null>; topeMs: number }[] = [
  { pedir: configuredStockQuote, topeMs: 2000 },
  { pedir: alphaVantage, topeMs: 1000 },
  { pedir: yahoo, topeMs: TOPE_ACCIONES_MS }, // lo que quede
];

export async function precioAccion(symbol: string): Promise<Quote | null> {
  const hasta = Date.now() + TOPE_ACCIONES_MS;
  for (const { pedir, topeMs } of ESLABONES) {
    const q = await pedir(symbol, { hasta: Math.min(hasta, Date.now() + topeMs) });
    if (q) return q;
  }
  return null;
}
