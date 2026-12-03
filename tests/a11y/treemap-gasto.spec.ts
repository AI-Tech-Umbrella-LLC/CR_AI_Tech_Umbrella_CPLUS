/**
 * Flujo · Gastos — el treemap «Dónde se fue el gasto», en un navegador de verdad.
 *
 * La geometría y el contraste se prueban puros en `tests/unit/treemap-gasto.test.ts`. Acá va lo
 * que solo existe corriendo: que las cajas calculadas caen donde se calcularon, que se entra a un
 * grupo con el ratón Y con el teclado, que la tabla sigue al nivel, y que en un teléfono la fila
 * de botones se desliza en vez de ensanchar la tarjeta.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser, type Page } from "@playwright/test";

import { irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const TARJETA = "[data-treemap-gasto]";
/** Tejas a la vista: las ocultas siguen en el DOM (son las mismas en los dos niveles). */
const TEJAS = `${TARJETA} .tmg-teja:not([data-oculta])`;

async function abrir(browser: Browser, ancho: number, alto = 900) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: alto },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  // Las tejas se pintan cuando el lienzo ya midió su ancho: son lo que este spec mide.
  await irA(page, "/gastos?range=3m", `${TARJETA} .tmg-teja`);
  return { ctx, page };
}

/** Cuántas cajas visibles se salen del lienzo (0 es lo único aceptable). */
async function fueraDelLienzo(page: Page) {
  return page.evaluate((sel) => {
    const tarjeta = document.querySelector(sel)!;
    const l = tarjeta.querySelector(".tmg-lienzo")!.getBoundingClientRect();
    return [
      ...tarjeta.querySelectorAll(".tmg-teja:not([data-oculta]), .tmg-banda:not([data-oculta])"),
    ].filter((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.left < l.left - 0.5 ||
        r.right > l.right + 0.5 ||
        r.top < l.top - 0.5 ||
        r.bottom > l.bottom + 0.5
      );
    }).length;
  }, TARJETA);
}

test("dibuja el gasto: grupos con sus sobres, todo dentro del lienzo", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  // La cuenta de CI tiene gasto en varios grupos: si esto falla, cambió la siembra.
  expect(await page.locator(`${TARJETA} .tmg-banda`).count()).toBeGreaterThanOrEqual(2);
  expect(await page.locator(TEJAS).count()).toBeGreaterThanOrEqual(3);
  expect(await fueraDelLienzo(page)).toBe(0);
  // Al menos un grupo y un sobre llevan su nombre escrito: el color no va solo.
  expect(await page.locator(`${TARJETA} .tmg-banda-nombre`).count()).toBeGreaterThanOrEqual(1);
  expect(await page.locator(`${TARJETA} .tmg-teja-nombre`).count()).toBeGreaterThanOrEqual(1);
  await ctx.close();
});

test("la tabla dice todo lo que el gráfico dibuja, con filas únicas", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  const marco = page.locator(`${TARJETA} figure.cf`);
  await expect(marco).toHaveAttribute("data-estado", "datos");
  const primeras = await marco.locator("table.cf-tabla tbody tr th").allTextContents();
  const tejas = await page.locator(`${TARJETA} .tmg-teja`).count();
  expect(primeras.length, "una fila por sobre").toBe(tejas);
  expect(new Set(primeras).size, `filas repetidas: ${primeras.join(" · ")}`).toBe(primeras.length);
  await ctx.close();
});

