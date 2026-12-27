import "server-only";

/**
 * EL RECORDATORIO DE LA MAÑANA: uno solo, por los gastos que se avisaron de noche (21:00 a 7:00) y
 * que nadie atendió. Lo dispara el cron de cada hora del ritmo, a las 8:00 de cada persona, con su
 * propio candado: no lee ni escribe `notification_log`.
 *
 * QUÉ CUENTA COMO «NO LO VIO». No se puede saber si alguien miró una notificación, y `dia_activo` se
 * guarda una vez por día: a quien ya había abierto la app ayer, volver a abrirla a las 21:30 no le
 * deja rastro. Por eso hacen falta las DOS cosas:
 *  1. el gasto sigue esperando su sobre. Aunque lo haya visto, lo que dice el recordatorio es cierto;
 *  2. no hay señal de que haya abierto la app después de ese aviso: ni un evento de producto suyo ni
 *     el teléfono que se vuelve a registrar al abrir.
 * Los que entraron solos a su sobre no se recuerdan: no esperan nada de la persona.
 *
 * Ante cualquier falla, no sale. Nunca lanza.
 */
import { pushEnabled } from "@/lib/flags";
import { mergeNotificationPrefs, prefiereAvisoDeGastos } from "@/lib/notifications/preferences";
import { PROVIDER_NOCHE, anotarFallo, conCadaPersona, reclamar } from "@/lib/push/avisar-gastos";
import { configApns, configFcm } from "@/lib/push/config";
import { VIGENCIA_MS, ZONA_POR_DEFECTO, hashDe, rutaDelAviso } from "@/lib/push/gasto-detectado";
import { enviarPushAPersona } from "@/lib/push/index";
import { textoDeLaManana } from "@/lib/push/texto-de-gasto";
import { VENTANA_ULTIMO_DIA, diaDe, enDiasDeCierre, periodoDe } from "@/lib/rhythm/engine";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { hourInTz, isValidTimeZone, todayISOInTz } from "@/lib/time/user-time-core";

const PROVIDER_MANANA = "push_gasto_manana";
const HORA = 8;
/** De las 21:00 a las 9:00, con margen para una zona de media hora o un cambio de horario. */
const NOCHE_MS = 14 * 60 * 60 * 1000;
/** La hora UTC de los crons `ventana` y `cierre` (vercel.json; una prueba comprueba que coincide). */
export const HORA_UTC_DEL_RITMO = 14;
/** Ids por consulta: van en la URL. */
const POR_CONSULTA = 100;

type Db = ReturnType<typeof createServiceRoleClient>;
type Respuesta<T> = PromiseLike<{ data: T[] | null; error: { code?: string } | null }>;

/** Las filas de todos los ids, de a cien. Lanza si alguna consulta falla. */
async function deACien<T>(
  ids: string[],
  consultar: (parte: string[]) => Respuesta<T>,
): Promise<T[]> {
  const filas: T[] = [];
  for (let i = 0; i < ids.length; i += POR_CONSULTA) {
    const { data, error } = await consultar(ids.slice(i, i + POR_CONSULTA));
    if (error) throw new Error(error.code || "sin código");
    filas.push(...(data ?? []));
  }
  return filas;
}

/**
 * Las 8:00 de la persona. Los días en que el ritmo puede avisar (1 al 5 y 28 al último) y su cron cae
 * justo a esa hora, que es lo que pasa en Costa Rica, a las 9:00: no salen dos juntos.
 */
export function horaDelRecordatorio(tz: string, ahora: Date): number {
  const hoy = todayISOInTz(tz, ahora);
  const dia = diaDe(hoy);
  if (dia > VENTANA_ULTIMO_DIA && !enDiasDeCierre({ dia, ...periodoDe(hoy) })) return HORA;
  const ritmo = new Date(ahora);
  ritmo.setUTCHours(HORA_UTC_DEL_RITMO, 0, 0, 0);
  return hourInTz(tz, ritmo) === HORA ? HORA + 1 : HORA;
}

type Pendiente = { userId: string; ocurrioEl: string; avisadoMs: number };

