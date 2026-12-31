import "server-only";

import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { registrarAceptacionConServicio } from "@/lib/legal/aceptacion";
import { LEGAL_VERSION } from "@/lib/legal/version";
import { logger } from "@/lib/logger";
import { attributeReferralFromCookie } from "@/lib/referrals/service";

type ClienteServidor = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Lo que hay que hacer apenas una cuenta abre su primera sesión. Lo comparten los dos caminos
 * que la abren: `/auth/callback` (Google y enlaces con `code`) y `/auth/confirm` (el alta por
 * correo).
 */
export async function completarAlta(supabase: ClienteServidor): Promise<void> {
  // Atribución del referido: acá converge TODO camino de alta (Google y el enlace de
  // confirmación por correo), y es el primer punto en el que hay sesión. La cookie
  // sobrevivió el viaje a Google porque es `sameSite: lax`.
  //
  // `await` y no fire-and-forget: en serverless la respuesta termina el proceso
  // y una promesa suelta se cancelaría a mitad. No puede lanzar —devuelve un
  // resultado, nunca throw— así que no arriesga el login.
  const attribution = await attributeReferralFromCookie();
  if (attribution === "atribuido") logger.info("referido atribuido");

  // Aceptación por conducta, con aviso previo. Quien entra por Google no pasa por
  // ningún formulario con casilla, pero el botón de Google lleva DEBAJO el pie «Al
  // continuar aceptás los Términos y la Política de privacidad», con ambos enlaces, en
  // las cuatro pantallas donde aparece: /empezar, /login, /m/login y /m/signup (T-07).
  // Eso es lo que convierte el clic en consentimiento informado, y por eso se registra
  // acá — el mismo punto donde converge TODO camino de alta.
  //
  // Solo si está pendiente: si ya aceptó esta versión, no se pisa la fecha original.
  // Cada inicio de sesión con Google pasa por aquí, y sobrescribir convertiría la
  // marca en «última vez que entró», que no es lo que el registro tiene que probar.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: perfil } = await supabase
      .from("profiles")
      .select("terms_version")
      .eq("id", user.id)
      .maybeSingle();
    if (perfil && perfil.terms_version !== LEGAL_VERSION) {
      await registrarAceptacionConServicio(user.id);
    }
  }
}
