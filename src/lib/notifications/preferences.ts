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
 * El aviso de un gasto que llegó por el correo del banco. Vive en el mismo jsonb, aparte de los
 * canales, y además necesita el canal `push`. Ausente = encendido, como los canales.
 */
export const AVISO_DE_GASTOS = "gastoNuevo";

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

/** Puro: ¿tiene encendido el aviso de gastos? No mira el canal `push`. */
export function prefiereAvisoDeGastos(stored: Record<string, unknown> | null | undefined): boolean {
  return stored?.[AVISO_DE_GASTOS] !== false;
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

/** ¿Se le avisa un gasto? LANZA si no se pudo leer: quien pregunta está por enviar, y ante la duda no
 *  se envía. */
export async function quiereAvisoDeGastos(userId: string, ctx?: AuthContext): Promise<boolean> {
  const guardado = await leerGuardado(userId, ctx);
  return mergeNotificationPrefs(guardado).push && prefiereAvisoDeGastos(guardado);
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

/** Enciende/apaga UN canal, o el aviso de gastos, para un usuario (read-modify-write del jsonb). Los demás quedan
 *  como estaban. Lanza si no se pudo leer o guardar: así la pantalla no dice que se guardó. */
export async function setNotificationChannel(
  userId: string,
  channel: NotificationChannel | typeof AVISO_DE_GASTOS,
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
