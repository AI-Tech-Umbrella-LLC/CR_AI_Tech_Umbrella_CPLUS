/**
 * Precio de cripto con varios proveedores a la vez y un tope TOTAL.
 *
 * Antes iban en serie (CoinGecko 8 s, Binance 3 s por par, Coinbase 3 s): con los tres lentos, una
 * pantalla esperaba 20 s por un precio. Acá la consulta entera cuesta como mucho `TOPE_TOTAL_MS`.
 *
 * CoinGecko y Binance salen juntos y gana el primero que contesta: los dos traen la variación del
 * día. Coinbase no la trae, así que entra solo si los otros dos fallaron o pasaron de
 * `ESPERA_COINBASE_MS`. Al haber ganador, lo que siga en vuelo se corta y se espera a que termine
 * (es inmediato): no quedan promesas sueltas.
 */
import {
  binance,
  coinbase,
  coingecko,
  coingeckoBatch,
  type Limite,
  type Quote,
} from "@/lib/market-data/providers";

export const TOPE_TOTAL_MS = 2500;
export const ESPERA_COINBASE_MS = 1500;
/** Ventaja del lote de CoinGecko antes de pedirle a Binance, símbolo a símbolo, lo que falte. */
export const VENTAJA_LOTE_MS = 1000;

/** Resuelve con el primer valor no nulo; null si todas terminan sin valor. */
function primeroNoNulo<T>(promesas: Promise<T | null>[]): Promise<T | null> {
  return new Promise((resolve) => {
    let faltan = promesas.length;
    if (faltan === 0) resolve(null);
    for (const p of promesas) {
      void p
        .catch(() => null)
        .then((v) => {
          if (v !== null) resolve(v);
          else if (--faltan === 0) resolve(null);
        });
    }
  });
}

/** Espera hasta la hora `cuando`; termina antes si se corta. */
function esperarHasta(cuando: number, corte: AbortSignal): Promise<null> {
  return new Promise((resolve) => {
    const fin = () => {
      clearTimeout(timer);
      corte.removeEventListener("abort", fin);
      resolve(null);
    };
    const timer = setTimeout(fin, Math.max(0, cuando - Date.now()));
    if (corte.aborted) fin();
    else corte.addEventListener("abort", fin, { once: true });
  });
}

/** Consulta `preferidos` a la vez y Coinbase de respaldo desde `coinbaseDesde`. */
async function consultar(
  symbol: string,
  preferidos: ((s: string, l: Limite) => Promise<Quote | null>)[],
  hasta: number,
  coinbaseDesde: number,
  corteExterno?: AbortSignal,
): Promise<Quote | null> {
  const propio = new AbortController();
  const corte = corteExterno ? AbortSignal.any([corteExterno, propio.signal]) : propio.signal;
  const limite = { hasta, corte } satisfies Limite;
  const enVuelo = preferidos.map((p) => p(symbol, limite));
  const respaldo = (async () => {
    const antes = await Promise.race([primeroNoNulo(enVuelo), esperarHasta(coinbaseDesde, corte)]);
    return antes ? null : coinbase(symbol, limite);
  })();
  const todas = [...enVuelo, respaldo];
  const quote = await primeroNoNulo(todas);
  propio.abort();
  await Promise.allSettled(todas);
  return quote;
}

/** Precio de una cripto. `conCoingecko: false` no gasta la cuota mensual de esa llave. */
export function precioCripto(
  symbol: string,
  { conCoingecko = true }: { conCoingecko?: boolean } = {},
): Promise<Quote | null> {
  const ahora = Date.now();
  return consultar(
    symbol,
    conCoingecko ? [coingecko, binance] : [binance],
    ahora + TOPE_TOTAL_MS,
    ahora + ESPERA_COINBASE_MS,
  );
}

/**
 * Precios de varias criptos: UNA llamada a CoinGecko por todas. Lo que no traiga (401, 429, un id
 * que no conoce) o lo que falte pasada su ventaja va por Binance y Coinbase, símbolo a símbolo y en
 * paralelo, sin volver a CoinGecko. Todo dentro del mismo tope total.
 */
export async function preciosCriptoEnLote(symbols: string[]): Promise<Record<string, Quote>> {
  const ahora = Date.now();
  const hasta = ahora + TOPE_TOTAL_MS;
  const control = new AbortController();
  const corte = control.signal;
  const lote = coingeckoBatch(symbols, { hasta, corte }).catch((): Record<string, Quote> => ({}));
  const conVentaja = Promise.race([lote, esperarHasta(ahora + VENTAJA_LOTE_MS, corte)]);

  const rescates: Promise<Quote | null>[] = [];
  const pares = await Promise.all(
    symbols.map(async (s) => {
      const delLote = await conVentaja;
      if (delLote?.[s]) return [s, delLote[s]] as const;
      const rescate = consultar(s, [binance], hasta, ahora + ESPERA_COINBASE_MS, corte);
      rescates.push(rescate);
      const q = await primeroNoNulo([lote.then((r) => r[s] ?? null), rescate]);
      return [s, q] as const;
    }),
  );
  control.abort();
  await Promise.allSettled([lote, ...rescates]);

  const out: Record<string, Quote> = {};
  for (const [s, q] of pares) if (q) out[s] = q;
  return out;
}
