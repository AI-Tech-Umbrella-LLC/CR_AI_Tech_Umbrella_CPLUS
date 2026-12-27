/**
 * GET/POST /api/market-data/salud — ¿están al día los precios guardados? Cron, cada 5 minutos.
 *
 * Si envejecen registra PRECIOS_VIEJOS y manda un correo por incidente a OPS_ALERT_EMAIL, y otro
 * cuando se recuperan. Ver src/lib/market-data/vigilancia.ts.
 *
 * Acceso SOLO cron: Authorization: Bearer <CRON_SECRET> (lo manda Vercel Cron) o X-Cron-Secret.
 * Con precios viejos responde 503, para que la corrida se vea fallida en Vercel → Cron Jobs.
 */
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/security/cron-auth";
import { AppError, toSafeResponse } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  try {
    const autorizado = cronAuthorized(
      {
        authorization: req.headers.get("authorization"),
        xCronSecret: req.headers.get("x-cron-secret"),
      },
      process.env.CRON_SECRET,
    );
    if (!autorizado) throw new AppError("UNAUTHORIZED");
    const { vigilarPrecios } = await import("@/lib/market-data/vigilancia");
    const r = await vigilarPrecios();
    const ok = "omitido" in r || Object.values(r.salud).every((s) => s.estado !== "viejo");
    return NextResponse.json({ ok, ...r }, { status: ok ? 200 : 503 });
  } catch (err) {
    const { status, body } = toSafeResponse(err);
    return NextResponse.json(body, { status });
  }
}

export const GET = handle;
export const POST = handle;
