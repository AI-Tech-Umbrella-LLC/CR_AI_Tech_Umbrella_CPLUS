/**
 * Precios de cripto para el refresco por minuto: Binance en lote y Coinbase para lo que falte.
 * Sin llaves. NO llama a CoinGecko: su cuota es mensual y la usa el colector por hora.
 *
 * Binance (documentación oficial, rest-api.md y faqs/market_data_only):
 * - `GET /api/v3/ticker/24hr?symbols=["BTCUSDT","ETHUSDT"]` (arreglo JSON, codificado en la URL).
 *   Hasta 100 pares. Peso: 2 con 1 a 20 pares, 40 con 21 a 100. Límite: 6000 por minuto por IP.
 * - Un solo par inexistente hace fallar el lote ENTERO con 400 y código -1121 (medido el
 *   27-dic-2026; la documentación no lo dice). Por eso se pide solo lo que está en el catálogo.
 * - El catálogo sale de `/api/v3/ticker/price?symbolStatus=TRADING` (peso 4, ~1.400 pares).
 * - Un par retirado sigue respondiendo con su último precio, a veces de hace meses: se reconoce
 *   por `closeTime`.
 */
import { isValidPrice } from "@/lib/market-data/validity";
import { isValidSymbol } from "@/lib/market-data/symbol";

const BINANCE = "https://data-api.binance.vision";
const COINBASE = "https://api.coinbase.com";

/** Un par sin operaciones en los últimos 10 minutos está congelado o retirado. */
const PAR_CONGELADO_MS = 10 * 60_000;
const LOTE = 100;
/** Monedas que se le piden a Coinbase, una por una, en una corrida. */
const MAX_COINBASE = 30;
const TIMEOUT_MS = 4000;
/** En orden: el primer par que exista es el que se usa. */
const COTIZADAS_EN = ["USDT", "USDC"] as const;

export type PrecioCripto = {
  symbol: string;
  price: number;
  provider: "binance" | "coinbase";
  changePct?: number;
};

export type ResultadoCripto = {
  precios: PrecioCripto[];
  /** Monedas que nadie cotizó. Su fila guardada no se toca. */
  sinPrecio: string[];
  /** Pares de Binance descartados por viejos. */
  congelados: string[];
  llamadas: { binance: number; coinbase: number };
};

/** Dónde se guarda la lista de pares vigentes entre corridas. */
export interface CatalogoPares {
  leer(traer: () => Promise<string[] | null>): Promise<string[] | null>;
  guardar(pares: string[]): void;
}

type Deps = {
  fetch: typeof fetch;
  catalogo: CatalogoPares;
  ahora: () => number;
};

type Respuesta = { status: number | "red"; body: unknown; retryAfter: number | null };

async function pedir(deps: Deps, url: string): Promise<Respuesta> {
  try {
    const res = await deps.fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const espera = Number(res.headers.get("retry-after"));
    return {
      status: res.status,
      body: await res.json().catch(() => null),
      retryAfter: Number.isFinite(espera) && espera > 0 ? espera : null,
    };
  } catch {
    return { status: "red", body: null, retryAfter: null };
  }
}

/**
 * Hasta cuándo no llamar a Binance. Un 429 obliga a esperar lo que diga `Retry-After`, y insistir
 * termina en un 418 (IP bloqueada de 2 minutos a 3 días). Es por instancia: alcanza para no insistir.
 */
let pausaHasta = 0;

function anotarPausa(deps: Deps, r: Respuesta): void {
  if (r.status !== 429 && r.status !== 418) return;
  pausaHasta = deps.ahora() + (r.retryAfter ?? 120) * 1000;
}

function numero(v: unknown): number | null {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return isValidPrice(n) ? n : null;
}

type Ticker = {
  symbol?: string;
  lastPrice?: string;
  priceChangePercent?: string;
  closeTime?: number;
};

/** Par de Binance → moneda, solo con pares que existen. */
function armarPares(monedas: string[], vigentes: string[]): Map<string, string> {
  const set = new Set(vigentes);
  const out = new Map<string, string>();
  for (const m of monedas) {
    const par = COTIZADAS_EN.map((c) => `${m}${c}`).find((p) => set.has(p));
    if (par) out.set(par, m);
  }
  return out;
}

