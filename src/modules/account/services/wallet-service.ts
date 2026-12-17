import "server-only";

/**
 * Pagos con Apple Wallet (atajo de iOS): preferencias y token del atajo.
 *
 * La LECTURA va con el cliente de sesión (RLS). El alta y la revocación del token
 * van con service-role porque `wallet_ingest_tokens` no tiene policy de insert ni
 * update: si el cliente pudiera insertar, podría plantar un hash elegido por él.
 * `user_id` sale siempre de la sesión. El token en claro se devuelve UNA vez y no
 * se guarda ni se loguea.
 */
import { requireUser } from "@/lib/auth/session";
import { getEffectivePlan } from "@/lib/auth/feature-gate";
import { can } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getActiveHouseholdId } from "@/lib/household/active";
import { generarTokenWallet, hashTokenWallet } from "@/lib/ingestion/wallet/token";

export interface WalletSettingsView {
  enabled: boolean;
  autoConfirm: boolean;
  /** Hay un token vivo (el atajo ya se configuró alguna vez). */
  tieneToken: boolean;
  /** Último pago recibido por el atajo (ISO), si hubo. */
  ultimoUso: string | null;
  /** El plan efectivo incluye la ingesta (Pro+, igual que el correo). */
  planIncluye: boolean;
}

/** Estado para Configuración. null si la migración no está aplicada o algo falla. */
export async function getWalletSettings(): Promise<WalletSettingsView | null> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [ajustes, tokens, plan] = await Promise.all([
    supabase
      .from("user_settings")
      .select("wallet_import_enabled, wallet_auto_confirm")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("wallet_ingest_tokens")
      .select("last_used_at")
      .eq("user_id", user.id)
      .is("revoked_at", null),
    getEffectivePlan(),
  ]);
  if (ajustes.error || tokens.error || !ajustes.data) return null;
  const vivos = tokens.data ?? [];
  const ultimoUso =
    vivos
      .map((t) => t.last_used_at)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1) ?? null;
  return {
    enabled: ajustes.data.wallet_import_enabled === true,
    autoConfirm: ajustes.data.wallet_auto_confirm === true,
    tieneToken: vivos.length > 0,
    ultimoUso,
    planIncluye: can(plan, "email_ingest"),
  };
}

/**
 * Último pago recibido por alguna llave viva (ISO), para «Probar conexión». Liviano: solo lee
 * los tokens de la persona (RLS), sin plan ni ajustes. undefined si la lectura falló.
 */
export async function getWalletUltimoUso(): Promise<string | null | undefined> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("wallet_ingest_tokens")
    .select("last_used_at")
    .eq("user_id", user.id)
    .is("revoked_at", null);
  if (error) return undefined;
  return (
    (data ?? [])
      .map((t) => t.last_used_at)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1) ?? null
  );
}

async function revocarTokens(
  admin: ReturnType<typeof createServiceRoleClient>,
  userId: string,
): Promise<void> {
  const { error } = await admin
    .from("wallet_ingest_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (error) throw new Error("no se pudieron revocar los tokens");
}

/** Revoca los tokens vivos y emite uno nuevo. Devuelve el token en claro (una vez). */
export async function emitirTokenWallet(): Promise<string> {
  const user = await requireUser();
  const admin = createServiceRoleClient();
  await revocarTokens(admin, user.id);
  const token = generarTokenWallet();
  const householdId = await getActiveHouseholdId(admin, user.id);
  const { error } = await admin.from("wallet_ingest_tokens").insert({
    user_id: user.id,
    household_id: householdId,
    token_hash: hashTokenWallet(token),
  });
  if (error) throw new Error("no se pudo crear el token");
  return token;
}

/** Enciende o apaga la importación. Al apagarla, el token deja de servir. */
export async function setWalletImport(enabled: boolean): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("user_settings")
    .update({ wallet_import_enabled: enabled })
    .eq("user_id", user.id);
  if (error) throw new Error("no se pudo guardar la preferencia");
  if (!enabled) await revocarTokens(createServiceRoleClient(), user.id);
}

/** «Registrar solo cuando ya conozco el comercio». */
export async function setWalletAutoConfirm(on: boolean): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("user_settings")
    .update({ wallet_auto_confirm: on })
    .eq("user_id", user.id);
  if (error) throw new Error("no se pudo guardar la preferencia");
}
