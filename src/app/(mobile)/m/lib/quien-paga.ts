import "server-only";

import { origenDeSuscripcion } from "@/lib/billing/subscription-source";
import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAccountInfo, textoPlanHeredado } from "@/modules/account/services/account-service";

/** Lo que dice `/m/perfil` de una suscripción que no se gestiona desde la app. */
export const TEXTO_PLAN_ACTIVO = "Tu plan está activo";

/**
 * Qué ofrece el panel bloqueado según quién paga, con la regla de `/m/perfil`:
 *  - `tienda`: paga en App Store o Google Play con su propio plan → puede ver los planes acá;
 *  - `info`: paga por otro lado o hereda el plan del hogar → solo se informa, sin compra.
 *
 * `null` si no se pudo saber: el panel sale sin botón, que es lo seguro (Apple 3.1.1 y no abrir
 * un segundo cobro).
 */
export type QuienPaga =
  { tipo: "tienda"; plataforma: "ios" | "android" } | { tipo: "info"; texto: string } | null;

export async function quienPaga(): Promise<QuienPaga> {
  if (!isSupabaseConfigured()) return null;
  try {
    const [acc, user] = await Promise.all([getAccountInfo(), getUser()]);
    if (!user || acc.planEfectivo === "ninguno") return null;
    if (acc.heredadoDe) return { tipo: "info", texto: textoPlanHeredado(acc.heredadoDe) };

    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("profiles")
      .select("stripe_subscription_id, store_subscription_active, store_platform")
      .eq("id", user.id)
      .maybeSingle();
    if (!data) return null;
    const plataforma = data.store_platform;
    if (
      origenDeSuscripcion({ ...data, plan: acc.plan }) === "store" &&
      (plataforma === "ios" || plataforma === "android")
    ) {
      return { tipo: "tienda", plataforma };
    }
    return { tipo: "info", texto: TEXTO_PLAN_ACTIVO };
  } catch {
    return null;
  }
}
