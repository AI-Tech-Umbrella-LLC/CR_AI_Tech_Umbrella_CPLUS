import "server-only";

/**
 * Refresco de los precios guardados, cada minuto, sin depender de GitHub ni de que alguien abra
 * Inversiones. Lo llama /api/market-data/refresco-rapido (cron de Vercel).
 *
 * - Cripto, cada minuto: BTC siempre, más lo que alguien tiene o vigila. Ver cripto-rapida.ts.
 * - Acciones y ETF, cada 5 minutos con el mercado de Nueva York abierto y hasta 20 minutos después del
 *   cierre, por la cadena configurada. Sin esas últimas corridas, el precio más nuevo sería de antes
 *   del cierre hasta que pasara el colector.
 *
 * Solo el precio. Los máximos (ATH y 52 semanas) los sigue trayendo el colector por hora, que queda
 * además como respaldo: acá no se manda ninguna columna de máximos, así que no se pisan.
 */
import { TtlCache, upstashFromEnv, type Entry } from "@/lib/cache/ttl-cache";
import { priceCache, TTL } from "@/lib/market-data/cache";
import { tomarCandado, type RedisCandado } from "@/lib/market-data/candado";
import { collectTargets } from "@/lib/market-data/collector";
import { preciosCriptoRapidos } from "@/lib/market-data/cripto-rapida";
import {
  enVentanaDeCierre,
  mercadoAbierto,
  MINUTOS_DE_MERCADO,
  MINUTOS_VENTANA_CIERRE,
} from "@/lib/market-data/horario-mercado";
import type { Quote } from "@/lib/market-data/providers";
import {
  budgetConfigFromEnv,
  budgetReport,
  buildChain,
  buildStoreRow,
  createBudget,
  fetchWithFallback,
  marketConfigFromEnv,
  type StoreRow,
  type VendorId,
} from "@/lib/market-data/vendors";
import { isValidPrice } from "@/lib/market-data/validity";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type Tipo = "crypto" | "stock" | "etf";
type Objetivo = { symbol: string; marketType: Tipo };

/** Más que el `maxDuration` de la ruta (30 s) y menos que el minuto del cron. */
const CANDADO_MS = 35_000;
/** Topes por etapa: dos lecturas (4 + 4), los precios (12) y la escritura (5) suman 25 s. */
const TOPE_LECTURA_MS = 4_000;
const TOPE_PRECIOS_MS = 12_000;
const TOPE_ESCRITURA_MS = 5_000;

const CADA_MIN_ACCIONES = 5;
const CORRIDAS_ACCIONES_DIA = Math.ceil(
  (MINUTOS_DE_MERCADO + MINUTOS_VENTANA_CIERRE) / CADA_MIN_ACCIONES,
);
/**
 * Acciones y ETF por corrida. Finnhub gratis da 60 llamadas por minuto y cobra una por símbolo: se
 * usa la mitad y la otra queda para el camino en vivo y el colector. Si hay más, se refrescan
 * primero las más viejas y el resto entra en las corridas siguientes.
 */
export const MAX_ACCIONES_POR_CORRIDA = 30;

/** Ver `esDudoso`. */
const REFERENCIA_MAX_MS = 24 * 60 * 60_000;
const SALTO_MAX = 1.5;

interface RedisRefresco extends RedisCandado {
  mset(kv: Record<string, unknown>): Promise<unknown>;
}

type Deps = {
  fetch: typeof fetch;
  ahora: () => number;
  redis: RedisRefresco | null;
};

type ResumenTipo = {
  pedidos: number;
  escritos: number;
  /** Cuántos precios puso cada fuente. */
  fuentes: Record<string, number>;
  /** Llamadas (cripto) o créditos (acciones) por servicio. */
  llamadas: Record<string, number>;
  sinPrecio: string[];
};

export type ResumenRefresco =
  | { omitido: "en-curso" }
  | {
      ms: number;
      cripto: ResumenTipo & { congelados: string[]; dudosos: string[] };
      acciones:
        | { omitido: "mercado-cerrado" | "no-toca" | "sin-objetivos" | "sin-presupuesto" }
        | (ResumenTipo & { esperan: number });
    };

