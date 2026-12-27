/**
 * Volver con contexto (Experience 2.0, M6 · paso 16 · PR 3, doc 22, H-4) en un navegador de verdad:
 * desde Metas se entra a Cuenta y «Volver» regresa a Metas, no a Hoy. Sin historial (Cuenta abierta
 * directo) va al padre, Hoy, como siempre.
 *
 * Requiere el servidor con `NEXT_PUBLIC_M_SHELL_V2=1` (el job `E2E nav-v2`); con la bandera
 * apagada los casos se saltan solos.
 */
import { test, expect, type Browser, type BrowserContext } from "@playwright/test";

import { apareceA, irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const ANCHO = { width: 390, height: 844 };
const BARRA = ".m-shell nav.ms2-barra";

let banderaEncendida = false;

test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: ESTADO_SESION, viewport: ANCHO });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/m", ".m-shell");
  banderaEncendida = await apareceA(page, BARRA);
  await ctx.close();
});

test.beforeEach(() => {
  test.skip(!banderaEncendida, "requiere NEXT_PUBLIC_M_SHELL_V2=1 en el build del servidor");
});

const abiertos = new Set<BrowserContext>();
test.afterEach(async () => {
  for (const ctx of abiertos) await ctx.close().catch(() => {});
  abiertos.clear();
});

async function abrir(browser: Browser, ruta: string) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: ANCHO,
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  abiertos.add(ctx);
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, ruta, BARRA);
  return page;
}

test("desde Metas, Cuenta vuelve a Metas", async ({ browser }) => {
  const page = await abrir(browser, "/m/metas");
  const avatar = page.locator('a.mk-av[href="/m/perfil"]').first();
  test.skip(!(await apareceA(page, 'a.mk-av[href="/m/perfil"]', 5_000)), "Metas sin cabecera");
  await avatar.click();
  await expect(page).toHaveURL(/\/m\/perfil$/);
  const volver = page.locator("[data-volver-v2]");
  // Se vino de otra pantalla: ya no promete Hoy.
  await expect(volver).toHaveAttribute("aria-label", "Volver");
  await volver.click();
  await expect(page).toHaveURL(/\/m\/metas$/);
});

test("abierta directo, Cuenta vuelve al padre: Hoy", async ({ browser }) => {
  const page = await abrir(browser, "/m/perfil");
  const volver = page.getByRole("link", { name: "Volver a Hoy" });
  await expect(volver).toHaveAttribute("href", "/m");
  await volver.click();
  await expect(page).toHaveURL(/\/m$/);
});
