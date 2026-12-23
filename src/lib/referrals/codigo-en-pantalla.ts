import "server-only";

import { cookies } from "next/headers";

import { tiersV2Enabled } from "@/lib/flags";
import { isValidReferralCode, normalizeReferralCode } from "@/lib/referrals/code";
import { REFERRAL_COOKIE } from "@/lib/referrals/cookie";
import { validarCodigoReferido, referidoVigente } from "@/lib/referrals/aplicar";
import { attributeReferralFromCookie } from "@/lib/referrals/service";

export type CodigoEnPantalla = {
  /** Las pantallas muestran el precio con código. */
  conCodigo: boolean;
  /** El código a la vista, si vino por la cookie. Null cuando no hay o no vale. */
  codigo: string | null;
};

const SIN_CODIGO: CodigoEnPantalla = { conCodigo: false, codigo: null };

/**
 * ¿/empezar muestra el precio con código? La regla que no se rompe: NUNCA un precio menor al que
 * después cobra Stripe. Por eso decide igual que el checkout (`conCodigoDeReferido`):
 *
 *  · Sin sesión todavía no hay referido: basta con que la cookie `ca_ref` traiga un código que
 *    exista. Al crear la cuenta, el checkout lo atribuye y cobra ese mismo precio.
 *  · Con sesión (modo «reanudar») manda la fila de `referrals`, como en /empezar/mejorar: primero
 *    se atribuye la cookie y después se mira si el referido sigue vigente. Uno anulado ve lista
 *    aunque tenga la cookie.
 *
 * Con la bandera apagada no hay precio con código: /empezar queda exactamente como antes.
 */
export async function codigoEnPantalla(userId: string | null): Promise<CodigoEnPantalla> {
  if (!tiersV2Enabled()) return SIN_CODIGO;

  const raw = (await cookies()).get(REFERRAL_COOKIE)?.value;
  const codigo = raw && isValidReferralCode(raw) ? normalizeReferralCode(raw) : null;

  if (userId) {
    await attributeReferralFromCookie();
    const conCodigo = await referidoVigente(userId);
    return { conCodigo, codigo: conCodigo ? codigo : null };
  }

  if (!codigo) return SIN_CODIGO;
  return (await validarCodigoReferido(codigo)) ? { conCodigo: true, codigo } : SIN_CODIGO;
}
