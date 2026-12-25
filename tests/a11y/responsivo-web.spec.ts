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

/**
 * Defectos que YA existían cuando se sumó este chequeo (CI del PR #1155, 25-dic-2026).
 * Memo decidió registrarlos y corregirlos en M4 u M8 (doc 16, F-9 y F-10). Mientras estén
 * aquí, la prueba exige que el defecto siga: si alguien lo arregla, falla para que se saque
 * de la lista. Todo lo demás de esa misma pantalla se sigue midiendo normal.
 */
const CONOCIDOS: Record<string, { hallazgo: string; tipo: "desborde" | "cortes" }> = {
  "/dashboard@320": { hallazgo: "F-9", tipo: "desborde" },
  "/gastos@320": { hallazgo: "F-9", tipo: "desborde" },
  "/transacciones@320": { hallazgo: "F-9", tipo: "desborde" },
  "/patrimonio@320": { hallazgo: "F-10", tipo: "cortes" },
};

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
        const conocido = CONOCIDOS[`${ruta.path}@${ancho}`];
        if (conocido) {
          test.info().annotations.push({ type: "defecto conocido", description: `${conocido.hallazgo} (doc 16)` });
          const sigue = conocido.tipo === "desborde" ? m.desborde > 1 : m.cortes.length > 0;
          expect.soft(sigue, `${conocido.hallazgo} ya no se reproduce: sacalo de CONOCIDOS`).toBe(true);
        }
        if (conocido?.tipo !== "desborde")
          expect.soft(m.desborde, "scroll horizontal (px de más)").toBeLessThanOrEqual(1);
        if (conocido?.tipo !== "cortes") expect.soft(m.cortes, "texto cortado sin elipsis").toEqual([]);
      } finally {
        await ctx.close();
      }
    });
  }
}
