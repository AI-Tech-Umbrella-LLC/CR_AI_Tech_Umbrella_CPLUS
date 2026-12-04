/**
 * Flujo · Resumen del mes, corriendo. Las frases, los porcentajes y las alturas se prueban puros
 * (`tests/unit/resumen-del-mes.test.ts`); acá va lo que solo existe en un navegador: que la
 * cabecera llega (viene por streaming), que hay UNA cifra grande, que cada barra dice su número
 * al lado, que el mes en curso se distingue sin depender del color y que nada desborda en un
 * teléfono.
 *
 * `/mi-base-financiera` está fuera del diff visual (inestable desde #936), así que esta spec es
 * lo único que vigila la pantalla en CI: por eso mide geometría, no solo presencia.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser } from "@playwright/test";

import { sinDesborde } from "./desborde";
import { irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const BLOQUE = "[data-resumen-del-mes]";

async function abrir(
  browser: Browser,
  ancho: number,
  alto = 900,
  esquema: "light" | "dark" = "light",
) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: alto },
    colorScheme: esquema,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/mi-base-financiera", `${BLOQUE} .kpi-hero-cifra`);
  return { ctx, page };
}

test("una sola cifra grande, con su veredicto escrito", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  await expect(page.locator(`${BLOQUE} .kpi-hero-cifra`)).toHaveCount(1);
  const frase = (await page.locator(`${BLOQUE} .rdm-veredicto`).innerText()).trim();
  // Las tres lecturas posibles del motor (más / menos / igual) o el mes sin movimientos.
  expect(frase, `frase: «${frase}»`).toMatch(
    /^(Entró más de lo que salió|Salió más de lo que entró|Entró lo mismo que salió|Todavía no hay movimientos)/,
  );
  await ctx.close();
});

test("ingresos y gastos: cada barra con su número al lado y su puerta a la pantalla que la explica", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  for (const [cual, ruta] of [
    ["ingresos", "/ingresos"],
    ["gastos", "/gastos"],
  ] as const) {
    const avance = page.locator(`${BLOQUE} [data-avance="${cual}"]`);
    await expect(avance).toHaveCount(1);
    await expect(avance.locator(".rdm-valor")).toContainText(/\d/);
    await expect(avance.locator(".rdm-nombre")).toHaveAttribute("href", ruta);
    // La barra es decoración (el número está escrito): fuera del árbol de accesibilidad…
    await expect(avance.locator(".rdm-barra")).toHaveAttribute("aria-hidden", "true");
    // …y el relleno nunca se sale de su carril.
    const m = await avance.locator(".rdm-barra").evaluate((el) => {
      const carril = el.getBoundingClientRect();
      const relleno = el.querySelector("i")!.getBoundingClientRect();
      return { carril: carril.width, relleno: relleno.width, sale: relleno.right - carril.right };
    });
    expect(m.carril).toBeGreaterThan(80);
    expect(m.sale, `${cual}: el relleno sale ${m.sale} px del carril`).toBeLessThanOrEqual(0.5);
  }
  await ctx.close();
});

test("la marca de hoy cae dentro de la barra de gastos y se explica con palabras", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const gastos = page.locator(`${BLOQUE} [data-avance="gastos"]`);
  const marca = gastos.locator(".rdm-barra u");
  // La cuenta de CI tiene presupuesto de gasto en el mes en curso: si no hay marca, cambió la siembra.
  await expect(marca).toHaveCount(1);
  const m = await gastos.locator(".rdm-barra").evaluate((el) => {
    const carril = el.getBoundingClientRect();
    const u = el.querySelector("u")!.getBoundingClientRect();
    return { izq: u.left - carril.left, der: carril.right - u.right, ancho: u.width };
  });
  // La marca mide 2 px centrados en su punto: en el día 1 o en el último asoma 1 px, no más.
  expect(m.izq, "la marca empieza antes del carril").toBeGreaterThanOrEqual(-1.5);
  expect(m.der, "la marca termina después del carril").toBeGreaterThanOrEqual(-1.5);
  expect(m.ancho).toBeGreaterThanOrEqual(1);
  await expect(gastos.locator(".rdm-nota")).toContainText(/La marca es el día de hoy/);
  await ctx.close();
});

test("los últimos meses se describen con palabras y el mes en curso es uno solo", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 1280);
  const meses = page.locator(`${BLOQUE} .rdm-meses`);
  await expect(meses).toHaveAttribute("role", "img");
  const descripcion = (await meses.getAttribute("aria-label")) ?? "";
  expect(descripcion.length, `descripción: «${descripcion}»`).toBeGreaterThan(20);
  expect(descripcion).toMatch(/\d/);
  const columnas = page.locator(`${BLOQUE} .rdm-mes`);
  const n = await columnas.count();
  expect(n).toBeGreaterThanOrEqual(1);
  expect(n).toBeLessThanOrEqual(6);
  await expect(page.locator(`${BLOQUE} .rdm-mes[data-en-curso]`)).toHaveCount(1);
  // Cada columna trae sus DOS barras (entra / sale) y su etiqueta de mes.
  for (let i = 0; i < n; i++) {
    await expect(columnas.nth(i).locator(".rdm-par i")).toHaveCount(2);
    await expect(columnas.nth(i).locator(".rdm-mes-etq")).not.toHaveText("");
  }
  // Ninguna barra se sale de su columna hacia arriba.
  const sale = await meses.evaluate((el) => {
    const techo = el.getBoundingClientRect().top;
    return Math.max(
      0,
      ...[...el.querySelectorAll(".rdm-par i")].map((b) => techo - b.getBoundingClientRect().top),
    );
  });
  expect(sale, `una barra sale ${sale} px por arriba`).toBeLessThanOrEqual(0.5);
  await ctx.close();
});

test("compromisos: o hay lista con montos, o lo dice con una frase", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280);
  const tarjeta = page.locator(`${BLOQUE} [data-resumen-compromisos]`);
  await expect(tarjeta).toHaveCount(1);
  const filas = tarjeta.locator(".rdm-compromisos li");
  const n = await filas.count();
  if (n === 0) {
    await expect(tarjeta.locator(".rdm-vacio")).toHaveText(/No queda nada comprometido/);
  } else {
    expect(n).toBeLessThanOrEqual(3);
    for (let i = 0; i < n; i++) {
      await expect(filas.nth(i).locator(".rdm-compromiso-nombre")).not.toHaveText("");
      await expect(filas.nth(i).locator(".rdm-compromiso-monto")).toContainText(/\d/);
    }
    await expect(tarjeta.locator(".rdm-total")).toContainText(/\d/);
  }
  await ctx.close();
});

for (const esquema of ["light", "dark"] as const) {
  test(`axe limpio en ${esquema}, y en el teléfono nada desborda`, async ({ browser }) => {
    const { ctx, page } = await abrir(browser, 390, 844, esquema);
    const r = await new AxeBuilder({ page }).include(BLOQUE).withTags(TAGS).analyze();
    expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
    await sinDesborde(page, BLOQUE);
    await ctx.close();
  });
}

/**
 * Un compromiso puede llamarse «Alquiler del apartamento en Escazú, torre B, parqueo incluido».
 * La tarjeta es hija de una grilla: sin poder encogerse, tomaba el ancho del texto y ensanchaba
 * toda la página en el teléfono (así apareció el defecto, antes de llegar a `main`). Se le pone
 * ese nombre a una fila real y se mide; si este mes no queda ningún compromiso, se agrega la fila.
 */
