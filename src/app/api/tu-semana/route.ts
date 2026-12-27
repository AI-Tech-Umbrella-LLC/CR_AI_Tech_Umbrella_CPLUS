/**
 * GET /api/tu-semana — el resumen semanal de la hoja «Tu semana» de Flujo · Resumen (`/m` v2).
 *
 * Es una ruta y no una acción de servidor por el peso: el motor de acciones trae los módulos con
 * gráficos, y una acción importada desde la pantalla los sumaría a su JS de arranque. Con la
 * bandera apagada responde 404 sin leer nada.
 */
import { NextResponse } from "next/server";

import { assertPlanActivo } from "@/lib/auth/feature-gate";
import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { AppError, toSafeResponse } from "@/lib/errors";
import { tuSemanaEnabled } from "@/lib/flags";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export const runtime = "nodejs";

const SIN_CACHE = { "Cache-Control": "private, no-store" };

export async function GET() {
  if (!tuSemanaEnabled()) return new NextResponse(null, { status: 404 });
  try {
    const user = await getUser();
    if (!user || !isSupabaseConfigured()) throw new AppError("UNAUTHORIZED");
    await assertPlanActivo();
    const cupo = await rateLimit(`tu-semana:${user.id}`, RATE_LIMITS.default);
    if (!cupo.ok) throw new AppError("RATE_LIMITED");

    const { getTuSemanaV2 } = await import("@/app/(mobile)/m/lib/tu-semana-datos");
    return NextResponse.json(await getTuSemanaV2(), { headers: SIN_CACHE });
  } catch (err) {
    const { status, body } = toSafeResponse(err);
    return NextResponse.json(body, { status, headers: SIN_CACHE });
  }
}
