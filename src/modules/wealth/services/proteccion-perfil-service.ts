import "server-only";

import { requireUser } from "@/lib/auth/session";
import { getActiveHouseholdId } from "@/lib/household/active";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Dos datos de la persona que Patrimonio · Protección necesita y la app no tenía: si cotiza al
 * seguro social (en Costa Rica, la CCSS cubre una incapacidad en parte: «Ingresos · Parcial · Solo
 * el seguro social») y si tiene vehículo (sin vehículo, ese riesgo no aplica).
 *
 * PERSONALES, como el estilo de vida deseado: viven en `personal_profiles.extra` del usuario (sin
 * migración) y se escriben con read-modify-write para no pisar otras claves. `null` = no lo dijo.
 */
export const DATOS_DE_PROTECCION = ["cotizaSeguroSocial", "tieneVehiculo"] as const;
export type DatoDeProteccion = (typeof DATOS_DE_PROTECCION)[number];
export type DatosDeProteccion = Record<DatoDeProteccion, boolean | null>;

/** Puro: lo que dijo la persona, de su `extra`. Cualquier otra cosa que no sea un sí o un no, `null`. */
export function datosDeProteccionDe(extra: unknown): DatosDeProteccion {
  const e = (extra && typeof extra === "object" ? extra : {}) as Record<string, unknown>;
  const leer = (k: DatoDeProteccion) => (typeof e[k] === "boolean" ? (e[k] as boolean) : null);
  return { cotizaSeguroSocial: leer("cotizaSeguroSocial"), tieneVehiculo: leer("tieneVehiculo") };
}

export async function leerDatosDeProteccion(): Promise<DatosDeProteccion> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("personal_profiles")
    .select("extra")
    .eq("user_id", user.id)
    .maybeSingle();
  return datosDeProteccionDe(data?.extra);
}

/** Guarda la respuesta, preservando el resto de `extra`. Sin perfil todavía, lo crea. */
export async function guardarDatoDeProteccion(
  dato: DatoDeProteccion,
  valor: boolean,
): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("personal_profiles")
    .select("id,extra")
    .eq("user_id", user.id)
    .maybeSingle();
  const extra = { ...((data?.extra as Record<string, unknown> | null) ?? {}), [dato]: valor };
  const { error } = data
    ? await supabase.from("personal_profiles").update({ extra }).eq("user_id", user.id)
    : await supabase.from("personal_profiles").insert({
        user_id: user.id,
        household_id: await getActiveHouseholdId(supabase, user.id),
        extra,
      });
  if (error) throw new Error(error.message);
}