test("un nombre de compromiso larguísimo se recorta: no ensancha la página", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 390, 844);
  const m = await page.evaluate((sel) => {
    const bloque = document.querySelector(sel)!;
    const tarjeta = bloque.querySelector("[data-resumen-compromisos]")!;
    let lista = tarjeta.querySelector(".rdm-compromisos");
    if (!lista) {
      lista = document.createElement("ul");
      lista.className = "rdm-compromisos";
      lista.innerHTML =
        '<li><span class="rdm-compromiso-nombre"></span><span class="rdm-compromiso-monto">₡420.000.000</span></li>';
      tarjeta.appendChild(lista);
    }
    const nombre = lista.querySelector<HTMLElement>(".rdm-compromiso-nombre")!;
    nombre.textContent =
      "Alquiler del apartamento en Escazú, torre B, parqueo incluido — TRANSFERENCIASINPE-88889999";
    const monto = lista.querySelector(".rdm-compromiso-monto")!.getBoundingClientRect();
    const caja = tarjeta.getBoundingClientRect();
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      derecha: Math.round(bloque.getBoundingClientRect().right),
      ancho: window.innerWidth,
      recortado: nombre.scrollWidth > nombre.clientWidth,
      montoAdentro: monto.right <= caja.right && monto.width > 0,
    };
  }, BLOQUE);
  await sinDesborde(page, BLOQUE);
  expect(m.recortado, "el nombre largo debe recortarse con puntos suspensivos").toBe(true);
  expect(m.montoAdentro, "el monto se sigue viendo entero").toBe(true);
  await ctx.close();
});
