import "server-only";

/** Estado del onboarding en el perfil. */
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

/** Marca el onboarding como completado para el flujo «Prefiero cargarlo yo». */
export async function markOnboardingStarted(): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  await supabase.from("profiles").update({ onboarding_completed: true }).eq("id", user.id);
}
