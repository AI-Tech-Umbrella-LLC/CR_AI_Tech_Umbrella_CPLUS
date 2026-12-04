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

/**
 * El nombre de pila para un saludo: la primera palabra del nombre; `null` si no hay. Un correo
 * no es un nombre: si lo único que hay es la parte de adelante de un correo, no se saluda con eso.
 * Puro.
 */
export function nombreDePila(nombre: string | null | undefined): string | null {
  return (nombre ?? "").trim().split(/\s+/)[0] || null;
}

/** El nombre con el que la persona se presentó (perfil o cuenta); `null` si no dio ninguno. */
async function nombreDeLaCuenta(): Promise<{ nombre: string | null; correo: string | null }> {
  const user = await getUser();
  if (!user) return { nombre: null, correo: null };
  const supabase = await createSupabaseServerClient();
  const { data: perfil } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  return {
    nombre:
      perfil?.display_name ?? (user.user_metadata?.display_name as string | undefined) ?? null,
    correo: user.email ?? null,
  };
}

export async function inicialDeLaCuenta(): Promise<string> {
  try {
    const { nombre, correo } = await nombreDeLaCuenta();
    return inicialDe(nombre ?? correo?.split("@")[0]);
  } catch {
    return inicialDe(null);
  }
}

/** El nombre de pila de la cuenta, para saludar; `null` si no hay nombre (o si la lectura falla). */
export async function nombreDePilaDeLaCuenta(): Promise<string | null> {
  try {
    return nombreDePila((await nombreDeLaCuenta()).nombre);
  } catch {
    return null;
  }
}
