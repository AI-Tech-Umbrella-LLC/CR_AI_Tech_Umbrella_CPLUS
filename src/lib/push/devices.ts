import "server-only";

/**
 * Los teléfonos de cada persona (`push_devices`). Service-role: la tabla no tiene políticas RLS, así
 * que toda consulta sobre una persona filtra por `userId` explícito, y quien llama ya la verificó.
 *
 * Estas funciones SÍ lanzan si la base falla; las que no lanzan son las de afuera (`actions.ts` e
 * `index.ts`). El mensaje del error nunca lleva el token.
 */
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { PushDeviceRow } from "@/lib/supabase/database.types";

export type Plataforma = PushDeviceRow["platform"];
export type Dispositivo = Pick<PushDeviceRow, "id" | "platform" | "token">;

/** Tope por persona. Al pasarlo se borra el que hace más tiempo no aparece. */
export const MAX_DISPOSITIVOS = 10;

/** El detalle de Postgres puede citar la fila entera, token incluido: solo sale el código. */
function siFallo(que: string, error: { code?: string } | null): void {
  if (error) throw new Error(`push_devices ${que}: ${error.code || "sin código"}`);
}

/** Alta o renovación. Si el token ya existía con otra cuenta, la fila pasa a esta persona. */
export async function registrarDispositivo(
  userId: string,
  plataforma: Plataforma,
  token: string,
): Promise<void> {
  const db = createServiceRoleClient();
  const { error } = await db.from("push_devices").upsert(
    {
      user_id: userId,
      platform: plataforma,
      token,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "token" },
  );
  siFallo("upsert", error);

  // El recién registrado es el más nuevo: nunca cae entre los sobrantes.
  const { data, error: errorLista } = await db
    .from("push_devices")
    .select("id")
    .eq("user_id", userId)
    .order("last_seen_at", { ascending: false })
    .order("id", { ascending: false });
  siFallo("tope", errorLista);
  await borrarDispositivos((data ?? []).slice(MAX_DISPOSITIVOS).map((d) => d.id));
}

/** Borra por token SOLO si es de esa persona: con el token de otro no pasa nada. */
export async function olvidarDispositivo(userId: string, token: string): Promise<void> {
  const { error } = await createServiceRoleClient()
    .from("push_devices")
    .delete()
    .eq("user_id", userId)
    .eq("token", token);
  siFallo("olvidar", error);
}

export async function listarDispositivos(userId: string): Promise<Dispositivo[]> {
  const { data, error } = await createServiceRoleClient()
    .from("push_devices")
    .select("id, platform, token")
    .eq("user_id", userId);
  siFallo("listar", error);
  return data ?? [];
}

/**
 * Quiénes tienen al menos un teléfono, en UNA consulta y sin repetir. Para las corridas que recorren
 * a todo el mundo: es la única función de acá que no filtra por persona, y devuelve solo ids. Con
 * `entre`, solo se buscan esas.
 *
 * PostgREST corta en 1000 filas. Con más teléfonos que eso quedan afuera los que hace más tiempo no
 * aparecen; esas personas reciben el correo, como siempre.
 */
export async function personasConDispositivo(entre?: string[]): Promise<Set<string>> {
  const q = createServiceRoleClient().from("push_devices").select("user_id");
  const { data, error } = await (entre ? q.in("user_id", entre) : q).order("last_seen_at", {
    ascending: false,
  });
  siFallo("personas", error);
  return new Set((data ?? []).map((d) => d.user_id));
}

export async function borrarDispositivos(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await createServiceRoleClient().from("push_devices").delete().in("id", ids);
  siFallo("borrar", error);
}
