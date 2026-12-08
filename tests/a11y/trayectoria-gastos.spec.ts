/**
 * Flujo · Gastos — la trayectoria del mes dice LO MISMO que el titular de Hoy · Panel.
 *
 * El recorrido que justifica la tarjeta es de dos pantallas: la persona lee en el panel «vas X por
 * encima del ritmo» y entra a Gastos a ver por qué. Si ahí encuentra otra frase, u otro gráfico,
 * deja de creerle a las dos. Este spec abre las dos pantallas en la misma sesión y las compara.
 */
import { test, expect, type Browser } from "@playwright/test";

import { irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const TARJETA = "[data-trayectoria-mes]";

async function sesion(browser: Browser, ancho: number, alto: number) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: alto },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  return { ctx, page };
}

test("la misma frase en el panel y en Gastos", async ({ browser }) => {
  const { ctx, page } = await sesion(browser, 1280, 900);
  await irA(page, "/dashboard", "[data-hoy-panel] .hoy-veredicto");
  const enPanel = (await page.locator("[data-hoy-panel] .hoy-veredicto").innerText()).trim();
  // La cuenta de CI tiene presupuesto en el mes en curso: el panel habla de ritmo y la tarjeta
  // existe. Si esto falla, lo que cambió es la siembra, no la tarjeta.
  expect(enPanel, `frase del panel: «${enPanel}»`).not.toMatch(/no tiene presupuesto/);

  await irA(page, "/gastos", `${TARJETA} .ritmo-veredicto`);
  const enGastos = (await page.locator(`${TARJETA} .ritmo-veredicto`).innerText()).trim();
  expect(enGastos).toBe(enPanel);
  await ctx.close();
});

test("la trayectoria trae su gráfico con tabla, día por día", async ({ browser }) => {
  const { ctx, page } = await sesion(browser, 1280, 900);
  await irA(page, "/gastos", `${TARJETA} figure.cf`);
  const marco = page.locator(`${TARJETA} figure.cf`);
  await expect(marco).toHaveCount(1);
  await expect(marco).toHaveAttribute("data-estado", "datos");
  const filas = await marco.locator("table.cf-tabla tbody tr").count();
  expect(filas, `filas de la tabla: ${filas}`).toBeGreaterThanOrEqual(28);
  expect(filas).toBeLessThanOrEqual(31);
  await ctx.close();
});

test("dice contra qué se mide: lo gastado y el presupuesto", async ({ browser }) => {
  const { ctx, page } = await sesion(browser, 1280, 900);
  await irA(page, "/gastos", `${TARJETA} .ritmo-detalle`);
  const detalle = (await page.locator(`${TARJETA} .ritmo-detalle`).innerText()).trim();
  expect(detalle, `detalle: «${detalle}»`).toMatch(/^Gastado .+ de .+ presupuestados/);
  await ctx.close();
});

test("en el teléfono no desborda a lo ancho", async ({ browser }) => {
  const { ctx, page } = await sesion(browser, 390, 844);
  await irA(page, "/gastos", TARJETA);
  const m = await page.evaluate((sel) => {
    const r = document.querySelector(sel)!.getBoundingClientRect();
    return {
      derecha: Math.round(r.right),
      ancho: window.innerWidth,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, TARJETA);
  expect(m.derecha, `la tarjeta termina en ${m.derecha} de ${m.ancho}`).toBeLessThanOrEqual(
    m.ancho,
  );
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  await ctx.close();
});
