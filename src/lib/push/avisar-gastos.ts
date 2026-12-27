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
 * Los logs no llevan monto, comercio, persona ni token.
 */
import { pushEnabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { getAjustesDeGasto } from "@/lib/notifications/preferences";
import { configApns, configFcm } from "@/lib/push/config";
import { personasConDispositivo } from "@/lib/push/devices";
import {
  MAX_SUELTOS,
  restanteMs,
  rutaDelAviso,
  textoDelGasto,
  textoDelResumen,
  type GastoPorAvisar,
} from "@/lib/push/gasto-detectado";
import { enviarPushAPersona } from "@/lib/push/index";
import { vigenciaDePush } from "@/lib/rhythm/engine";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { hourInTz } from "@/lib/time/user-time-core";

const PROVIDER = "push_gasto";
const ZONA_POR_DEFECTO = "America/Costa_Rica";
/** Personas a la vez: cada envío puede tardar hasta 10 s si el proveedor no contesta. */
const EN_PARALELO = 10;

type Db = ReturnType<typeof createServiceRoleClient>;

/** Toma los gastos que nadie avisó todavía. Lanza si la base falla: ante la duda no se avisa. */
async function reclamar(db: Db, gastos: GastoPorAvisar[]): Promise<GastoPorAvisar[]> {
  const { data, error } = await db
    .from("processed_events")
    .upsert(
      gastos.map((g) => ({ provider: PROVIDER, event_id: g.clave })),
      { onConflict: "provider,event_id", ignoreDuplicates: true },
    )
    .select("event_id");
  if (error) throw new Error(error.code || "sin código");
  const ganadas = new Set((data ?? []).map((f) => f.event_id));
  return gastos.filter((g) => ganadas.has(g.clave));
}

async function avisarAPersona(
  db: Db,
  userId: string,
  gastos: GastoPorAvisar[],
  ahora: Date,
): Promise<void> {
  // El mismo silencio de 21:00 a 7:00 de todos los avisos.
  const hastaElSilencio = vigenciaDePush(hourInTz(gastos[0]?.timezone ?? ZONA_POR_DEFECTO, ahora));
  if (hastaElSilencio === null) return;

  const ajustes = await getAjustesDeGasto(userId, { db, userId });
  if (!ajustes.push || !ajustes.gastoNuevo) return;

  const mios = await reclamar(db, gastos);
  const tandas = mios.length > MAX_SUELTOS ? [mios] : mios.map((g) => [g]);
  for (const tanda of tandas) {
    const [primero] = tanda;
    if (!primero) continue;
    await enviarPushAPersona(userId, {
      tipo: "gasto_detectado",
      ...(tanda.length > 1
        ? textoDelResumen(tanda)
        : textoDelGasto(primero, ajustes.gastoConDetalle)),
      ruta: rutaDelAviso(),
      venceEnSegundos: Math.min(
        hastaElSilencio,
        ...tanda.map((g) => Math.floor(restanteMs(g, ahora) / 1000)),
      ),
      // Dos gastos son dos avisos: sin esto, el segundo reemplaza al primero en la pantalla.
      reemplaza: primero.clave,
    });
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
    const personas = [...porPersona].filter(([userId]) => conTelefono.has(userId));

    const db = createServiceRoleClient();
    for (let i = 0; i < personas.length; i += EN_PARALELO) {
      await Promise.all(
        personas.slice(i, i + EN_PARALELO).map(([userId, suyos]) =>
          avisarAPersona(db, userId, suyos, ahora).catch((err: unknown) =>
            logger.warn("push_gasto: no se pudo avisar", {
              motivo: err instanceof Error ? err.message : "?",
            }),
          ),
        ),
      );
    }
  } catch (err) {
    logger.warn("push_gasto: no se pudo avisar", {
      motivo: err instanceof Error ? err.message : "?",
    });
  }
}
