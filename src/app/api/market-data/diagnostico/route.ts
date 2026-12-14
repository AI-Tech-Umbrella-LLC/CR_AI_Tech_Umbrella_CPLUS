/**
 * GET /api/market-data/diagnostico — qué proveedores de precios alcanza ESTE despliegue.
 *
 * Por proveedor (coingecko, binance, coinbase, finnhub, alphavantage, yahoo): status HTTP, ms,
 * precio de un símbolo de prueba y si hay llave (true/false, nunca el valor). Más el plan de
 * CoinGecko y VERCEL_REGION. Ver src/lib/market-data/diagnostico.ts.
 *
 * PROTEGIDO, mismo patrón que /api/ai/health: X-Cron-Secret = CRON_SECRET o
 * Authorization: Bearer <CRON_SECRET>. Lo llama .github/workflows/market-data-smoke.yml.
 */
import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/security/cors";
import { cronAuthorized } from "@/lib/security/cron-auth";
import { toSafeResponse, AppError } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 30;
// Cada llamada tiene que medir la red de ahora, no servir una respuesta guardada.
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
    const { diagnosticarProveedores } = await import("@/lib/market-data/diagnostico");
    const diagnostico = await diagnosticarProveedores();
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
