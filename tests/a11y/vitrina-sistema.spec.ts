/**
 * La vitrina del sistema de diseño 2.0 (`/m/dev/sistema`, Experience 2.0 doc 20).
 *
 * Qué se vigila, en las cuatro combinaciones (dirección actual y C, en claro y oscuro):
 * - que estén las catorce entradas, por su ancla (el ancla es el contrato del doc 20);
 * - accesibilidad WCAG 2.2 AA de la vitrina, también con el menú, el popover y la confirmación ABIERTOS:
 *   cerrados, axe no ve lo que más se puede romper;
 * - responsivo a 320, 390 y 1280 px: sin scroll horizontal y sin texto cortado;
 * - que el esqueleto reserve el alto de lo que va a llegar (la cifra principal y la fila del
 *   libro), también en C, donde la cifra crece de 46 a 54 px;
 * - que ninguna capa de hoja (montada aunque esté cerrada) tenga fondo y tape la pantalla;
 * - que en escritorio el globo de ayuda abierto quede encima de la tarjeta siguiente;
 * - el teclado en el menú: flechas, Fin, Escape y el foco de vuelta en el botón;
 * - «Reducir transparencia» del sistema: el vidrio líquido vuelve a una superficie opaca.
 *
 * Sin capturas de referencia: se mide la propiedad, no los píxeles (ver `dev-ui-estados.spec.ts`).
 * `/m/dev/sistema` no pide sesión (no muestra datos de nadie) y devuelve 404 en producción.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser, type Page } from "@playwright/test";

import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";
import { TAGS } from "./etiquetas-axe";
import { medirResponsivo } from "./responsivo";

const RUTA = "/m/dev/sistema";

const SECCIONES = [
  "colores",
  "tipografia",
  "forma",
  "materiales",
  "botones",
  "monto",
  "fecha",
  "selector",
  "menu",
  "popover",
  "confirmar",
  "tabla",
  "carga",
  "estados",
] as const;

type Tema = "light" | "dark";
type Direccion = "actual" | "c";

const COMBINACIONES: { tema: Tema; direccion: Direccion }[] = [
  { tema: "light", direccion: "actual" },
  { tema: "dark", direccion: "actual" },
  { tema: "light", direccion: "c" },
  { tema: "dark", direccion: "c" },
];

async function abrir(
  browser: Browser,
  {
    tema,
    direccion,
    ancho,
    sinTransparencia = false,
  }: { tema: Tema; direccion: Direccion; ancho: number; sinTransparencia?: boolean },
): Promise<{ page: Page; cerrar: () => Promise<void> }> {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: ancho, height: 900 },
    colorScheme: tema,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  if (sinTransparencia) {
    // Playwright no expone esta preferencia; Chromium sí la emula por CDP.
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
  }
  await page.goto(`${RUTA}?direccion=${direccion}&apariencia=${tema}`, {
    waitUntil: "networkidle",
    timeout: 60_000,
  });
  await page.locator("[data-vitrina-lista]").waitFor({ state: "attached", timeout: 30_000 });
  // La vitrina aplica la dirección al <html> después de montar: se espera a verla aplicada.
  await expect(page.locator("html")).toHaveAttribute("data-theme", tema);
  if (direccion === "c") await expect(page.locator("html")).toHaveAttribute("data-direccion", "c");
  else await expect(page.locator("html")).not.toHaveAttribute("data-direccion", /./);
  await page.evaluate(() => document.fonts.ready);
  return { page, cerrar: () => ctx.close() };
}

for (const { tema, direccion } of COMBINACIONES) {
  const nombre = `${direccion === "c" ? "C" : "actual"}/${tema}`;

  test(`${nombre} · las catorce entradas y WCAG 2.2 AA con las capas abiertas`, async ({
    browser,
  }) => {
    const { page, cerrar } = await abrir(browser, { tema, direccion, ancho: 390 });
    try {
      for (const id of SECCIONES)
        await expect(page.locator(`#${id}[data-vitrina-seccion]`), `falta #${id}`).toHaveCount(1);

      // Las hojas viven montadas en capas fijas del tamaño de la ventana, aunque estén cerradas. Una
      // capa con fondo tapa la pantalla entera: pasó en la dirección C oscura (doc 20).
      const capasConFondo = await page.evaluate(
        () =>
          Array.from(document.querySelectorAll(".mkv-capa")).filter((e) => {
            const cs = getComputedStyle(e);
            return cs.backgroundImage !== "none" || cs.backgroundColor !== "rgba(0, 0, 0, 0)";
          }).length,
      );
      expect(capasConFondo, "una capa de hoja con fondo tapa la pantalla").toBe(0);

      const vitrina = "[data-pantalla-v2]";
      const cerradas = await new AxeBuilder({ page }).include(vitrina).withTags(TAGS).analyze();
      expect(
        cerradas.violations.map((v) => `${v.id}: ${v.nodes.length}`),
        "con todo cerrado",
      ).toEqual([]);

      // Una capa por vez: abrir una toca afuera de la otra y la cierra, como en la app.
      const capas = [
        {
          seccion: "#menu",
          boton: "Más acciones del gasto",
          capa: page.getByRole("menu", { name: "Más acciones del gasto" }),
        },
        {
          seccion: "#popover",
          boton: "Ver el detalle",
          capa: page.getByRole("dialog", { name: "Detalle del cobro" }),
        },
      ];
      for (const { seccion, boton, capa } of capas) {
        await page.locator(seccion).getByRole("button", { name: boton }).click();
        await expect(capa).toBeVisible();
        const abierta = await new AxeBuilder({ page }).include(vitrina).withTags(TAGS).analyze();
        expect(
          abierta.violations.map((v) => `${v.id}: ${v.nodes.length}`),
          `con «${boton}» abierto`,
        ).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(capa).toBeHidden();
      }

      // La confirmación es una hoja modal: axe sobre la página entera, que es lo que queda.
      await page
        .locator("#confirmar")
        .getByRole("button", { name: "Borrar la meta «Viaje»" })
        .click();
      const hoja = page.getByRole("dialog", { name: "¿Borrar la meta «Viaje»?" });
      await expect(hoja).toBeVisible();
      await expect(hoja.getByRole("button", { name: "Borrar la meta" })).toBeVisible();
      await expect(hoja.getByRole("button", { name: "Cancelar" })).toBeVisible();
      const modal = await new AxeBuilder({ page })
        .include("[role=dialog]")
        .withTags(TAGS)
        .analyze();
      expect(
        modal.violations.map((v) => `${v.id}: ${v.nodes.length}`),
        "con la confirmación abierta",
      ).toEqual([]);
      await hoja.getByRole("button", { name: "Cancelar" }).click();
      await expect(hoja).toBeHidden();
    } finally {
      await cerrar();
    }
  });

  for (const ancho of [320, 390, 1280]) {
    test(`${nombre} a ${ancho} px · sin scroll horizontal ni texto cortado`, async ({
      browser,
    }) => {
      const { page, cerrar } = await abrir(browser, { tema, direccion, ancho });
      try {
        const { desborde, cortes } = await medirResponsivo(page);
        expect(desborde, "scroll horizontal").toBeLessThanOrEqual(0);
        expect(cortes, "texto cortado").toEqual([]);
      } finally {
        await cerrar();
      }
    });
  }

  test(`${nombre} a 1280 px · el globo de ayuda queda encima de la tarjeta siguiente`, async ({
    browser,
  }) => {
    const { page, cerrar } = await abrir(browser, { tema, direccion, ancho: 1280 });
    try {
      await page
        .locator("#popover")
        .getByRole("button", { name: "¿Qué es el patrimonio neto?" })
        .click();
      const globo = page.getByRole("dialog", { name: "¿Qué es el patrimonio neto?" });
      await expect(globo).toBeVisible();
      // Lo que se ve en el centro del globo tiene que ser el globo, no la tarjeta de abajo.
      const encima = await globo.evaluate((g) => {
        const r = g.getBoundingClientRect();
        const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height - 6);
        return !!e && g.contains(e);
      });
      expect(encima, "el globo queda debajo de otra tarjeta").toBe(true);
    } finally {
      await cerrar();
    }
  });

  test(`${nombre} · el esqueleto reserva el alto de lo que llega`, async ({ browser }) => {
    const { page, cerrar } = await abrir(browser, { tema, direccion, ancho: 390 });
    try {
      const alto = async (sel: string) => {
        const b = await page.locator(sel).first().boundingBox();
        expect(b, `${sel} sin caja`).not.toBeNull();
        return b!.height;
      };
      const cifra = await alto('#carga [data-estado="con-datos"] .mk-big');
      const huesoCifra = await alto('#carga .mks-hueso[data-forma="cifra"]');
      expect(
        Math.abs(cifra - huesoCifra),
        `cifra ${cifra}px · esqueleto ${huesoCifra}px`,
      ).toBeLessThanOrEqual(1);
      const filaReal = await alto('#carga [data-estado="con-datos"] .mk-row');
      const huesoFila = await alto('#carga .mks-hueso[data-forma="fila"]');
      expect(
        Math.abs(filaReal - huesoFila),
        `fila ${filaReal}px · esqueleto ${huesoFila}px`,
      ).toBeLessThanOrEqual(1);
    } finally {
      await cerrar();
    }
  });
}

test("el menú se maneja con el teclado y devuelve el foco", async ({ browser }) => {
  const { page, cerrar } = await abrir(browser, { tema: "light", direccion: "c", ancho: 390 });
  try {
    const boton = page.locator("#menu").getByRole("button", { name: "Más acciones del gasto" });
    await boton.focus();
    await page.keyboard.press("Enter");
    const items = page.getByRole("menuitem");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(items.nth(2)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(0), "las flechas dan la vuelta").toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(boton, "el foco vuelve al botón").toBeFocused();
  } finally {
    await cerrar();
  }
});

test("con «Reducir transparencia» el vidrio líquido es opaco y sin desenfoque", async ({
  browser,
}) => {
  const { page, cerrar } = await abrir(browser, {
    tema: "light",
    direccion: "c",
    ancho: 390,
    sinTransparencia: true,
  });
  try {
    const estilo = await page.locator('#materiales [data-material="liquido"]').evaluate((e) => {
      const cs = getComputedStyle(e);
      return {
        filtro: cs.backdropFilter || cs.getPropertyValue("-webkit-backdrop-filter"),
        fondo: cs.backgroundColor,
      };
    });
    expect(
      estilo.filtro === "" || estilo.filtro === "none",
      `backdrop-filter: ${estilo.filtro}`,
    ).toBe(true);
    const alfa = /rgba?\(([^)]+)\)/.exec(estilo.fondo)?.[1]?.split(",")[3];
    expect(alfa === undefined || Number(alfa) === 1, `fondo: ${estilo.fondo}`).toBe(true);
  } finally {
    await cerrar();
  }
});

// En el iPhone la media query no existe: la reemplazan el ajuste de la app y el puente iOS (PR 5).
for (const marca of ["data-reducir-transparencia", "data-sistema-sin-transparencia"]) {
  test(`con «${marca}» en <html> el vidrio líquido es opaco y sin desenfoque`, async ({
    browser,
  }) => {
    const { page, cerrar } = await abrir(browser, { tema: "dark", direccion: "c", ancho: 390 });
    try {
      const liquido = page.locator('#materiales [data-material="liquido"]');
      const leer = () =>
        liquido.evaluate((e) => {
          const cs = getComputedStyle(e);
          return { filtro: cs.backdropFilter, fondo: cs.backgroundColor };
        });
      expect((await leer()).filtro, "sin la marca, el líquido lleva desenfoque").not.toBe("none");
      await page.evaluate((m) => document.documentElement.setAttribute(m, ""), marca);
      // El líquido tiene transición de fondo: se espera a que termine.
      await expect
        .poll(async () => (await leer()).filtro, { message: "backdrop-filter con la marca" })
        .toMatch(/^(none)?$/);
      await expect
        .poll(
          async () => {
            const alfa = /rgba?\(([^)]+)\)/.exec((await leer()).fondo)?.[1]?.split(",")[3];
            return alfa === undefined ? 1 : Number(alfa);
          },
          { message: "el fondo queda opaco" },
        )
        .toBe(1);
    } finally {
      await cerrar();
    }
  });
}
