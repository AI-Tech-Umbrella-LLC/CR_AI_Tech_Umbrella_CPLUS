/**
 * ¿El plan efectivo de quien llama incluye Crecimiento (inversiones, defensa y patrimonio)?
 *
 * Usa el plan EFECTIVO, no `profiles.plan`: un miembro de un hogar con plan de grupo hereda
 * lo del titular (ver `getEffectivePlan`).
 */
import "server-only";
import { getEffectivePlan } from "@/lib/auth/feature-gate";
import { can } from "@/lib/plan";

export async function tieneCrecimiento(): Promise<boolean> {
  return can(await getEffectivePlan(), "crecimiento");
}
