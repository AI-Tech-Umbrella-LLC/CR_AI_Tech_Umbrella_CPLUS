/**
 * vercel.json — crons de Vercel.
 *
 * Desde que el proyecto está en Vercel Pro, los crons sub-diarios (poll de correo, recordatorio
 * diario, alertas de precio) los dispara Vercel Cron en vez de GitHub Actions. Este test fija ese
 * contrato: que estén, que no haya duplicados y que no se pase el límite del plan.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

type Cron = { path: string; schedule: string };

const crons: Cron[] = JSON.parse(
  readFileSync(path.join(process.cwd(), "vercel.json"), "utf8"),
).crons;

const WORKFLOWS_MOVIDOS = [
  "email-ingest-poll",
  "price-alerts",
  "rhythm-daily-reminder",
  "market-data-refresh",
];

describe("vercel.json crons", () => {
  it("incluye los crons sub-diarios que antes corrían en GitHub Actions", () => {
    expect(crons).toContainEqual({ path: "/api/ingest/email/poll", schedule: "*/5 * * * *" });
    expect(crons).toContainEqual({ path: "/api/ingest/email/poll?expunge=1", schedule: "22 5 * * *" });
    expect(crons).toContainEqual({ path: "/api/rhythm/diario", schedule: "0 * * * *" });
    expect(crons).toContainEqual({
      path: "/api/investments/price-alerts?kinds=price",
      schedule: "*/15 * * * *",
    });
  });

  it("dispara el colector de mercado desde Vercel (GitHub ya no lo agenda)", () => {
    expect(crons).toContainEqual({ path: "/api/market-data/dispatch", schedule: "17 * * * *" });
  });

  it("refresca los precios guardados cada minuto, además del colector por hora", () => {
    expect(crons).toContainEqual({ path: "/api/market-data/refresco-rapido", schedule: "* * * * *" });
  });

  it("vigila cada 5 minutos que los precios guardados estén al día", () => {
    expect(crons).toContainEqual({ path: "/api/market-data/salud", schedule: "*/5 * * * *" });
  });

  it("no repite el mismo path con el mismo schedule", () => {
    const keys = crons.map((c) => `${c.path} ${c.schedule}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("no pasa el límite de 100 crons por proyecto de Vercel Pro", () => {
    expect(crons.length).toBeLessThanOrEqual(100);
  });

  it.each(WORKFLOWS_MOVIDOS)("el workflow %s ya no tiene schedule (solo disparo manual)", (wf) => {
    const yml = readFileSync(path.join(process.cwd(), `.github/workflows/${wf}.yml`), "utf8");
    expect(yml).not.toMatch(/^\s*schedule:/m);
    expect(yml).toMatch(/workflow_dispatch:/);
  });
});
