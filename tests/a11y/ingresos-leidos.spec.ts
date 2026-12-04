/**
 * Flujo · Ingresos — «Ingresos, leídos», corriendo. Las frases y los anchos se prueban puros
 * (`tests/unit/ingresos-lectura.test.ts`); acá va lo que solo existe en un navegador: que la
 * cabecera llega (viene por streaming), que hay UNA cifra grande, que la barra suma el ancho de
 * su carril y que nada desborda en un teléfono.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser } from "@playwright/test";

import { sinDesborde } from "./desborde";
import { irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const BLOQUE = "[data-ingresos-leidos]";

async function abrir(browser: Browser, ancho: number, alto = 900) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: alto },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/ingresos", `${BLOQUE} .kpi-hero-cifra`);
  return { ctx, page };
}

test("una sola cifra grande, con su veredicto escrito", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  await expect(page.locator(`${BLOQUE} .kpi-hero-cifra`)).toHaveCount(1);
  const frase = (await page.locator(`${BLOQUE} .ing-veredicto`).innerText()).trim();
  expect(frase, `frase: «${frase}»`).toMatch(
    /Falta|Faltan|Entró todo|no ten(ía|e) ingresos agendados/,
  );
  await ctx.close();
});

test("la barra «de dónde viene» llena su carril y se describe con palabras", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const barra = page.locator(`${BLOQUE} .ing-barra`);
  // La cuenta de CI tiene ingreso agendado en el mes en curso: si no hay barra, cambió la siembra.
  await expect(barra).toHaveCount(1);
  expect((await barra.getAttribute("aria-label")) ?? "").toMatch(/^De dónde viene: /);
  const m = await barra.evaluate((el) => {
    const carril = el.getBoundingClientRect();
    const tramos = [...el.children].map((c) => c.getBoundingClientRect());
    return {
      carril: carril.width,
      fin: Math.max(...tramos.map((t) => t.right)) - carril.left,
      n: tramos.length,
    };
  });
  expect(m.n).toBeGreaterThanOrEqual(1);
  // Los tramos suman 100 %: el último termina donde termina el carril (± el redondeo de los huecos).
  expect(Math.abs(m.fin - m.carril), `tramos hasta ${m.fin} de ${m.carril}`).toBeLessThan(6);
  // Y la leyenda nombra cada tramo.
  expect(await page.locator(`${BLOQUE} .ing-leyenda li`).count()).toBe(m.n);
  await ctx.close();
});

test("cada fuente dice su monto y su estado; la historia trae el mes en curso", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const filas = page.locator(`${BLOQUE} .ing-fuente`);
  expect(await filas.count()).toBeGreaterThanOrEqual(1);
  for (let i = 0; i < (await filas.count()); i++) {
    await expect(filas.nth(i).locator(".ing-fuente-monto")).toContainText(/\d/);
    await expect(filas.nth(i).locator(".ing-estado")).not.toHaveText("");
  }
  await expect(page.locator(`${BLOQUE} .ing-mes[data-en-curso]`)).toHaveCount(1);
  expect((await page.locator(`${BLOQUE} .ing-historia`).getAttribute("aria-label")) ?? "").toMatch(
    /^Ingreso por mes: /,
  );
  await ctx.close();
});

test("axe limpio, y en el teléfono nada desborda", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 390, 844);
  const r = await new AxeBuilder({ page }).include(BLOQUE).withTags(TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await sinDesborde(page, BLOQUE);
  await ctx.close();
});

/**
 * Las fuentes sembradas se llaman «Salario» y «Alquiler». Una de verdad puede llamarse «Salario de
 * Corporación de Supermercados Unidos de Centroamérica»: la tarjeta —hija de una grilla— tomaba el
 * ancho del texto y ensanchaba toda la página en el teléfono. Se le pone ese nombre a una fila
 * real (y a la leyenda, una referencia sin espacios) y se mide.
 */
test("un nombre de fuente larguísimo no ensancha la página", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 390, 844);
  await expect(page.locator(`${BLOQUE} .ing-fuente-nombre`).first()).toBeVisible();
  const m = await page.evaluate((sel) => {
    const bloque = document.querySelector(sel)!;
    const nombre = bloque.querySelector<HTMLElement>(".ing-fuente-nombre")!;
    nombre.textContent =
      "Salario de Corporación de Supermercados Unidos de Centroamérica y el Caribe, Sociedad Anónima";
    const enLeyenda = bloque.querySelector<HTMLElement>(".ing-leyenda-nombre");
    if (enLeyenda)
      enLeyenda.textContent = "TRANSFERENCIASINPE-MOVIL-88889999-REFERENCIA-20261203-000123456789";
    const monto = nombre.parentElement!.querySelector(".ing-fuente-monto")!.getBoundingClientRect();
    const tarjeta = nombre.closest(".card")!.getBoundingClientRect();
    const valor = enLeyenda?.parentElement?.querySelector(".ing-leyenda-valor");
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      derecha: Math.round(bloque.getBoundingClientRect().right),
      ancho: window.innerWidth,
      recortado: nombre.scrollWidth > nombre.clientWidth,
      montoAdentro: monto.right <= tarjeta.right && monto.width > 0,
      // La cifra de la leyenda no parte renglón: mide UNA línea de alto.
      lineasDelValor: valor
        ? Math.round(
            valor.getBoundingClientRect().height / parseFloat(getComputedStyle(valor).lineHeight),
          )
        : 1,
    };
  }, BLOQUE);
  await sinDesborde(page, BLOQUE);
  expect(m.recortado, "el nombre largo debe recortarse con puntos suspensivos").toBe(true);
  expect(m.montoAdentro, "el monto se sigue viendo entero").toBe(true);
  expect(m.lineasDelValor).toBe(1);
  await ctx.close();
});