type FilaGuardada = {
  symbol: string;
  asset_type: string;
  price: number;
  provider: string | null;
  fetched_at: string;
};

const clave = (symbol: string, tipo: string) => `${symbol}|${tipo}`;

function contar(fuentes: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of fuentes) out[f] = (out[f] ?? 0) + 1;
  return out;
}

/** El valor de `p`, o `respaldo` si falla o tarda más de `ms`. */
async function conTope<T>(p: Promise<T>, ms: number, respaldo: T, etapa: string): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const vencido = new Promise<never>((_, reject) => {
    reloj = setTimeout(() => reject(new Error("tiempo agotado")), ms);
  });
  try {
    return await Promise.race([p, vencido]);
  } catch (err) {
    logger.warn("market-data.refresco-rapido: etapa incompleta", {
      etapa,
      message: err instanceof Error ? err.message : "?",
    });
    return respaldo;
  } finally {
    clearTimeout(reloj);
  }
}

async function leerGuardados(symbols: string[]): Promise<Map<string, FilaGuardada>> {
  const { data, error } = await createServiceRoleClient()
    .from("market_price_cache")
    .select("symbol, asset_type, price, provider, fetched_at")
    .in("symbol", symbols);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((f) => [clave(f.symbol, f.asset_type), f]));
}

/**
 * ¿El precio nuevo contradice a CoinGecko? Binance y Coinbase se buscan por ticker, y dos monedas
 * distintas pueden compartirlo; CoinGecko se busca por id. Si la fila guardada es de CoinGecko, tiene
 * menos de 24 h y el precio nuevo es más de 1,5 veces mayor o menor, no se escribe: es más probable
 * que sea otra moneda. Si fue un movimiento real, el colector lo confirma en su próxima corrida.
 */
function esDudoso(price: number, guardada: FilaGuardada | undefined, ahora: number): boolean {
  if (guardada?.provider !== "coingecko") return false;
  const ref = Number(guardada.price);
  if (!isValidPrice(ref)) return false;
  if (ahora - Date.parse(guardada.fetched_at) > REFERENCIA_MAX_MS) return false;
  return Math.max(price / ref, ref / price) > SALTO_MAX;
}

type Escritura = { fila: StoreRow; quote: Quote };

const CLAVE_BTC = "fx:btc-usd";

/**
 * Guarda en `market_price_cache` (un solo upsert) y en el caché compartido, con las claves que lee
 * la app. En Upstash va un `MSET`: es UN comando sin importar cuántos símbolos haya, y Upstash cobra
 * por comando. El vencimiento viaja dentro de la entrada, que es el que `TtlCache` revisa al leer.
 */
async function escribir(escrituras: Escritura[], deps: Deps): Promise<number> {
  if (escrituras.length === 0) return 0;
  const { error } = await createServiceRoleClient()
    .from("market_price_cache")
    .upsert(
      escrituras.map((e) => e.fila),
      { onConflict: "symbol,asset_type" },
    );
  if (error) throw new Error(error.message);

  const lote: Record<string, Entry<unknown>> = {};
  const alCache = (nombre: string, valor: unknown, ttl: number) => {
    if (!deps.redis) priceCache.set(nombre, valor, ttl);
    else
      lote[`cache:market-data:${nombre}`] = { value: valor, expiresAt: deps.ahora() + ttl * 1000 };
  };
  for (const { fila, quote } of escrituras) {
    alCache(`price:${fila.asset_type}:${fila.symbol}`, quote, TTL[fila.asset_type as Tipo]);
    // El BTC que convierte montos tiene su propia clave, con la hora del precio en ms (la lee
    // precio-guardado.ts). Sale de la misma cotización que el que valora inversiones.
    if (fila.symbol === "BTC" && fila.asset_type === "crypto")
      alCache(CLAVE_BTC, { price: fila.price, asOf: Date.parse(fila.fetched_at) }, TTL.crypto);
  }
  try {
    await deps.redis?.mset(lote);
  } catch (err) {
    // La base ya tiene el precio: se avisa y la corrida cuenta como escrita.
    logger.warn("market-data.refresco-rapido: el caché compartido falló", {
      message: err instanceof Error ? err.message : "?",
    });
  }
  return escrituras.length;
}

