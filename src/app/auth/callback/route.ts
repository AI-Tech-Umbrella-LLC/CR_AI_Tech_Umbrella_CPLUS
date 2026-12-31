/**
 * Callback de autenticación: intercambia el `code` (OAuth / enlaces de email)
 * por una sesión y redirige a `next` (validado para evitar open-redirects).
 */
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { completarAlta } from "@/lib/auth/completar-alta";
import { safeInternalPath } from "@/lib/security/safe-redirect";

export const runtime = "nodejs";

/**
 * A dónde mandar cuando la autenticación no prosperó. El móvil tiene su propia
 * pantalla de entrada: mandarlo a `/login` lo sacaría del shell nativo.
 */
function rutaDeError(next: string): string {
  return next === "/m" || next.startsWith("/m/") ? "/m/login?error=auth" : "/login?error=auth";
}

/** La página que explica que el enlace se abrió en otro navegador. */
const OTRO_NAVEGADOR = "/auth/confirm?error=otro-navegador";

const pendingCallbackExchange = new Map<string, Promise<NextResponse>>();

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeInternalPath(url.searchParams.get("next"), "/dashboard");

  if (!code) {
    return NextResponse.redirect(new URL(rutaDeError(next), url.origin));
  }

  if (pendingCallbackExchange.has(code)) {
    return pendingCallbackExchange.get(code)!;
  }

  const exchangePromise = handleCallbackExchange(url, code, next);
  pendingCallbackExchange.set(code, exchangePromise);

  try {
    return await exchangePromise;
  } finally {
    pendingCallbackExchange.delete(code);
  }
}

async function handleCallbackExchange(url: URL, code: string, next: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    logger.warn("exchangeCodeForSession fallido", {
      code: error.code,
      message: error.message,
    });

    // El enlace es bueno pero el `code` lo pidió OTRO navegador (alta en la app, correo abierto
    // en Safari). Supabase ya confirmó el correo; lo que falta es entrar. Si acá hay una sesión,
    // es de otra persona u otra cuenta: seguir a `next` la mostraría como si fuera la nueva.
    if (error.code === "bad_code_verifier") {
      return NextResponse.redirect(new URL(OTRO_NAVEGADOR, url.origin));
    }

    // Código ya consumido: el caso LEGÍTIMO es abrir dos veces el enlace del correo
    // —o el prefetch del cliente de correo adelantándose—, y ahí la sesión ya existe
    // de la primera vez. Antes se redirigía a `next` sin comprobar nada, así que un
    // `code` inventado con un `next` hostil servía de trampolín con la pinta de un
    // enlace nuestro. Ahora el pase lo da la SESIÓN, no el mensaje de error.
    const yaConsumido =
      error.status === 400 ||
      error.message?.toLowerCase().includes("already been used") ||
      error.message?.toLowerCase().includes("invalid grant");

    if (yaConsumido) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) return NextResponse.redirect(new URL(next, url.origin));
    }

    // Sin sesión y sin el verificador: mismo caso, en un navegador que nunca pidió el enlace.
    if (error.code === "pkce_code_verifier_not_found") {
      return NextResponse.redirect(new URL(OTRO_NAVEGADOR, url.origin));
    }

    return NextResponse.redirect(new URL(rutaDeError(next), url.origin));
  }

  await completarAlta(supabase);

  return NextResponse.redirect(new URL(next, url.origin));
}
