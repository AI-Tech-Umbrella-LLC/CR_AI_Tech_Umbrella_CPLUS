import "server-only";

/**
 * EVENTOS DE PRODUCTO (hábito). Dos preguntas con datos propios y sin proveedor externo: qué días
 * usa la app cada persona, y qué pasa con cada aviso del ritmo. Las altas de movimientos,
 * presupuesto y metas NO pasan por acá: se leen de sus tablas (ver docs/metricas-de-producto.md).
 *
 * PRIVACIDAD: acá NO entra contenido. Ni montos, ni descripciones, ni comercios, ni nombres de
 * sobres o metas, ni nada que la persona haya escrito. El tipo `ProductEvent` es la lista completa
 * de lo que se puede escribir: identificadores de un catálogo cerrado, sin ningún campo libre.
 *
 * BEST-EFFORT, mismo molde que recordAiEvent: service-role (omite RLS: la persona no puede
 * fabricar ni borrar sus eventos), try/catch que loguea y sigue. Nunca hace fallar al llamador.
 *
 * UNA VEZ POR DÍA: todos los eventos llevan `once_key`, y el índice único parcial de la tabla deja
 * a lo sumo una fila por persona, evento y día. Se inserta y el 23505 es el camino ESPERADO —
 * recargar la página no infla la cuenta—, en silencio, igual que `reclamarEnvio`.
 *
 * NO TODO ES ACTIVIDAD: `push_enviado` lo escribe un cron, no la persona. Quien lea esta tabla para
 * saber si alguien usó la app tiene que excluirlo (lo hace la señal de vida del freno).
 */
import { after } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isSupabaseConfigured } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import type { CapsulaId } from "@/lib/capsulas/catalogo";
import type { RhythmNotificationKind } from "@/lib/rhythm/notification-log";
import type { ProductEventRow } from "@/lib/supabase/database.types";

/** Respuestas posibles a un aviso: el botón principal, el secundario o la X. */
export type RespuestaAviso = "cta" | "descartar" | "cerrar";

export type ProductEvent =
  /** La persona abrió la app (un layout autenticado se renderizó) ese día. */
  | { kind: "dia_activo"; superficie: "m" | "web" }
  /** El servidor le entregó un aviso del ritmo elegible (con in-app encendido). */
  | { kind: "aviso_mostrado"; aviso: RhythmNotificationKind }
  /** La persona respondió a un aviso. `descartar` en registro_diario es «Hoy no gasté». */
  | { kind: "aviso_respondido"; aviso: RhythmNotificationKind; respuesta: RespuestaAviso }
  /** Un cron del ritmo le entregó el aviso por push. No es actividad de la persona. */
  | { kind: "push_enviado"; aviso: RhythmNotificationKind }
  /** La persona tocó ese aviso en su teléfono. Sí es actividad: cuenta como señal de vida. */
  | { kind: "push_abierto"; aviso: RhythmNotificationKind }
  /** Sin plan y con las altas cerradas, la persona pidió que le avisemos cuando abramos. */
  | { kind: "apertura_pedida" }
  /** La persona llegó al último paso del ritual de cierre de mes. Sin contenido del mes. */
  | { kind: "cierre_terminado" }
  /** Una cápsula («¿Por qué…?») quedó a la vista. Una por persona y día, sea cual sea. */
  | { kind: "capsula_vista"; capsula: CapsulaId }
  /** La abrió o la descartó: esa cápsula no vuelve. */
  | { kind: "capsula_respondida"; capsula: CapsulaId; respuesta: "abrir" | "descartar" };

/** Fila a insertar, armada SOLO con los campos del tipo. Exportada para los tests. */
export function filaDeEvento(
  userId: string,
  localDay: string,
  e: ProductEvent,
): Partial<ProductEventRow> & { user_id: string; name: string; local_day: string } {
  const base = { user_id: userId, name: e.kind, local_day: localDay };
  switch (e.kind) {
    case "dia_activo":
      return { ...base, props: { superficie: e.superficie }, once_key: "dia" };
    case "aviso_mostrado":
    case "push_enviado":
    case "push_abierto":
      return { ...base, props: { aviso: e.aviso }, once_key: e.aviso };
    case "aviso_respondido":
      return { ...base, props: { aviso: e.aviso, respuesta: e.respuesta }, once_key: e.aviso };
    case "apertura_pedida":
      return { ...base, props: {}, once_key: "apertura" };
    case "cierre_terminado":
      return { ...base, props: {}, once_key: "cierre" };
    case "capsula_vista":
      return { ...base, props: { capsula: e.capsula }, once_key: "dia" };
    case "capsula_respondida":
      return {
        ...base,
        props: { capsula: e.capsula, respuesta: e.respuesta },
        once_key: e.capsula,
      };
  }
}

/**
 * Persiste un evento. `localDay` es el día EN LA ZONA DEL USUARIO (`userToday()`), resuelto por
 * quien llama: dentro de `after()` ya no hay contexto de petición para leer la cookie de zona.
 * Cualquier fallo se loguea y se sigue: la métrica nunca degrada lo que la persona está haciendo.
 */
export async function recordProductEvent(
  userId: string,
  localDay: string,
  e: ProductEvent,
): Promise<void> {
  if (!isSupabaseConfigured() || !userId || !localDay) return;
  try {
    const supabase = createServiceRoleClient();
    const { error } = await supabase
      .from("product_events")
      .insert(filaDeEvento(userId, localDay, e));
    // 23505 = unique_violation: ya estaba registrado hoy. Camino esperado, sin log.
    if (error && error.code !== "23505") throw new Error(error.message);
  } catch (err) {
    logger.warn("recordProductEvent fallido", {
      event: e.kind,
      message: err instanceof Error ? err.message : "?",
    });
  }
}

/**
 * Programa el `dia_activo` de quien acaba de abrir la app, sin sumarle latencia al render.
 *
 * El día se resuelve AFUERA de `after()`: en un layout (server component) el callback corre
 * cuando ya no hay contexto de petición, y la zona del usuario sale de su cookie. `userToday()`
 * reusa la zona que el layout ya resolvió (`knownUserTz` está en `cache()`): no agrega consultas.
 * Fuera de una petición (tests, scripts) `after()` lanza: se ignora, sin evento.
 */
export async function programarDiaActivo(userId: string, superficie: "m" | "web"): Promise<void> {
  try {
    const { userToday } = await import("@/lib/time/user-time");
    const dia = await userToday();
    after(() => recordProductEvent(userId, dia, { kind: "dia_activo", superficie }));
  } catch {
    // Best-effort: sin evento. Nunca tumba el layout.
  }
}

/**
 * Lo mismo para las Server Actions del ritmo: ahí `after()` sí puede leer cookies, así que
 * sesión y día se resuelven ADENTRO y la respuesta de la acción no espera nada.
 */
export function programarEventoDeSesion(e: ProductEvent): void {
  try {
    after(async () => {
      try {
        const { getUser } = await import("@/lib/auth/session");
        const { userToday } = await import("@/lib/time/user-time");
        const user = await getUser();
        if (!user) return;
        await recordProductEvent(user.id, await userToday(), e);
      } catch (err) {
        logger.warn("programarEventoDeSesion fallido", {
          event: e.kind,
          message: err instanceof Error ? err.message : "?",
        });
      }
    });
  } catch {
    // Fuera de una petición no hay `after()`: sin evento.
  }
}
