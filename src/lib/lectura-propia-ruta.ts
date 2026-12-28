import "server-only";

import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { AppError, toSafeResponse } from "@/lib/errors";
import { CABECERA_PROPIA } from "@/lib/lectura-propia";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";

/** Datos de una persona: ni el navegador ni un intermediario los guardan. */
const SIN_GUARDAR = { "Cache-Control": "private, no-store" };

/**
 * La respuesta de una ruta que se pide con `leerPropio`. Comprueba quién pide ANTES de leer nada:
 * sin la cabecera propia, 403; sin sesión, 401; y recién ahí el límite por persona y la lectura.
 *
 * La cabecera hace falta porque leer también anota (día activo, avisos). Un enlace o una imagen de
 * otro sitio no puede ponerla, y un `fetch` ajeno que la ponga necesita un permiso (CORS) que la app
 * no da. Es lo que cubría Next en las acciones.
 */
export async function responderLecturaPropia(
  req: Request,
  nombre: string,
  leer: (user: User) => Promise<unknown>,
): Promise<NextResponse> {
  try {
    if (req.headers.get(CABECERA_PROPIA) !== "1") throw new AppError("FORBIDDEN");
    const user = isSupabaseConfigured() ? await getUser() : null;
    if (!user) throw new AppError("UNAUTHORIZED");
    const cupo = await rateLimit(`${nombre}:${user.id}`, RATE_LIMITS.lecturaPropia);
    if (!cupo.ok) throw new AppError("RATE_LIMITED");
    return NextResponse.json(await leer(user), { headers: SIN_GUARDAR });
  } catch (err) {
    const { status, body } = toSafeResponse(err);
    return NextResponse.json(body, { status, headers: SIN_GUARDAR });
  }
}
