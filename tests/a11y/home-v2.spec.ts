/**
 * Hoy · Panel (Home v2): la ESTRUCTURA que hace posible la prueba de 5 segundos.
 *
 * El criterio de salida del piloto lo dice una persona —«en 5 segundos sé cuánto puedo gastar, si
 * voy bien y qué hago primero»— y eso no se automatiza. Lo que sí se puede afirmar es la jerarquía
 * que lo permite, y es lo que hace este spec: una sola cifra grande, un veredicto escrito (no solo
 * un color), una sola acción destacada, pocos números sobre el pliegue y un gráfico con su tabla.
 *
 * Si mañana alguien agrega un segundo número gigante o un segundo botón primario, el panel vuelve
 * a ser «siete bloques del mismo peso» y esto lo dice.
 */
import { test, expect, type Browser, type Page } from "@playwright/test";

import { irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";

const PANEL = "[data-hoy-panel]";

async function abrir(browser: Browser, ancho: number, alto: number) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: alto },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  // El reloj del navegador, congelado: sin esto el spec mide el día en que corre.
  await congelarReloj(page);
  // El titular ES lo que mide este spec: se espera él, no un hueco en la red.
  await irA(page, "/dashboard", `${PANEL} .hoy-titular .kpi-hero-cifra`);
  return { ctx, page };
}

/** Tamaños de letra de las cifras del panel: la del titular y todas las demás. */
async function cifras(page: Page) {
  return page.evaluate((sel) => {
    const panel = document.querySelector(sel);
    if (!panel) return null;
    const px = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
    return {
      titulares: [...panel.querySelectorAll(".kpi-hero-cifra")].map(px),
      otras: [...panel.querySelectorAll(".hoy-ctx-valor, .num-xl")].map(px),
    };
  }, PANEL);
}

for (const [nombre, ancho, alto] of [
  ["escritorio", 1280, 900],
  ["teléfono", 390, 844],
] as const) {
  test(`una sola cifra grande (${nombre})`, async ({ browser }) => {
    const { ctx, page } = await abrir(browser, ancho, alto);
    const c = await cifras(page);
    expect(c, "no se encontró el panel").not.toBeNull();
    expect(c!.titulares, "el panel tiene que tener UN titular").toHaveLength(1);
    // La premisa: hay otras cifras con las que comparar, o el caso no probaría nada.
    expect(c!.otras.length, "no se midió ninguna otra cifra").toBeGreaterThan(2);
    const mayor = Math.max(...c!.otras);
    expect(
      c!.titulares[0]! - mayor,
      `titular ${c!.titulares[0]} px · la mayor de las demás ${mayor} px`,
    ).toBeGreaterThanOrEqual(6);
    await ctx.close();
  });
}

test("el veredicto está escrito, no solo pintado", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280, 900);
  const frase = (await page.locator(`${PANEL} .hoy-veredicto`).innerText()).trim();
  expect(frase.length, "el titular no trae frase").toBeGreaterThan(10);
  expect(frase, `frase: «${frase}»`).toMatch(
    /ritmo|recién iniciado|presupuesto de gasto|más de lo que entra/,
  );
  await ctx.close();
});

test("una sola acción destacada, y está en la franja de acción", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280, 900);
  await expect(page.locator(`${PANEL} .hoy-accion .btn-primary`)).toHaveCount(1);
  // Ni el titular ni el contexto compiten con ella: llevan enlaces, no botones.
  await expect(page.locator(`${PANEL} .hoy-titular .btn, ${PANEL} .hoy-contexto .btn`)).toHaveCount(
    0,
  );
  await ctx.close();
});

test("en el teléfono, no más de tres cifras sobre el pliegue y nada se sale de ancho", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, 390, 844);
  const m = await page.evaluate((sel) => {
    const panel = document.querySelector(sel)!;
    const visibles = [...panel.querySelectorAll(".kpi-hero-cifra, .hoy-ctx-valor, .num-xl")].filter(
      (el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.top < window.innerHeight;
      },
    ).length;
    return {
      visibles,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, PANEL);
  expect(m.visibles, "el titular tiene que verse sin desplazar").toBeGreaterThanOrEqual(1);
  expect(m.visibles, `cifras sobre el pliegue: ${m.visibles}`).toBeLessThanOrEqual(3);
  expect(m.desborde, `el documento desborda ${m.desborde} px a lo ancho`).toBeLessThanOrEqual(0);
  await ctx.close();
});

test("el ritmo del mes tiene su tabla, día por día", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 1280, 900);
  const marco = page.locator(`${PANEL} .hoy-titular-ritmo figure.cf`);
  // La cuenta de CI tiene presupuesto en el mes en curso, así que el titular está en modo
  // «libre para gastar» y el gráfico existe. Si esto falla, lo que cambió es la siembra.
  await expect(marco, "el titular no trae el gráfico de ritmo").toHaveCount(1);
  await expect(marco).toHaveAttribute("data-estado", "datos");
  const filas = await marco.locator("table.cf-tabla tbody tr").count();
  expect(filas, `filas de la tabla: ${filas}`).toBeGreaterThanOrEqual(28);
  expect(filas).toBeLessThanOrEqual(31);
  await ctx.close();
});