async function desdeBinance(
  deps: Deps,
  monedas: string[],
): Promise<{ precios: PrecioCripto[]; congelados: string[]; llamadas: number }> {
  let llamadas = 0;
  let precios: PrecioCripto[] = [];
  let congelados: string[] = [];
  const pausado = () => deps.ahora() < pausaHasta;
  if (pausado()) return { precios, congelados, llamadas };

  const traerCatalogo = async (): Promise<string[] | null> => {
    llamadas += 1;
    const r = await pedir(deps, `${BINANCE}/api/v3/ticker/price?symbolStatus=TRADING`);
    anotarPausa(deps, r);
    if (r.status !== 200 || !Array.isArray(r.body)) return null;
    const pares = (r.body as { symbol?: string }[])
      .map((x) => x.symbol ?? "")
      .filter((s) => COTIZADAS_EN.some((c) => s.endsWith(c)));
    return pares.length > 0 ? pares : null;
  };

  const vigentes = await deps.catalogo.leer(traerCatalogo);
  if (!vigentes) return { precios, congelados, llamadas };

  let pares = armarPares(monedas, vigentes);
  let renovado = false;
  let i = 0;
  while (i < pares.size && !pausado()) {
    llamadas += 1;
    const symbols = encodeURIComponent(JSON.stringify([...pares.keys()].slice(i, i + LOTE)));
    const r = await pedir(deps, `${BINANCE}/api/v3/ticker/24hr?symbols=${symbols}`);
    anotarPausa(deps, r);

    // Un par salió de Binance después de guardar el catálogo: se renueva UNA vez y se empieza de
    // nuevo. Sin esto, una moneda retirada dejaría sin precio a todas hasta que venza el catálogo.
    if ((r.body as { code?: number } | null)?.code === -1121 && !renovado) {
      renovado = true;
      const nuevos = await traerCatalogo();
      if (!nuevos) break;
      deps.catalogo.guardar(nuevos);
      pares = armarPares(monedas, nuevos);
      precios = [];
      congelados = [];
      i = 0;
      continue;
    }

    for (const t of r.status === 200 && Array.isArray(r.body) ? (r.body as Ticker[]) : []) {
      const symbol = pares.get(t.symbol ?? "");
      const price = numero(t.lastPrice);
      if (!symbol || price === null) continue;
      if (!t.closeTime || deps.ahora() - t.closeTime > PAR_CONGELADO_MS) {
        congelados.push(symbol);
        continue;
      }
      const cambio = parseFloat(t.priceChangePercent ?? "");
      precios.push({
        symbol,
        price,
        provider: "binance",
        ...(Number.isFinite(cambio) ? { changePct: cambio } : {}),
      });
    }
    i += LOTE;
  }
  return { precios, congelados, llamadas };
}

async function desdeCoinbase(deps: Deps, symbol: string): Promise<PrecioCripto | null> {
  const r = await pedir(deps, `${COINBASE}/v2/prices/${encodeURIComponent(symbol)}-USD/spot`);
  const price = numero((r.body as { data?: { amount?: string } } | null)?.data?.amount);
  return r.status === 200 && price !== null ? { symbol, price, provider: "coinbase" } : null;
}

export async function preciosCriptoRapidos(
  deps: Deps,
  symbols: string[],
): Promise<ResultadoCripto> {
  const monedas = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(isValidSymbol))];
  const b = await desdeBinance(deps, monedas);
  const listos = new Set(b.precios.map((p) => p.symbol));
  const pedidas = monedas.filter((m) => !listos.has(m)).slice(0, MAX_COINBASE);
  const rescatados = (await Promise.all(pedidas.map((m) => desdeCoinbase(deps, m)))).filter(
    (p): p is PrecioCripto => p !== null,
  );
  for (const p of rescatados) listos.add(p.symbol);
  return {
    precios: [...b.precios, ...rescatados],
    sinPrecio: monedas.filter((m) => !listos.has(m)),
    congelados: b.congelados,
    llamadas: { binance: b.llamadas, coinbase: pedidas.length },
  };
}
