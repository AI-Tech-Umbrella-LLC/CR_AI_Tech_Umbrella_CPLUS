import "server-only";

/**
 * La llave de los avisos de pago de la app de Android. Es la misma `cpw_…` del atajo de iPhone y
 * vive en la misma tabla, pero se emite SIN revocar las demás: la tabla admite varias vivas por
 * persona, y quien tiene el atajo en el iPhone no puede quedarse sin él por encender el Android.
 *
 * Como `wallet-service`: alta y revocación con service-role (la tabla no tiene policy de insert ni
 * update) y `user_id` siempre de la sesión. El valor en claro sale una vez y no se loguea.
 */
import { getEffectivePlan } from "@/lib/auth/feature-gate";
import { requireUser } from "@/lib/auth/session";
import { getActiveHouseholdId } from "@/lib/household/active";
import { generarTokenWallet, hashTokenWallet } from "@/lib/ingestion/wallet/token";
import { can } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { setWalletImport } from "@/modules/account/services/wallet-service";

/** El plan efectivo incluye registrar pagos solos (la misma puerta que el atajo y el correo). */
export async function planIncluyeAvisos(): Promise<boolean> {
  return can(await getEffectivePlan(), "email_ingest");
}

/** Enciende la importación y emite una llave para este teléfono. */
export async function emitirLlaveAvisos(): Promise<{ llave: string; llaveId: string }> {
  const user = await requireUser();
  await setWalletImport(true);
  const admin = createServiceRoleClient();
  const llave = generarTokenWallet();
  const { data, error } = await admin
    .from("wallet_ingest_tokens")
    .insert({
      user_id: user.id,
      household_id: await getActiveHouseholdId(admin, user.id),
      token_hash: hashTokenWallet(llave),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("no se pudo crear la llave");
  return { llave, llaveId: data.id };
}

/**
 * Revoca solo la llave de este teléfono. Si era la última viva, la importación queda apagada, como
 * cuando se apaga desde Configuración; si no, sigue para el otro teléfono.
 */
export async function revocarLlaveAvisos(llaveId: string): Promise<void> {
  const user = await requireUser();
  const admin = createServiceRoleClient();
  const { data: revocadas, error } = await admin
    .from("wallet_ingest_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", llaveId)
    .eq("user_id", user.id)
    .is("revoked_at", null)
    .select("id");
  if (error) throw new Error("no se pudo revocar la llave");
  if (!revocadas?.length) return;
  const { data: vivas, error: alLeer } = await admin
    .from("wallet_ingest_tokens")
    .select("id")
    .eq("user_id", user.id)
    .is("revoked_at", null)
    .limit(1);
  if (alLeer || vivas?.length) return;
  // Solo la preferencia: `setWalletImport(false)` revoca todas, y en el medio pudo nacer la del iPhone.
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("user_settings")
    .update({ wallet_import_enabled: false })
    .eq("user_id", user.id);
}
