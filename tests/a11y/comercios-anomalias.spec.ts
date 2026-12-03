/**
 * Flujo · Gastos — «A quién le pagaste este mes» y «Lo que se salió de lo normal», corriendo.
 *
 * Las filas y las frases se prueban puras (`tests/unit/gasto-analitica-lectura.test.ts`). Acá va
 * lo que solo se ve en un navegador: que la sección llega (viene por streaming), que cada barra
 * tiene su número escrito al lado, que las anomalías son enlaces de verdad y que nada desborda.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser } from "@playwright/test";

import { irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const SECCION = "[data-gasto-analitica]";

async function abrir(browser: Browser, ancho: number, alto = 900) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: alto },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/gastos", SECCION);
  return { ctx, page };
}

test("las dos tarjetas llegan, cada una con su título", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  await expect(page.locator(`${SECCION} [data-comercios] .card-title`)).toHaveText(
    "A quién le pagaste este mes",
  );
  await expect(page.locator(`${SECCION} [data-anomalias] .card-title`)).toHaveText(
    "Lo que se salió de lo normal",
  );
  await ctx.close();
});

test("cada comercio lleva su monto y su parte escritos; la barra no es el dato", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const filas = page.locator(`${SECCION} [data-comercios] .gan-fila`);
  const n = await filas.count();
  // La cuenta de CI se siembra con comercios (chore/demo-comercios): si no hay filas, cambió eso.
  expect(n, "no hay comercios en la cuenta de CI").toBeGreaterThanOrEqual(3);
  const montos: number[] = [];
  for (let i = 0; i < n; i++) {
    const fila = filas.nth(i);
    await expect(fila.locator(".gan-nombre")).not.toHaveText("");
    const monto = await fila.locator(".gan-monto").innerText();
    expect(monto).toMatch(/\d/);
    await expect(fila.locator(".gan-sub")).toContainText("% del gasto");
    await expect(fila.locator(".gan-barra")).toHaveAttribute("aria-hidden", "true");
    montos.push(Number(monto.replace(/[^\d]/g, "")));
  }
  // De mayor a menor: es un ranking.
  for (let i = 1; i < montos.length; i++) {
    expect(montos[i]!, montos.join(" ≥ ")).toBeLessThanOrEqual(montos[i - 1]!);
  }
  await ctx.close();
});

test("las anomalías, si hay, llevan a los movimientos de su categoría; si no, se dice", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const tarjeta = page.locator(`${SECCION} [data-anomalias]`);
  const enlaces = tarjeta.locator("a.gan-anomalia");
  if ((await enlaces.count()) === 0) {
    await expect(tarjeta.locator(".gan-vacio")).toHaveText("Nada fuera de lo normal este mes.");
  } else {
    for (const href of await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute("href")))) {
      expect(href).toMatch(/^\/transacciones\?cat=/);
    }
  }
  await ctx.close();
});

test("axe limpio, y en el teléfono nada desborda", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 390, 844);
  const r = await new AxeBuilder({ page }).include(SECCION).withTags(TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  const m = await page.evaluate((sel) => {
    const s = document.querySelector(sel)!.getBoundingClientRect();
    return {
      derecha: Math.round(s.right),
      ancho: window.innerWidth,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, SECCION);
  expect(m.derecha).toBeLessThanOrEqual(m.ancho);
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  await ctx.close();
});
