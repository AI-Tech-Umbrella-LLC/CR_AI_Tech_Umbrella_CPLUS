/**
 * GET /api/push/diagnostico — si las llaves de push de ESTE despliegue sirven.
 *
 * Por proveedor (fcm, apns): si hay variables, si la llave firma y una prueba en vivo que no le envía
 * nada a nadie. Nunca devuelve una llave ni un token. Ver src/lib/push/diagnostico.ts.
 *
 * PROTEGIDO, mismo patrón que /api/market-data/diagnostico: X-Cron-Secret = CRON_SECRET o
 * Authorization: Bearer <CRON_SECRET>. Lo llama .github/workflows/push-diagnostico.yml, a mano.
 */
import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/security/cors";
import { cronAuthorized } from "@/lib/security/cron-auth";
import { toSafeResponse, AppError } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 30;
// Cada llamada tiene que probar las llaves de ahora, no servir una respuesta guardada.
export const dynamic = "force-dynamic";

function isAdminRequest(req: Request): boolean {
  return cronAuthorized(
    {
      authorization: req.headers.get("authorization"),
      xCronSecret: req.headers.get("x-cron-secret"),
    },
    process.env.CRON_SECRET,
  );
}

export async function GET(req: Request) {
  const cors = corsHeaders(req.headers.get("origin"));
  try {
    if (!isAdminRequest(req)) throw new AppError("UNAUTHORIZED");
    const { diagnosticarPush } = await import("@/lib/push/diagnostico");
    const diagnostico = await diagnosticarPush();
    return NextResponse.json(diagnostico, {
      headers: { ...cors, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const { status, body } = toSafeResponse(err);
    return NextResponse.json(body, { status, headers: cors });
  }
}

export function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get("origin")) });
}
