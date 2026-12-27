import "server-only";

/**
 * Preferencias de notificación por canal (user_settings.notifications jsonb).
 * Default ON: una clave ausente significa "encendido"; solo apagar es explícito.
 * Lectura/escritura con inyección de contexto (resolveAuth), para que crons sin
 * sesión las reusen filtrando por userId explícito.
 */
import { resolveAuth, type AuthContext } from "@/lib/auth/auth-context";

export const NOTIFICATION_CHANNELS = ["email", "push", "inApp"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];
export type NotificationPrefs = Record<NotificationChannel, boolean>;

/**
 * El aviso de un gasto que llegó por el correo del banco. Viven en el mismo jsonb, aparte de los
 * canales; el aviso además necesita el canal `push`.
 *  · gastoNuevo: recibirlo. Ausente = encendido, como los canales.
 *  · gastoConDetalle: que diga monto, comercio y sobre. Ausente = APAGADO: se ve con el teléfono
 *    bloqueado y el texto pasa por Apple o Google, así que lo decide la persona.
 */
export const AJUSTES_DE_GASTO = ["gastoNuevo", "gastoConDetalle"] as const;
export type AjusteDeGasto = (typeof AJUSTES_DE_GASTO)[number];
export type AjustesDeGasto = Record<AjusteDeGasto, boolean>;

/** Todos los canales encendidos por defecto. */
const DEFAULTS: NotificationPrefs = { email: true, push: true, inApp: true };

function isChannel(k: string): k is NotificationChannel {
  return (NOTIFICATION_CHANNELS as readonly string[]).includes(k);
}

/**
 * Puro: mezcla lo guardado sobre los defaults. Clave ausente → ON; clave booleana
 * presente → se respeta; cualquier valor no-booleano se ignora (cae al default).
 */
export function mergeNotificationPrefs(
  stored: Record<string, unknown> | null | undefined,
): NotificationPrefs {
  const out: NotificationPrefs = { ...DEFAULTS };
  if (stored) {
    for (const [k, v] of Object.entries(stored)) {
      if (isChannel(k) && typeof v === "boolean") out[k] = v;
    }
  }
  return out;
}

/** Puro: los ajustes del aviso de gastos. Solo un `true` guardado muestra el detalle. */
export function mergeAjustesDeGasto(
  stored: Record<string, unknown> | null | undefined,
): AjustesDeGasto {
  return {
    gastoNuevo: stored?.gastoNuevo !== false,
    gastoConDetalle: stored?.gastoConDetalle === true,
  };
}

/** Lo guardado, tal cual. Lanza si no se pudo leer. */
async function leerGuardado(userId: string, ctx?: AuthContext): Promise<Record<string, unknown>> {
  const { db } = await resolveAuth(ctx);
  const { data, error } = await db
    .from("user_settings")
    .select("notifications")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`user_settings: ${error.code || "sin código"}`);
  return { ...(data?.notifications as Record<string, unknown> | null) };
}

/** Lo que hace falta para avisar un gasto. LANZA si no se pudo leer: quien pregunta está por enviar,
 *  y ante la duda no se envía. */
export async function getAjustesDeGasto(
  userId: string,
  ctx?: AuthContext,
): Promise<AjustesDeGasto & { push: boolean }> {
  const guardado = await leerGuardado(userId, ctx);
  return { ...mergeAjustesDeGasto(guardado), push: mergeNotificationPrefs(guardado).push };
}

/** Preferencias de un usuario (defaults ON para lo ausente). */
export async function getNotificationPrefs(
  userId: string,
  ctx?: AuthContext,
): Promise<NotificationPrefs> {
  const { db } = await resolveAuth(ctx);
  const { data } = await db
    .from("user_settings")
    .select("notifications")
    .eq("user_id", userId)
    .maybeSingle();
  return mergeNotificationPrefs((data?.notifications ?? null) as Record<string, unknown> | null);
}

/** Enciende/apaga UN canal o ajuste para un usuario (read-modify-write del jsonb). Los demás quedan
 *  como estaban. Lanza si no se pudo leer o guardar: así la pantalla no dice que se guardó. */
export async function setNotificationChannel(
  userId: string,
  channel: NotificationChannel | AjusteDeGasto,
  enabled: boolean,
  ctx?: AuthContext,
): Promise<void> {
  const { db } = await resolveAuth(ctx);
  const guardado = await leerGuardado(userId, ctx);
  const next = { ...guardado, ...mergeNotificationPrefs(guardado), [channel]: enabled };
  const { error } = await db
    .from("user_settings")
    .upsert({ user_id: userId, notifications: next }, { onConflict: "user_id" });
  if (error) throw new Error(`user_settings: ${error.code || "sin código"}`);
}
