/**
 * GET/POST /api/market-data/refresco-rapido — refresco de los precios guardados. Cron, cada minuto.
 *
 * Cripto cada minuto; acciones y ETF cada 5 minutos con el mercado de Nueva York abierto y hasta 20
 * minutos después del cierre. Ver src/lib/market-data/refresco-rapido.ts. El colector por hora
 * (/api/market-data/dispatch) sigue igual: trae los máximos y es el respaldo.
 *
 * Acceso SOLO cron: Authorization: Bearer <CRON_SECRET> (lo manda Vercel Cron) o X-Cron-Secret.
 * Si no se pudo guardar ninguna cripto responde 502, para que la corrida se vea fallida en Vercel.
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
    const { refrescarPrecios } = await import("@/lib/market-data/refresco-rapido");
    const r = await refrescarPrecios();
    const ok = "omitido" in r || r.cripto.escritos > 0;
    return NextResponse.json({ ok, ...r }, { status: ok ? 200 : 502 });
  } catch (err) {
    const { status, body } = toSafeResponse(err);
    return NextResponse.json(body, { status });
  }
}

export const GET = handle;
export const POST = handle;
