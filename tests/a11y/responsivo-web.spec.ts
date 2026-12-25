/**
 * Responsivo · web (Experience 2.0, doc 16).
 *
 * Las pantallas web principales a 320, 390 y 1280 px: sin scroll horizontal y sin texto
 * cortado sin elipsis. Corre en E2E a11y (repartido en sus dos partes) con la sesión de la
 * cuenta E2E y el reloj congelado, igual que el resto de los specs.
 *
 * `RESPONSIVO_SOLO_PUBLICAS=1` limita a las rutas públicas, para correrlo en local sin base.
 */
import { expect, test } from "@playwright/test";

import { irA } from "./navegar";
import { congelarReloj } from "./reloj";
import { medirResponsivo } from "./responsivo";

const ANCHOS = [320, 390, 1280];
const RUTAS: { path: string; auth: boolean; listo: string }[] = [
  { path: "/", auth: false, listo: "body" },
  { path: "/faqs", auth: false, listo: "body" },
  { path: "/login", auth: false, listo: "body" },
  { path: "/dashboard", auth: true, listo: "main" },
  { path: "/gastos", auth: true, listo: "main" },
  { path: "/transacciones", auth: true, listo: "main" },
  { path: "/patrimonio", auth: true, listo: "main" },
  { path: "/configuracion", auth: true, listo: "main" },
];
const solo = process.env.RESPONSIVO_SOLO_PUBLICAS === "1";

for (const ruta of RUTAS.filter((r) => !solo || !r.auth)) {
  for (const ancho of ANCHOS) {
    test(`${ruta.path} a ${ancho} px: sin scroll horizontal ni texto cortado`, async ({ browser }) => {
      const ctx = await browser.newContext({
        ...(ruta.auth ? {} : { storageState: { cookies: [], origins: [] } }),
        viewport: { width: ancho, height: 900 },
        reducedMotion: "reduce",
      });
      const page = await ctx.newPage();
      try {
        await congelarReloj(page);
        await irA(page, ruta.path, ruta.listo);
        await page.waitForTimeout(400);
        const m = await medirResponsivo(page);
        expect.soft(m.desborde, "scroll horizontal (px de más)").toBeLessThanOrEqual(1);
        expect.soft(m.cortes, "texto cortado sin elipsis").toEqual([]);
      } finally {
        await ctx.close();
      }
    });
  }
}
