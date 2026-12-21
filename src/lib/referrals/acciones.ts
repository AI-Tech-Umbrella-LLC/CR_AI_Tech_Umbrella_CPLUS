"use server";

import { cookies } from "next/headers";

import { normalizeReferralCode } from "@/lib/referrals/code";
import { REFERRAL_COOKIE, referralCookieOptions } from "@/lib/referrals/cookie";
import { validarCodigoReferido } from "@/lib/referrals/aplicar";

export type ResultadoCodigo = { ok: true } | { ok: false; message: string };

/**
 * El código que alguien escribe al suscribirse en la web (formulario de David, D6). Si es
 * válido, queda en la cookie `ca_ref`, igual que cuando se entra por el enlace de invitación:
 * desde ahí lo toman la atribución y el precio con código del checkout.
 */
export async function guardarCodigoReferidoAction(raw: string): Promise<ResultadoCodigo> {
  const code = normalizeReferralCode(raw);
  if (!(await validarCodigoReferido(code))) {
    return { ok: false, message: "Ese código no es válido." };
  }
  const jar = await cookies();
  jar.set(REFERRAL_COOKIE, code, referralCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}
