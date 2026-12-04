/**
 * La inicial del botón de la cuenta de las pantallas de `/m` v2 (el círculo «A» del mockup).
 * Misma precedencia que el saludo del panel: el nombre del perfil, el de la cuenta, el correo.
 */
import "server-only";

import { getUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** La inicial de un nombre; «C» —de CARTERA+— si no hay con qué. Puro. */
export function inicialDe(nombre: string | null | undefined): string {
  return (nombre ?? "").trim().charAt(0).toUpperCase() || "C";
}

export async function inicialDeLaCuenta(): Promise<string> {
  try {
    const user = await getUser();
    if (!user) return inicialDe(null);
    const supabase = await createSupabaseServerClient();
    const { data: perfil } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    return inicialDe(
      perfil?.display_name ??
        (user.user_metadata?.display_name as string | undefined) ??
        user.email?.split("@")[0],
    );
  } catch {
    return inicialDe(null);
  }
}
