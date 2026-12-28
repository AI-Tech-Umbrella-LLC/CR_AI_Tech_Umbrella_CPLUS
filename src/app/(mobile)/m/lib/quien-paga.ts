import "server-only";

import { origenDeSuscripcion } from "@/lib/billing/subscription-source";
import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAccountInfo, textoPlanHeredado } from "@/modules/account/services/account-service";

/** Lo que dice `/m/perfil` de una suscripción que no se gestiona desde la app. */
export const TEXTO_PLAN_ACTIVO = "Tu plan está activo";

/**
 * Qué ofrecen el panel bloqueado, Cuenta y `/m/sin-plan` según quién paga:
 *  - `tienda`: paga en App Store o Google Play con su propio plan → puede ver los planes acá;
 *  - `web`: paga por la web, o no paga (con plan o sin él) → en un navegador puede ir a su plan;
 *    dentro de la app no hay enlace (lo decide el cliente, ver `ver-planes-navegador.tsx`);
 *  - `info`: hereda el plan del hogar (quien no es titular no lo cambia), o paga en una tienda que
 *    no se reconoce → solo se informa, en los dos lados.
 *
 * `null` si no se pudo saber, o si no tiene plan pero sí una suscripción de tienda activa (el plan
 * está por llegar): no se ofrece nada, que es lo seguro (Apple 3.1.1 y no abrir un segundo cobro).
 */
export type QuienPaga =
  | { tipo: "tienda"; plataforma: "ios" | "android" }
  | { tipo: "web" }
  | { tipo: "info"; texto: string }
  | null;

/**
 * ¿Cuenta lleva a `/suscripcion`? Quien paga por la web o en la tienda: ahí se ve qué paga y dónde se
 * cancela. La fila solo se pinta en un navegador (`ver-planes-navegador.tsx`).
 */
export function tieneFacturacion(paga: QuienPaga): boolean {
  return paga?.tipo === "web" || paga?.tipo === "tienda";
}

export async function quienPaga(): Promise<QuienPaga> {
  if (!isSupabaseConfigured()) return null;
  try {
    const [acc, user] = await Promise.all([getAccountInfo(), getUser()]);
    if (!user) return null;
    if (acc.heredadoDe) return { tipo: "info", texto: textoPlanHeredado(acc.heredadoDe) };

    const supabase = await createSupabaseServerClient();
    // `getAccountInfo` también dice «ninguno» cuando no pudo leer el plan. Sin confirmarlo, a quien
    // hereda el plan del hogar se le ofrecería pagar otro.
    const sinPlan = acc.planEfectivo === "ninguno";
    if (sinPlan && (await readEffectivePlan(supabase, user.id)) !== "ninguno") return null;

    const { data } = await supabase
      .from("profiles")
      .select("stripe_subscription_id, store_subscription_active, store_platform")
      .eq("id", user.id)
      .maybeSingle();
    if (!data) return null;
    if (origenDeSuscripcion({ ...data, plan: acc.plan }) !== "store") return { tipo: "web" };
    if (sinPlan) return null;
    const plataforma = data.store_platform;
    return plataforma === "ios" || plataforma === "android"
      ? { tipo: "tienda", plataforma }
      : { tipo: "info", texto: TEXTO_PLAN_ACTIVO };
  } catch {
    return null;
  }
}
