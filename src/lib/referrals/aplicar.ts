import "server-only";

import { getUser } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { isValidReferralCode, normalizeReferralCode } from "@/lib/referrals/code";

/**
 * El código de referido como DESCUENTO (M5): validarlo cuando alguien lo escribe y saber si
 * una cuenta paga el precio con código. La atribución (la fila de `referrals`) sigue en
 * `service.ts`, que no se toca.
 *
 * Server-only y SIN "use server": `referidoVigente(userId)` no puede quedar expuesta como
 * acción (cualquiera preguntaría por cualquier cuenta). La acción del formulario vive en
 * `acciones.ts` y solo llama a `validarCodigoReferido`.
 *
 * Como en `service.ts`, nada de esto lanza hacia afuera: ante la duda, el código no vale y se
 * cobra el precio de lista. Cobrar de más por un error es peor que no dar el descuento, pero
 * el descuento lo vuelve a pedir la persona; un pago que no abre no se recupera.
 */

/**
 * ¿El código existe y no es el de quien lo escribe? Sin sesión (alguien que todavía no tiene
 * cuenta), alcanza con que exista: el auto-referido lo vuelve a frenar la atribución y el
 * CHECK de la tabla.
 */
export async function validarCodigoReferido(raw: string | null | undefined): Promise<boolean> {
  const code = normalizeReferralCode(raw);
  if (!isValidReferralCode(code)) return false;
  try {
    const { data: referrerId, error } = await createServiceRoleClient().rpc(
      "resolve_referral_code",
      { p_code: code },
    );
    if (error || !referrerId) return false;
    const user = await getUser();
    return !user || user.id !== referrerId;
  } catch (err) {
    logger.warn("validación de código de referido fallida", {
      message: err instanceof Error ? err.message : "?",
    });
    return false;
  }
}

/**
 * ¿Esta cuenta llegó con un código que sigue en pie? Una fila en `referrals` como referida, con
 * estado distinto de `anulado`. Es lo que decide el precio con código en el checkout.
 */
export async function referidoVigente(userId: string): Promise<boolean> {
  try {
    const { data, error } = await createServiceRoleClient()
      .from("referrals")
      .select("status")
      .eq("referred_user_id", userId)
      .maybeSingle();
    if (error || !data) return false;
    // Lista cerrada de estados que dan el precio: un estado nuevo o ilegible no lo da.
    return data.status === "registrado" || data.status === "activo";
  } catch (err) {
    logger.warn("lectura de referido vigente fallida", {
      message: err instanceof Error ? err.message : "?",
    });
    return false;
  }
}
