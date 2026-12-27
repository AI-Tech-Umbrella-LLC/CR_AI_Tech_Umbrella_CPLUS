/**
 * Atajos de teclado del shell v2 en un navegador de verdad (Experience 2.0, M6 · paso 16 · PR 4,
 * doc 22). La lógica se prueba en `tests/unit/atajos-v2.test.ts`; acá va lo que solo se ve
 * corriendo:
 * - «?» abre la lista de atajos, sin reglas de axe, y Escape la cierra;
 * - «N» abre la hoja de registrar, y mientras esa hoja está abierta «n» no hace nada;
 * - con el foco en el campo de la paleta, «n» se escribe.
 *
 * Requiere el servidor con `NEXT_PUBLIC_M_SHELL_V2=1` (el job `E2E nav-v2`); con la bandera
 * apagada los casos se saltan solos.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser, type BrowserContext } from "@playwright/test";

import { apareceA, irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";
import { TAGS } from "./etiquetas-axe";

const ANCHO = { width: 1280, height: 800 };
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

test("«?» abre la lista de atajos y Escape la cierra", async ({ browser }) => {
  const page = await abrir(browser, "/m/metas");
  await page.keyboard.press("Shift+Slash");
  const lista = page.getByRole("dialog", { name: "Atajos de teclado" });
  await expect(lista).toBeVisible();
  await expect(lista.getByText("Registrar un movimiento")).toBeVisible();
  const axe = await new AxeBuilder({ page }).include("[data-atajos-v2]").withTags(TAGS).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(lista).toBeHidden();
});

test("«N» abre la hoja de registrar, y con la hoja abierta es una letra", async ({ browser }) => {
  const page = await abrir(browser, "/m/transacciones");
  await page.keyboard.press("n");
  const hoja = page.getByRole("dialog", { name: "Registrar un movimiento" });
  await expect(hoja).toBeVisible();
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("en el campo de la paleta, «n» se escribe", async ({ browser }) => {
  const page = await abrir(browser, "/m/metas");
  await page.keyboard.press("Control+k");
  const campo = page.getByRole("combobox", { name: "Buscar o ir a…" });
  await expect(campo).toBeFocused();
  await page.keyboard.type("n");
  await expect(campo).toHaveValue("n");
  await expect(page.getByRole("dialog", { name: "Registrar un movimiento" })).toHaveCount(0);
});
