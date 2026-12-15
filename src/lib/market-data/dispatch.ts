/**
 * Disparo del colector de mercado (`scripts/market-data-collect.ts`) en GitHub Actions.
 *
 * El colector corre en el runner de GitHub y no en Vercel porque desde Vercel CoinGecko no
 * responde (ver docs/market-data-feed.md). Pero el `schedule` de GitHub descarta la mayoría de
 * las corridas: en diciembre de 2026 corrió 1 vez por día o menos, con el cron puesto cada
 * hora. Un `workflow_dispatch` pedido por la API, en cambio, corre siempre. Así que Vercel Cron
 * pone el reloj (confiable) y GitHub pone la red (alcanza CoinGecko).
 *
 * Puro y testeable: recibe el token y `fetch`, no lee env.
 */

export const COLECTOR_REPO = "AI-Tech-Umbrella-LLC/CR_AI_Tech_Umbrella_CPLUS";
export const COLECTOR_WORKFLOW = "market-data-refresh.yml";

export type ResultadoDisparo =
  | { ok: true; status: number }
  | { ok: false; motivo: "sin-token" }
  | { ok: false; motivo: "github"; status: number; detalle: string };

/**
 * Pide a GitHub una corrida del workflow del colector sobre `main`.
 * Requiere un token con permiso "Actions: write" sobre el repo (fine-grained PAT).
 * GitHub responde 204 (o 200 con los datos de la corrida en la versión nueva de la API):
 * cualquier 2xx cuenta como disparado.
 */
export async function dispararColector(opts: {
  token: string | null | undefined;
  fetchImpl?: typeof fetch;
  repo?: string;
  workflow?: string;
  ref?: string;
}): Promise<ResultadoDisparo> {
  if (!opts.token) return { ok: false, motivo: "sin-token" };
  const f = opts.fetchImpl ?? fetch;
  const repo = opts.repo ?? COLECTOR_REPO;
  const workflow = opts.workflow ?? COLECTOR_WORKFLOW;
  const res = await f(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${opts.token}`,
        "Content-Type": "application/json",
        "User-Agent": "cartera-plus-cron",
      },
      body: JSON.stringify({ ref: opts.ref ?? "main" }),
    },
  );
  if (res.ok) return { ok: true, status: res.status };
  const detalle = (await res.text().catch(() => "")).slice(0, 300);
  return { ok: false, motivo: "github", status: res.status, detalle };
}