test("con el ratón: un clic en un rectángulo entra a su grupo; «Todos» vuelve", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const tarjeta = page.locator(TARJETA);
  const antes = await page.locator(TEJAS).count();
  await expect(tarjeta).toHaveAttribute("data-grupo", "");

  await page.locator(TEJAS).first().click();
  await expect(tarjeta).not.toHaveAttribute("data-grupo", "");
  const activo = tarjeta.locator('.tmg-grupo[aria-pressed="true"]');
  await expect(activo).toHaveCount(1);
  expect(await activo.innerText()).not.toMatch(/^Todos/);
  // Adentro solo quedan los sobres de ese grupo, sin bandas, y siguen dentro del lienzo.
  expect(await page.locator(TEJAS).count()).toBeLessThanOrEqual(antes);
  await expect(page.locator(`${TARJETA} .tmg-banda:not([data-oculta])`)).toHaveCount(0);
  expect(await fueraDelLienzo(page)).toBe(0);

  await tarjeta.getByRole("button", { name: "Todos" }).click();
  await expect(tarjeta).toHaveAttribute("data-grupo", "");
  expect(await page.locator(TEJAS).count()).toBe(antes);
  await ctx.close();
});

test("con el teclado: los botones de grupo hacen lo mismo, y la tabla sigue al nivel", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const tarjeta = page.locator(TARJETA);
  const botones = tarjeta.locator(".tmg-grupo");
  // «Todos» más un botón por grupo.
  expect(await botones.count()).toBe((await tarjeta.locator(".tmg-banda").count()) + 1);

  const primero = botones.nth(1);
  const nombre = (await primero.innerText()).replace(/\s*[\d<][\d.,\s<]*%\s*$/, "").trim();
  await primero.focus();
  await page.keyboard.press("Enter");
  await expect(primero).toHaveAttribute("aria-pressed", "true");
  await expect(tarjeta).not.toHaveAttribute("data-grupo", "");
  await expect(tarjeta.locator("table.cf-tabla caption")).toHaveText(
    `Gasto de ${nombre}, por sobre`,
  );
  const filas = await tarjeta.locator("table.cf-tabla tbody tr").count();
  expect(filas).toBe(await page.locator(TEJAS).count());

  // Volver a pulsar el grupo activo sale, igual que «Todos».
  await page.keyboard.press("Enter");
  await expect(primero).toHaveAttribute("aria-pressed", "false");
  await expect(tarjeta).toHaveAttribute("data-grupo", "");
  await ctx.close();
});

test("el dibujo no mete nada focalizable ni se lee dos veces", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  const lienzo = page.locator(`${TARJETA} .tmg-lienzo`);
  await expect(lienzo).toHaveAttribute("aria-hidden", "true");
  expect(await lienzo.locator("button, a, [tabindex]").count()).toBe(0);
  const r = await new AxeBuilder({ page }).include(TARJETA).withTags(TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await ctx.close();
});

test("en el teléfono: los botones se deslizan en una fila y nada ensancha la página", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 390, 844);
  const m = await page.evaluate((sel) => {
    const tarjeta = document.querySelector(sel)!;
    const carril = tarjeta.querySelector(".tmg-grupos")!;
    const tops = [...carril.querySelectorAll(".tmg-grupo")].map((b) =>
      Math.round(b.getBoundingClientRect().top),
    );
    return {
      filas: new Set(tops).size,
      tarjeta: Math.round(tarjeta.getBoundingClientRect().right),
      ancho: window.innerWidth,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, TARJETA);
  expect(m.filas, "los botones de grupo van en una sola fila").toBe(1);
  expect(m.tarjeta, `la tarjeta termina en ${m.tarjeta} de ${m.ancho}`).toBeLessThanOrEqual(
    m.ancho,
  );
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(await fueraDelLienzo(page)).toBe(0);
  await ctx.close();
});

test("en oscuro también: el texto de las cajas contrasta (axe)", async ({ browser }) => {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/gastos?range=3m", `${TARJETA} .tmg-teja`);
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  // El dibujo va `aria-hidden` y axe no mide contraste ahí: se le quita SOLO para esta medición,
  // que es justamente la del texto de las cajas.
  await page.evaluate((sel) => {
    document.querySelector(`${sel} .tmg-lienzo`)!.removeAttribute("aria-hidden");
  }, TARJETA);
  const r = await new AxeBuilder({ page })
    .include(`${TARJETA} .tmg-lienzo`)
    .withRules(["color-contrast"])
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await ctx.close();
});