/** Catálogo de pares de Binance: un día en memoria y en Upstash. */
const catalogo = new TtlCache("binance", 1);
const CATALOGO_TTL_S = 24 * 60 * 60;

async function refrescarCripto(
  symbols: string[],
  guardados: Map<string, FilaGuardada>,
  deps: Deps,
) {
  const r = await preciosCriptoRapidos(
    {
      fetch: deps.fetch,
      ahora: deps.ahora,
      catalogo: {
        leer: (traer) => catalogo.getOrFetch("pares", CATALOGO_TTL_S, traer),
        guardar: (pares) => catalogo.set("pares", pares, CATALOGO_TTL_S),
      },
    },
    symbols,
  );
  const ahora = deps.ahora();
  const dudosos = r.precios.filter((p) =>
    esDudoso(p.price, guardados.get(clave(p.symbol, "crypto")), ahora),
  );
  const buenos = r.precios.filter((p) => !dudosos.includes(p));
  const escrituras = buenos.map(({ symbol, ...p }): Escritura => ({
    fila: {
      symbol,
      asset_type: "crypto",
      price: p.price,
      currency: "USD",
      provider: p.provider,
      fetched_at: new Date(ahora).toISOString(),
      ttl_seconds: TTL.crypto,
    },
    quote: { ...p, currency: "USD" },
  }));
  return {
    pedidos: symbols.length,
    escritos: await conTope(escribir(escrituras, deps), TOPE_ESCRITURA_MS, 0, "guardar cripto"),
    fuentes: contar(buenos.map((p) => p.provider)),
    llamadas: r.llamadas,
    sinPrecio: r.sinPrecio,
    congelados: r.congelados,
    dudosos: dudosos.map((p) => p.symbol),
  };
}

/**
 * Proveedores de la cadena que caben en el refresco de cada 5 minutos con `n` símbolos.
 *
 * Con un tope diario declarado (`MARKET_BUDGET_DAILY_*`), se proyecta el día y se saca al que pase
 * el umbral. Twelve Data cobra un crédito por símbolo y su plan gratis es diario: sin tope declarado
 * no se usa acá, porque agotarlo dejaría también al colector por hora sin precios.
 */
export function proveedoresQueCaben(
  chain: VendorId[],
  n: number,
  env: Record<string, string | undefined>,
): VendorId[] {
  const cfg = budgetConfigFromEnv({ ...env, MARKET_RUNS_PER_DAY: String(CORRIDAS_ACCIONES_DIA) });
  const gasto = Object.fromEntries(chain.map((id) => [id, id === "massive" ? 1 : n]));
  return budgetReport(gasto, cfg)
    .filter((l) => l.nivel === "ok" || (l.nivel === "sin-tope" && l.vendor !== "twelvedata"))
    .map((l) => l.vendor as VendorId);
}

