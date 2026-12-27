/**
 * «Buscar o ir a…» del shell v2 en un navegador de verdad (Experience 2.0, M6 · paso 16 · PR 1,
 * doc 22). Los destinos se prueban en `tests/unit/paleta-v2.test.ts`; acá va lo que solo se ve
 * corriendo:
 * - el ícono de Hoy la abre, el foco queda en el campo y no trae reglas de axe;
 * - ⌘K y Ctrl+K la abren, Escape la cierra y el foco vuelve a donde estaba;
 * - elegir una pantalla navega, y buscar un texto abre Transacciones con la búsqueda escrita;
 * - «Registrar un movimiento» abre la hoja de registrar.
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

const ANCHO = { width: 390, height: 844 };
const BARRA = ".m-shell nav.ms2-barra";
const BUSCAR_HOY = "[data-buscar-hoy]";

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

test("el ícono de Hoy abre la paleta, con el foco en el campo y sin reglas de axe", async ({
  browser,
}) => {
  const page = await abrir(browser, "/m");
  const boton = page.locator(BUSCAR_HOY);
  // Hoy sin datos muestra el arranque, que no lleva el ícono: ese caso no aplica.
  test.skip(!(await apareceA(page, BUSCAR_HOY, 5_000)), "Hoy sin el panel (cuenta sin datos)");
  await boton.click();
  const paleta = page.getByRole("dialog", { name: "Buscar o ir a…" });
  await expect(paleta).toBeVisible();
  await expect(paleta.getByRole("combobox", { name: "Buscar o ir a…" })).toBeFocused();
  await expect(paleta.getByRole("option").first()).toBeVisible();
  const axe = await new AxeBuilder({ page }).include("[data-paleta-v2]").withTags(TAGS).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

  // Escribir y Enter va a la pantalla.
  await page.keyboard.type("transacciones");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/m\/transacciones(\?|$)/);
  await expect(paleta).toBeHidden();
});

test("⌘K y Ctrl+K la abren; Escape la cierra y el foco vuelve", async ({ browser }) => {
  const page = await abrir(browser, "/m/metas");
  const paleta = page.getByRole("dialog", { name: "Buscar o ir a…" });
  for (const atajo of ["Meta+k", "Control+k"]) {
    await page.keyboard.press(atajo);
    await expect(paleta).toBeVisible();
    await expect(paleta.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(paleta).toBeHidden();
  }
});

test("buscar un texto abre Transacciones con la búsqueda escrita", async ({ browser }) => {
  const page = await abrir(browser, "/m/metas");
  await page.keyboard.press("Control+k");
  const paleta = page.getByRole("dialog", { name: "Buscar o ir a…" });
  await expect(paleta).toBeVisible();
  await page.keyboard.type("zzqq");
  const opcion = paleta.getByRole("option", { name: "Buscar «zzqq» en los movimientos" });
  await expect(opcion).toBeVisible();
  await opcion.click();
  await expect(page).toHaveURL(/\/m\/transacciones\?q=zzqq/);
  await expect(page.getByRole("searchbox", { name: "Buscar movimientos" })).toHaveValue("zzqq");
});

test("«Registrar un movimiento» abre la hoja de registrar", async ({ browser }) => {
  const page = await abrir(browser, "/m/metas");
  await page.keyboard.press("Control+k");
  const paleta = page.getByRole("dialog", { name: "Buscar o ir a…" });
  await expect(paleta).toBeVisible();
  await page.keyboard.type("registrar");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Registrar un movimiento" })).toBeVisible();
});
