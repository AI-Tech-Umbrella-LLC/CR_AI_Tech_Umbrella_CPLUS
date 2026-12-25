/**
 * Responsivo · `/m` v2 (Experience 2.0, doc 16).
 *
 * Las pantallas principales del teléfono a 320 y 390 px: sin scroll horizontal y sin texto
 * cortado sin elipsis. Requiere el build con `NEXT_PUBLIC_M_SHELL_V2=1` (job E2E nav-v2);
 * sin la bandera se salta diciéndolo, y `verificar-bandera-nav.mjs` hace fallar ese job si
 * llegara a saltarse allí.
 */
import { expect, test } from "@playwright/test";

import { apareceA, irA } from "./navegar";
import { congelarReloj } from "./reloj";
import { medirResponsivo } from "./responsivo";

const ANCHOS = [320, 390];
const RUTAS = ["/m", "/m/gastos", "/m/metas", "/m/deudas", "/m/inversiones", "/m/patrimonio", "/m/configurar"];
const BARRA = ".m-shell nav.ms2-barra";

let banderaEncendida = false;

test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/m", ".m-shell");
  banderaEncendida = await apareceA(page, BARRA);
  await ctx.close();
});

test.beforeEach(() => {
  test.skip(!banderaEncendida, "requiere NEXT_PUBLIC_M_SHELL_V2=1 en el build del servidor");
});

for (const ruta of RUTAS) {
  for (const ancho of ANCHOS) {
    test(`${ruta} a ${ancho} px: sin scroll horizontal ni texto cortado`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      try {
        await congelarReloj(page);
        await irA(page, ruta, ".m-shell");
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
