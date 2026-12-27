import "server-only";

/**
 * Leer y registrar el permiso de la IA (`ai_consents`, migración 20261227000003).
 *
 * La tabla solo crece: cada decisión es una fila con su versión y su fecha, y vale la última. Así
 * queda constancia de cuándo se permitió, qué texto se leyó y cuándo se retiró.
 *
 * Leer nunca lanza: si la base falla o la tabla todavía no existe, el estado es `desconocido`, que
 * para el candado es un no. La app sigue andando; lo que no hay es IA.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { isSupabaseConfigured, requireUser } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { householdMemberIds } from "@/lib/household/active";

import {
  notaDelPermiso,
  permisoDeFila,
  PERMISO_IA_VERSION,
  type DecisionIA,
  type EstadoPermisoIA,
  type PermisoIA,
} from "./version";

type Db = SupabaseClient<Database>;

/** `userId` es obligatorio con service-role, que no pasa por RLS. Con sesión, la RLS ya acota. */
async function leer(db: Db, userId?: string): Promise<PermisoIA> {
  let consulta = db.from("ai_consents").select("decision, version, created_at");
  if (userId) consulta = consulta.eq("user_id", userId);
  const { data, error } = await consulta.order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return permisoDeFila(data);
}

async function sinLanzar(lectura: () => Promise<PermisoIA>): Promise<PermisoIA> {
  try {
    return await lectura();
  } catch (e) {
    logger.warn("permiso-ia: no se pudo leer; no se manda nada a la IA", {
      cause: e instanceof Error ? e.message : "?",
    });
    return { estado: "desconocido", desde: null };
  }
}

/** El permiso de quien tiene la sesión. */
export async function miPermisoIA(): Promise<PermisoIA> {
  if (!isSupabaseConfigured()) return { estado: "sin_decidir", desde: null };
  return sinLanzar(async () => leer(await createSupabaseServerClient()));
}

/** Lo que muestra Configuración: el estado y su nota, con la fecha en la zona del perfil. */
export async function miPermisoIAParaAjustes(
  zona: string | null,
): Promise<{ estado: EstadoPermisoIA; nota: string }> {
  const permiso = await miPermisoIA();
  let enHogar = false;
  if (permiso.estado !== "permitido" && isSupabaseConfigured()) {
    try {
      const user = await requireUser();
      const db = await createSupabaseServerClient();
      enHogar = (await householdMemberIds(db, user.id)).length > 1;
    } catch {
      // Sin saber del hogar, la nota queda en lo que sí se sabe.
    }
  }
  return { estado: permiso.estado, nota: notaDelPermiso(permiso, { zona, enHogar }) };
}

/** El permiso del dueño de los datos, sin sesión (crons). `db` es el cliente service-role. */
export async function permisoIADe(db: Db, userId: string): Promise<PermisoIA> {
  // Un id vacío con service-role leería la decisión de otra persona.
  if (!userId) return { estado: "desconocido", desde: null };
  return sinLanzar(() => leer(db, userId));
}

/** Registra la decisión de quien tiene la sesión. Lanza si no se pudo guardar. */
export async function registrarDecisionIA(decision: DecisionIA): Promise<void> {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("ai_consents")
    .insert({ user_id: user.id, decision, version: PERMISO_IA_VERSION });
  if (error) throw new Error(error.message);
}