/** Los gastos avisados anoche que todavía esperan su sobre. */
async function pendientesDeLaNoche(db: Db, ahora: Date): Promise<Pendiente[]> {
  const { data, error } = await db
    .from("processed_events")
    .select("event_id, processed_at")
    .eq("provider", PROVIDER_NOCHE)
    .gte("processed_at", new Date(ahora.getTime() - NOCHE_MS).toISOString())
    .order("processed_at", { ascending: false });
  if (error) throw new Error(error.code || "sin código");
  const avisado = new Map((data ?? []).map((f) => [f.event_id, Date.parse(f.processed_at)]));
  if (avisado.size === 0) return [];

  const avisos = await deACien([...avisado.keys()], (ids) =>
    db
      .from("ingest_proposals")
      .select("id, user_id, status, occurred_on, merged_into_proposal")
      .in("id", ids),
  );
  // Si el correo le puso el monto a un pago de Apple Pay, el que espera es ese pago.
  const pagos = await deACien(
    avisos.flatMap((a) => (a.status === "merged" ? (a.merged_into_proposal ?? []) : [])),
    (ids) => db.from("ingest_proposals").select("id").in("id", ids).eq("status", "pending"),
  );
  const pagosQueEsperan = new Set(pagos.map((p) => p.id));
  return avisos
    .filter(
      (a) =>
        a.status === "pending" ||
        (a.merged_into_proposal !== null && pagosQueEsperan.has(a.merged_into_proposal)),
    )
    .map((a) => ({
      userId: a.user_id,
      ocurrioEl: a.occurred_on,
      avisadoMs: avisado.get(a.id) ?? 0,
    }));
}

/** La última vez que cada persona abrió la app, según lo que quedó registrado desde anoche. */
async function ultimaApertura(
  db: Db,
  userIds: string[],
  ahora: Date,
): Promise<{ conTelefono: Set<string>; apertura: Map<string, number> }> {
  const [telefonos, eventos] = await Promise.all([
    deACien(userIds, (ids) =>
      db.from("push_devices").select("user_id, last_seen_at").in("user_id", ids),
    ),
    deACien(userIds, (ids) =>
      db
        .from("product_events")
        .select("user_id, created_at")
        .in("user_id", ids)
        .neq("name", "push_enviado") // lo escribe un cron, no la persona
        .gte("created_at", new Date(ahora.getTime() - NOCHE_MS).toISOString())
        .order("created_at", { ascending: false }),
    ),
  ]);
  const apertura = new Map<string, number>();
  const anotar = (userId: string, cuando: string) =>
    apertura.set(userId, Math.max(apertura.get(userId) ?? 0, Date.parse(cuando)));
  for (const t of telefonos) anotar(t.user_id, t.last_seen_at);
  for (const e of eventos) anotar(e.user_id, e.created_at);
  return { conTelefono: new Set(telefonos.map((t) => t.user_id)), apertura };
}

export async function recordarGastosDeLaNoche(ahora: Date = new Date()): Promise<void> {
  if (!pushEnabled()) return;
  try {
    if (configFcm() === null && configApns() === null) return;
    const db = createServiceRoleClient();
    const pendientes = await pendientesDeLaNoche(db, ahora);
    if (pendientes.length === 0) return;

    const ajustes = new Map(
      (
        await deACien([...new Set(pendientes.map((p) => p.userId))], (ids) =>
          db.from("user_settings").select("user_id, timezone, notifications").in("user_id", ids),
        )
      ).map((s) => [s.user_id, s]),
    );
    const zonaDe = (userId: string) => {
      const tz = ajustes.get(userId)?.timezone;
      return isValidTimeZone(tz) ? tz : ZONA_POR_DEFECTO;
    };
    const lesToca = [...new Set(pendientes.map((p) => p.userId))].filter((userId) => {
      const tz = zonaDe(userId);
      if (hourInTz(tz, ahora) !== horaDelRecordatorio(tz, ahora)) return false;
      const guardado = ajustes.get(userId)?.notifications as Record<string, unknown> | null;
      return mergeNotificationPrefs(guardado).push && prefiereAvisoDeGastos(guardado);
    });
    if (lesToca.length === 0) return;

    const { conTelefono, apertura } = await ultimaApertura(db, lesToca, ahora);
    await conCadaPersona(
      lesToca.filter((userId) => conTelefono.has(userId)),
      async (userId) => {
        const sinVer = pendientes.filter(
          (p) => p.userId === userId && p.avisadoMs > (apertura.get(userId) ?? 0),
        );
        if (sinVer.length === 0) return;
        const hoy = todayISOInTz(zonaDe(userId), ahora);
        const clave = hashDe(userId, hoy);
        if (!(await reclamar(db, PROVIDER_MANANA, [clave])).has(clave)) return;
        const [y = 0, m = 1, d = 1] = hoy.split("-").map(Number);
        await enviarPushAPersona(userId, {
          tipo: "gasto_detectado",
          ...textoDeLaManana(
            sinVer.map((p) => p.ocurrioEl),
            { hoy, ayer: new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10) },
          ),
          ruta: rutaDelAviso(),
          venceEnSegundos: VIGENCIA_MS / 1000,
          reemplaza: clave,
        });
      },
    );
  } catch (err) {
    anotarFallo(err);
  }
}
