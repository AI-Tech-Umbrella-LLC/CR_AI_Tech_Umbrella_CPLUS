import "server-only";

/** «Registrar solo cuando ya conozco el comercio» para los correos del banco. Sesión + RLS: es una
 *  preferencia de cada persona. La usa el lector de correos (`lib/ingestion/email/registra-solo`). */
import { requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** null si no se pudo leer (por ejemplo, sin la migración 20261226000002): no se ofrece. */
export async function getCorreoRegistraSolo(): Promise<boolean | null> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_settings")
    .select("email_auto_confirm")
    .eq("user_id", user.id)
    .maybeSingle();
  return error || !data ? null : data.email_auto_confirm === true;
}

export async function setCorreoRegistraSolo(on: boolean): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_settings")
    .update({ email_auto_confirm: on })
    .eq("user_id", user.id)
    .select("user_id")
    .maybeSingle();
  if (error || !data) throw new Error(error?.code ?? "sin ajustes que actualizar");
}
