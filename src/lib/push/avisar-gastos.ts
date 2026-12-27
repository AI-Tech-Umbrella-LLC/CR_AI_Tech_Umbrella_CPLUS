import "server-only";

/**
 * Manda al teléfono los gastos que llegaron por el correo del banco. Corre DESPUÉS de guardar y de
 * contestar (ver `run-poll.ts`), y nunca lanza: si algo falla, el gasto queda igual.
 *
 * UN AVISO POR GASTO. El candado es la llave única (provider, event_id) de `processed_events`, la
 * misma tabla que ya evita leer dos veces un correo: se inserta la clave de cada gasto y Postgres
 * dice cuáles entraron. Dos lecturas a la vez no pueden ganar la misma, y un reintento no gana
 * ninguna. `notification_log` no sirve para esto: es uno por tipo y por día, y además una fila suya
 * le quitaría a la persona su recordatorio de hoy.
 *
 * Se reclama ANTES de enviar: si el envío falla se pierde un aviso, nunca se repite. Y si el
 * reclamo no se puede hacer, no se envía.
 *
 * DE NOCHE sale igual, sin sonido en iPhone, y se anota para el recordatorio de la mañana
 * (`recordar-gastos.ts`).
 *
 * Los logs no llevan persona ni token.
 */
import { pushEnabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { quiereAvisoDeGastos } from "@/lib/notifications/preferences";
import { configApns, configFcm } from "@/lib/push/config";
import { personasConDispositivo } from "@/lib/push/devices";
import {
  MAX_SUELTOS,
  ZONA_POR_DEFECTO,
  restanteMs,
  rutaDelAviso,
  type GastoPorAvisar,
} from "@/lib/push/gasto-detectado";
import { enviarPushAPersona } from "@/lib/push/index";
import { textoDeUno, textoDeVarios } from "@/lib/push/texto-de-gasto";
import { vigenciaDePush } from "@/lib/rhythm/engine";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { hourInTz } from "@/lib/time/user-time-core";

const PROVIDER = "push_gasto";
/** Los gastos avisados de noche: `event_id` es el id del aviso guardado y `processed_at`, cuándo. */
export const PROVIDER_NOCHE = "push_gasto_noche";
/** Personas a la vez: cada envío puede tardar hasta 10 s si el proveedor no contesta. */
const EN_PARALELO = 10;

type Db = ReturnType<typeof createServiceRoleClient>;

/** Toma las claves que nadie tomó todavía. Lanza si la base falla: ante la duda no se avisa. */
export async function reclamar(db: Db, provider: string, claves: string[]): Promise<Set<string>> {
  const { data, error } = await db
    .from("processed_events")
    .upsert(
      claves.map((event_id) => ({ provider, event_id })),
      { onConflict: "provider,event_id", ignoreDuplicates: true },
    )
    .select("event_id");
  if (error) throw new Error(error.code || "sin código");
  return new Set((data ?? []).map((f) => f.event_id));
}

/** Corre `tarea` con cada una, de a diez. Una que falla no deja sin aviso a las demás. */
export async function conCadaPersona<T>(
  lista: T[],
  tarea: (una: T) => Promise<void>,
): Promise<void> {
  for (let i = 0; i < lista.length; i += EN_PARALELO) {
    await Promise.all(lista.slice(i, i + EN_PARALELO).map((una) => tarea(una).catch(anotarFallo)));
  }
}

export function anotarFallo(err: unknown): void {
  logger.warn("push_gasto: no se pudo avisar", {
    motivo: err instanceof Error ? err.message : "?",
  });
}

/** Lo que se avisó de noche, para la mañana. Si no se puede anotar, no hay recordatorio. */
async function anotarDeNoche(db: Db, tanda: GastoPorAvisar[], ahora: Date): Promise<void> {
  const { error } = await db.from("processed_events").upsert(
    tanda.map((g) => ({
      provider: PROVIDER_NOCHE,
      event_id: g.avisoId,
      // El momento de antes de enviar: abrir la app al tocar el aviso cuenta como después.
      processed_at: ahora.toISOString(),
    })),
    { onConflict: "provider,event_id", ignoreDuplicates: true },
  );
  if (error) logger.warn("push_gasto: sin recordatorio de la mañana", { code: error.code });
}

async function avisarAPersona(
  db: Db,
  userId: string,
  gastos: GastoPorAvisar[],
  ahora: Date,
): Promise<void> {
  if (!(await quiereAvisoDeGastos(userId, { db, userId }))) return;

  // Las horas en que los avisos del ritmo callan (21:00 a 7:00). Este sale, sin sonar.
  const deNoche = vigenciaDePush(hourInTz(gastos[0]?.timezone ?? ZONA_POR_DEFECTO, ahora)) === null;
  const ganadas = await reclamar(
    db,
    PROVIDER,
    gastos.map((g) => g.clave),
  );
  const mios = gastos.filter((g) => ganadas.has(g.clave));
  const tandas = mios.length > MAX_SUELTOS ? [mios] : mios.map((g) => [g]);
  for (const tanda of tandas) {
    const [primero] = tanda;
    if (!primero) continue;
    const { entregados } = await enviarPushAPersona(userId, {
      tipo: "gasto_detectado",
      ...(tanda.length > 1
        ? textoDeVarios(tanda.length, tanda.filter((g) => !g.guardado).length)
        : textoDeUno(primero)),
      ruta: rutaDelAviso(),
      venceEnSegundos: Math.min(...tanda.map((g) => Math.floor(restanteMs(g, ahora) / 1000))),
      // Dos gastos son dos avisos: sin esto, el segundo reemplaza al primero en la pantalla.
      reemplaza: primero.clave,
      ...(deNoche ? { sinSonido: true } : {}),
    });
    if (deNoche && entregados > 0) await anotarDeNoche(db, tanda, ahora);
  }
}

export async function avisarGastos(
  gastos: GastoPorAvisar[],
  ahora: Date = new Date(),
): Promise<void> {
  if (!pushEnabled()) return;
  try {
    const aTiempo = gastos
      .filter((g) => restanteMs(g, ahora) > 0)
      .sort((a, b) => a.recibidoMs - b.recibidoMs);
    if (aTiempo.length === 0) return;
    if (configFcm() === null && configApns() === null) return;

    const porPersona = new Map<string, GastoPorAvisar[]>();
    for (const g of aTiempo) {
      porPersona.set(g.userId, [...(porPersona.get(g.userId) ?? []), g]);
    }
    const conTelefono = await personasConDispositivo([...porPersona.keys()]);
    const db = createServiceRoleClient();
    await conCadaPersona(
      [...porPersona].filter(([userId]) => conTelefono.has(userId)),
      ([userId, suyos]) => avisarAPersona(db, userId, suyos, ahora),
    );
  } catch (err) {
    anotarFallo(err);
  }
}
