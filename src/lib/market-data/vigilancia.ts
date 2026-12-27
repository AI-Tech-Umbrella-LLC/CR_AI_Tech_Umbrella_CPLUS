import "server-only";

/**
 * Vigilancia de los precios guardados: que alguien se entere cuando envejecen. La llama
 * /api/market-data/salud (cron de Vercel, cada 5 minutos).
 *
 * Dos frentes, cada uno con su incidente:
 * - Cripto: BTC con más de 10 minutos, o más de la mitad de las demás monedas con más de 30.
 * - Acciones y ETF: más de la mitad con más de 30 minutos, solo con el mercado abierto.
 *
 * Se mira la mayoría y no «alguna» porque un símbolo que ningún proveedor cotiza dejaría el incidente
 * abierto para siempre. Los símbolos viejos sueltos se cuentan igual en el resumen.
 */
import { upstashFromEnv, type RedisLike } from "@/lib/cache/ttl-cache";
import { sendEmail } from "@/lib/email/send";
import { getServerEnv } from "@/lib/env";
import { formateadorFecha } from "@/lib/format";
import { logger } from "@/lib/logger";
import { tomarCandado, type RedisCandado } from "@/lib/market-data/candado";
import { collectTargets } from "@/lib/market-data/collector";
import { resumirFrescura } from "@/lib/market-data/freshness";
import { mercadoAbierto } from "@/lib/market-data/horario-mercado";

/** Mensajes fijos: lo que se busca en Vercel → Logs. */
export const LOG_VIEJOS = "PRECIOS_VIEJOS";
export const LOG_RECUPERADOS = "PRECIOS_RECUPERADOS";

const MINUTO = 60_000;
const MAX_BTC_MIN = 10;
const MAX_GENERAL_MIN = 30;

export type Frente = "cripto" | "acciones";
const NOMBRE: Record<Frente, string> = { cripto: "cripto", acciones: "acciones y ETF" };

/**
 * Minutos seguidos al día para dar por cerrado un incidente. Es más que lo que dura «fresco» un
 * precio que solo trae el colector por hora: sin esto, con el refresco por minuto caído, habría una
 * caída y una recuperación (dos correos) cada hora.
 */
const ESTABLE_MIN: Record<Frente, number> = { cripto: 15, acciones: 35 };

export type EstadoFrente = {
  /** `sin-evaluar`: mercado cerrado o recién abierto, o no hay símbolos. No abre ni cierra nada. */
  estado: "al-dia" | "viejo" | "sin-evaluar";
  /** Minutos del precio más reciente del frente (en cripto, los de BTC). null = no hay ninguno. */
  minutos: number | null;
  viejos: number;
  total: number;
};
export type Salud = Record<Frente, EstadoFrente>;

type FilaPrecio = { symbol: string; asset_type: string; fetched_at: string };
type Objetivo = { symbol: string; marketType: "stock" | "etf" | "crypto" };

const TIPO_HOLDING = { crypto: "cripto", stock: "accion", etf: "etf" } as const;

/** Puro: de las filas guardadas al estado de cada frente. */
export function evaluarSalud(args: {
  filas: FilaPrecio[];
  objetivos: Objetivo[];
  ahora: number;
}): Salud {
  const { filas, objetivos, ahora } = args;
  const resumir = (lista: Objetivo[], maxMin: number) => {
    const r = resumirFrescura({
      filas,
      cotizadas: lista.map((o) => ({ symbol: o.symbol, assetType: TIPO_HOLDING[o.marketType] })),
      ahora,
      umbralHoras: maxMin / 60,
    });
    return {
      minutos: r.horasDesdeUltimoPrecio === null ? null : Math.round(r.horasDesdeUltimoPrecio * 60),
      viejos: r.posicionesSinPrecioFresco,
      total: r.posicionesCotizadas,
    };
  };
  const mayoria = (r: { viejos: number; total: number }) => r.viejos * 2 > r.total;

  const btc = resumir([{ symbol: "BTC", marketType: "crypto" }], MAX_BTC_MIN);
  const demas = resumir(
    objetivos.filter((o) => o.marketType === "crypto" && o.symbol !== "BTC"),
    MAX_GENERAL_MIN,
  );
  const acciones = resumir(
    objetivos.filter((o) => o.marketType !== "crypto"),
    MAX_GENERAL_MIN,
  );
  // A la apertura el último precio es de horas antes, y no es una falla: se espera media hora.
  const evaluable =
    acciones.total > 0 && mercadoAbierto(ahora) && mercadoAbierto(ahora - MAX_GENERAL_MIN * MINUTO);

  return {
    cripto: {
      estado: btc.viejos > 0 || mayoria(demas) ? "viejo" : "al-dia",
      minutos: btc.minutos,
      viejos: btc.viejos + demas.viejos,
      total: btc.total + demas.total,
    },
    acciones: {
      ...acciones,
      estado: !evaluable ? "sin-evaluar" : mayoria(acciones) ? "viejo" : "al-dia",
    },
  };
}

