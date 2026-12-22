/**
 * ¿El plan efectivo de quien llama incluye Crecimiento (inversiones, defensa y patrimonio)?
 *
 * Usa el plan EFECTIVO, no `profiles.plan`: un miembro de un hogar con plan de grupo hereda
 * lo del titular (ver `getEffectivePlan`).
 *
 * Sin Supabase configurado (modo demostración) no hay cuenta ni plan: se muestra todo, como
 * siempre. Sin esto, pedir el plan mandaría la demo a /login.
 */
import "server-only";
import { assertFeature, getEffectivePlan } from "@/lib/auth/feature-gate";
import { isSupabaseConfigured } from "@/lib/auth/session";
import { can } from "@/lib/plan";

export async function tieneCrecimiento(): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  return can(await getEffectivePlan(), "crecimiento");
}

/**
 * Exige Crecimiento al empezar una acción de servidor: sin él lanza `AppError("FORBIDDEN")`. Va
 * FUERA del `try` de cada acción, o el rechazo se confundiría con un error al guardar. En modo
 * demostración no exige nada: cada acción ya responde que falta conectar Supabase.
 */
export async function exigirCrecimiento(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  await assertFeature("crecimiento");
}