async function refrescarAcciones(
  objetivos: Objetivo[],
  guardados: Map<string, FilaGuardada>,
  deps: Deps,
) {
  const tipos = new Map<string, Set<Tipo>>();
  for (const o of objetivos)
    tipos.set(o.symbol, (tipos.get(o.symbol) ?? new Set<Tipo>()).add(o.marketType));

  const guardadoEn = (s: string) =>
    Math.min(
      ...[...(tipos.get(s) ?? [])].map(
        (t) => Date.parse(guardados.get(clave(s, t))?.fetched_at ?? "") || 0,
      ),
    );
  const enTurno = [...tipos.keys()]
    .sort((a, b) => guardadoEn(a) - guardadoEn(b))
    .slice(0, MAX_ACCIONES_POR_CORRIDA);

  const warn = (msg: string) => logger.warn("market-data.vendor", { msg });
  const cfg = marketConfigFromEnv(getServerEnv(), warn);
  const stock = proveedoresQueCaben(cfg.chains.stock, enTurno.length, process.env);
  if (stock.length === 0) return { omitido: "sin-presupuesto" as const };

  const budget = createBudget();
  const r = await fetchWithFallback(
    buildChain(
      "stock",
      { ...cfg, chains: { ...cfg.chains, stock } },
      { fetch: deps.fetch, charge: budget.charge, warn },
    ),
    enTurno,
    "quotes",
    warn,
  );

  const escrituras: Escritura[] = [];
  const ahora = new Date(deps.ahora());
  for (const row of Object.values(r.rows)) {
    for (const tipo of tipos.get(row.symbol) ?? []) {
      // Sin máximos: `quotes` no los pide, y Twelve Data los trae igual pero sin fecha.
      const fila = buildStoreRow({ ...row, high: null }, tipo, ahora);
      if (!fila) continue;
      const { price, currency, provider } = fila;
      const cambio = row.changePct === undefined ? {} : { changePct: row.changePct };
      escrituras.push({ fila, quote: { price, currency, provider, ...cambio } });
    }
  }
  return {
    pedidos: enTurno.length,
    escritos: await conTope(escribir(escrituras, deps), TOPE_ESCRITURA_MS, 0, "guardar acciones"),
    fuentes: contar(Object.values(r.rows).map((x) => x.provider)),
    llamadas: budget.snapshot(),
    sinPrecio: r.sinPrecio,
    esperan: tipos.size - enTurno.length,
  };
}

function motivoSinAcciones(objetivos: Objetivo[], ahora: number) {
  if (!mercadoAbierto(ahora) && !enVentanaDeCierre(ahora)) return "mercado-cerrado" as const;
  if (new Date(ahora).getUTCMinutes() % CADA_MIN_ACCIONES !== 0) return "no-toca" as const;
  return objetivos.length === 0 ? ("sin-objetivos" as const) : null;
}

export async function refrescarPrecios(parcial: Partial<Deps> = {}): Promise<ResumenRefresco> {
  const ahora = parcial.ahora ?? Date.now;
  const redis = parcial.redis === undefined ? upstashFromEnv() : parcial.redis;
  const pedir = parcial.fetch ?? fetch;
  const inicio = ahora();

  if (!(await tomarCandado("refresco-rapido", CANDADO_MS, redis, inicio))) {
    logger.info("market-data.refresco-rapido", { omitido: "en-curso" });
    return { omitido: "en-curso" };
  }

  // Sin la lista (base lenta o caída) BTC se pide igual.
  const objetivos = await conTope<Objetivo[]>(collectTargets(), TOPE_LECTURA_MS, [], "objetivos");
  const deCripto = objetivos.filter((o) => o.marketType === "crypto").map((o) => o.symbol);
  const cripto = [...new Set(["BTC", ...deCripto])];
  const acciones = objetivos.filter((o) => o.marketType !== "crypto");
  const omitido = motivoSinAcciones(acciones, inicio);

  const guardados = await conTope(
    leerGuardados([...cripto, ...(omitido ? [] : acciones.map((a) => a.symbol))]),
    TOPE_LECTURA_MS,
    new Map<string, FilaGuardada>(),
    "guardados",
  );

  // Un tope para TODAS las llamadas de la corrida: al vencer, las que falten fallan al instante y se
  // guarda lo que ya respondió.
  const tope = AbortSignal.timeout(TOPE_PRECIOS_MS);
  const deps: Deps = {
    ahora,
    redis,
    fetch: (input, init) =>
      pedir(input, {
        ...init,
        cache: "no-store",
        signal: init?.signal ? AbortSignal.any([init.signal, tope]) : tope,
      }),
  };
  const [resCripto, resAcciones] = await Promise.all([
    refrescarCripto(cripto, guardados, deps),
    omitido ? { omitido } : refrescarAcciones(acciones, guardados, deps),
  ]);

  const resumen = { ms: ahora() - inicio, cripto: resCripto, acciones: resAcciones };
  if (resCripto.escritos > 0) logger.info("market-data.refresco-rapido", resumen);
  else logger.error("market-data.refresco-rapido: no se guardó ninguna cripto", resumen);
  return resumen;
}