export type Incidente = {
  /** Cuándo se detectó, en ms. */
  desde: number;
  /** Ya salió el correo de este incidente. */
  avisado: boolean;
  /** Desde cuándo volvió a estar al día sin interrupción, o null si sigue viejo. */
  bienDesde: number | null;
};
export type Incidentes = Partial<Record<Frente, Incidente>>;

/** Puro: el incidente de un frente después de esta corrida, y si con ella queda recuperado. */
export function avanzarIncidente(
  frente: Frente,
  estado: EstadoFrente["estado"],
  previo: Incidente | undefined,
  ahora: number,
): { incidente: Incidente | undefined; recuperado: boolean } {
  if (estado === "viejo") {
    const incidente = previo ?? { desde: ahora, avisado: false, bienDesde: null };
    return { incidente: { ...incidente, bienDesde: null }, recuperado: false };
  }
  if (!previo) return { incidente: undefined, recuperado: false };
  if (estado === "sin-evaluar")
    return { incidente: { ...previo, bienDesde: null }, recuperado: false };
  const bienDesde = previo.bienDesde ?? ahora;
  return {
    incidente: { ...previo, bienDesde },
    recuperado: ahora - bienDesde >= ESTABLE_MIN[frente] * MINUTO,
  };
}

type RedisVigilancia = RedisLike & RedisCandado;

const CLAVE = "vigilancia:precios";
const DURA_MS = 30 * 24 * 60 * MINUTO;
let enMemoria: Incidentes = {};

/**
 * Los incidentes abiertos, en Upstash (compartido entre instancias). No pasa por `TtlCache`: su capa
 * en memoria podría devolver un incidente que otra instancia ya cerró. Si Upstash falla se usa la
 * memoria: en el peor caso sale un correo repetido, que es mejor que ninguno.
 */
async function leerIncidentes(redis: RedisVigilancia | null): Promise<Incidentes> {
  if (!redis) return enMemoria;
  try {
    return (await redis.get<Incidentes>(CLAVE)) ?? {};
  } catch (err) {
    logger.warn("vigilancia: no se pudo leer el estado, se usa memoria", {
      message: err instanceof Error ? err.message : "?",
    });
    return enMemoria;
  }
}

async function guardarIncidentes(redis: RedisVigilancia | null, estado: Incidentes) {
  enMemoria = estado;
  try {
    await redis?.set(CLAVE, estado, { px: DURA_MS });
  } catch (err) {
    logger.warn("vigilancia: no se pudo guardar el estado", {
      message: err instanceof Error ? err.message : "?",
    });
  }
}

const HORA_CR = formateadorFecha({
  timeZone: "America/Costa_Rica",
  dateStyle: "short",
  timeStyle: "short",
});

function lineaDeFrente(frente: Frente, s: EstadoFrente): string {
  const que = frente === "cripto" ? "El precio de BTC" : "El precio más reciente";
  const edad = s.minutos === null ? "no está guardado" : `tiene ${s.minutos} minutos`;
  return (
    `<li><strong>${NOMBRE[frente]}</strong>: ${que} ${edad}. ` +
    `Símbolos con precio viejo: ${s.viejos} de ${s.total}.</li>`
  );
}

const DONDE_MIRAR =
  "<p>Para ver qué pasa: en Vercel, Logs, buscá <code>market-data.refresco-rapido</code> " +
  `y <code>${LOG_VIEJOS}</code>.</p>`;

type EstadoCorreo = "enviado" | "sin-destinatario" | "fallo";

/** Manda el correo a OPS_ALERT_EMAIL, si está. Nunca registra la dirección. */
async function avisar(asunto: string, html: string): Promise<EstadoCorreo> {
  const to = getServerEnv().OPS_ALERT_EMAIL;
  if (!to) return "sin-destinatario";
  const r = await sendEmail({ to, subject: `CARTERA+: ${asunto}`, html });
  return r.ok ? "enviado" : "fallo";
}

