/**
 * GET/POST /api/market-data/dispatch — cron de Vercel que dispara el colector de mercado en
 * GitHub Actions (ver src/lib/market-data/dispatch.ts para el porqué).
 *
 * Acceso SOLO cron: Authorization: Bearer <CRON_SECRET> (lo manda Vercel Cron) o X-Cron-Secret.
 * Necesita GITHUB_DISPATCH_TOKEN (fine-grained PAT, "Actions: write" sobre el repo). Si falta o
 * GitHub rechaza el pedido responde 5xx, para que la corrida se vea fallida en Vercel → Cron Jobs.
 */
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/security/cron-auth";
import { logger } from "@/lib/logger";
import { dispararColector } from "@/lib/market-data/dispatch";

export const runtime = "nodejs";

async function handle(req: Request) {
  const autorizado = cronAuthorized(
    {
      authorization: req.headers.get("authorization"),
      xCronSecret: req.headers.get("x-cron-secret"),
    },
    process.env.CRON_SECRET,
  );
  if (!autorizado) return NextResponse.json({ ok: false }, { status: 401 });

  try {
    const r = await dispararColector({ token: process.env.GITHUB_DISPATCH_TOKEN });
    if (r.ok) {
      logger.info("market-data: colector disparado en GitHub", { status: r.status });
      return NextResponse.json({ ok: true, status: r.status });
    }
    if (r.motivo === "sin-token") {
      logger.warn("market-data: falta GITHUB_DISPATCH_TOKEN, el colector no se disparó");
      return NextResponse.json({ ok: false, motivo: r.motivo }, { status: 503 });
    }
    logger.error("market-data: GitHub rechazó el disparo del colector", {
      status: r.status,
      detalle: r.detalle,
    });
    return NextResponse.json({ ok: false, motivo: r.motivo, status: r.status }, { status: 502 });
  } catch (err) {
    logger.error("market-data: el disparo del colector falló", {
      message: err instanceof Error ? err.message : "?",
    });
    return NextResponse.json({ ok: false, motivo: "error" }, { status: 502 });
  }
}

export const GET = handle;
export const POST = handle;