export type ResumenVigilancia =
  | { omitido: "en-curso" }
  | { salud: Salud; abiertos: Frente[]; recuperados: Frente[]; correo: EstadoCorreo | null };

/** Más que el `maxDuration` de la ruta (30 s) y menos que los 5 minutos del cron. */
const CANDADO_MS = 35_000;

async function leerSalud(ahora: number): Promise<Salud> {
  const objetivos = await collectTargets();
  const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
  const { data, error } = await createServiceRoleClient()
    .from("market_price_cache")
    .select("symbol, asset_type, fetched_at")
    .in("symbol", [...new Set(["BTC", ...objetivos.map((o) => o.symbol)])]);
  // Sin poder leer no se sabe si los precios están viejos: la ruta responde error y no se toca el
  // incidente.
  if (error) throw new Error(`vigilancia: no se pudo leer la base (${error.message})`);
  return evaluarSalud({ filas: data ?? [], objetivos, ahora });
}

export async function vigilarPrecios(
  parcial: { ahora?: () => number; redis?: RedisVigilancia | null } = {},
): Promise<ResumenVigilancia> {
  const ahora = (parcial.ahora ?? Date.now)();
  const redis = parcial.redis === undefined ? upstashFromEnv() : parcial.redis;
  if (!(await tomarCandado("vigilancia-precios", CANDADO_MS, redis, ahora)))
    return { omitido: "en-curso" };

  const salud = await leerSalud(ahora);
  const previos = await leerIncidentes(redis);
  const siguientes: Incidentes = {};
  const viejos: Frente[] = [];
  const porAvisar: Frente[] = [];
  const recuperados: Frente[] = [];
  for (const frente of ["cripto", "acciones"] as const) {
    const { estado } = salud[frente];
    const { incidente, recuperado } = avanzarIncidente(frente, estado, previos[frente], ahora);
    if (incidente) siguientes[frente] = incidente;
    if (estado === "viejo") viejos.push(frente);
    if (estado === "viejo" && !incidente?.avisado) porAvisar.push(frente);
    if (recuperado) recuperados.push(frente);
  }

  let correo: EstadoCorreo | null = null;
  if (viejos.length > 0) logger.error(LOG_VIEJOS, { frentes: viejos, salud });
  if (porAvisar.length > 0) {
    correo = await avisar(
      `precios sin actualizar (${porAvisar.map((f) => NOMBRE[f]).join(", ")})`,
      `<p>Los precios guardados dejaron de actualizarse.</p>` +
        `<ul>${porAvisar.map((f) => lineaDeFrente(f, salud[f])).join("")}</ul>` +
        `${DONDE_MIRAR}<p>No vas a recibir otro correo por esto hasta que se recupere.</p>`,
    );
    // Si el correo falló, `avisado` queda en false y la próxima corrida lo intenta de nuevo.
    if (correo === "enviado") for (const f of porAvisar) siguientes[f]!.avisado = true;
  }

  if (recuperados.length > 0) {
    logger.info(LOG_RECUPERADOS, { frentes: recuperados, salud });
    // Solo se avisa la recuperación de lo que se avisó.
    const conAviso = recuperados.filter((f) => siguientes[f]?.avisado);
    let cerrar = recuperados;
    if (conAviso.length > 0) {
      const desde = (f: Frente) => HORA_CR.format(siguientes[f]!.desde);
      correo = await avisar(
        `precios al día otra vez (${conAviso.map((f) => NOMBRE[f]).join(", ")})`,
        `<p>Los precios guardados se están actualizando de nuevo.</p><ul>` +
          conAviso
            .map(
              (f) =>
                `<li><strong>${NOMBRE[f]}</strong>: la falla se detectó el ${desde(f)}, hora de Costa Rica.</li>`,
            )
            .join("") +
          `</ul>`,
      );
      if (correo === "fallo") cerrar = recuperados.filter((f) => !conAviso.includes(f));
    }
    for (const f of cerrar) delete siguientes[f];
  }

  if (JSON.stringify(siguientes) !== JSON.stringify(previos))
    await guardarIncidentes(redis, siguientes);
  return { salud, abiertos: Object.keys(siguientes) as Frente[], recuperados, correo };
}
