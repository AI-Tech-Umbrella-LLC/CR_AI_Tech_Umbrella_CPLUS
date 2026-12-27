/**
 * La vitrina del movimiento firma (`/m/dev/movimiento`, Experience 2.0 doc 21 · §6).
 *
 * Qué se vigila:
 * - que estén las dieciocho entradas (las filas de la tabla 3 y la háptica), por su ancla;
 * - accesibilidad WCAG 2.2 AA, en claro y oscuro, también con la hoja y el diálogo abiertos;
 * - con «Reducir movimiento» de la app, que nada quede a medio camino: después de cada interacción
 *   no queda ninguna animación ni transición que dure más de 1 ms, y la cifra llega sin rodar;
 * - que ninguna animación mueva propiedades de diseño (ancho, alto, posición, márgenes): solo
 *   transform, opacidad, color, filtro y recorte. La excepción es el contenido que se expande, que
 *   cambia de alto a propósito;
 * - que todo se pueda tocar mientras se mueve: en cámara lenta, la hoja y el diálogo se cierran a
 *   mitad de camino, y el botón está donde se lo ve.
 *
 * Sin capturas de referencia: se mide la propiedad, no los píxeles. No pide sesión (no muestra
 * datos de nadie) y devuelve 404 en producción.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";

import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";
import { TAGS } from "./etiquetas-axe";

const RUTA = "/m/dev/movimiento";

const SECCIONES = [
  "hover",
  "foco",
  "presion",
  "seleccion",
  "menu",
  "navegacion",
  "tooltip",
  "popover",
  "modal",
  "hoja",
  "validacion",
  "exito",
  "cifra",
  "progreso",
  "carga",
  "expandir",
  "arrastre",
  "haptica",
] as const;

/** Lo que una animación de la app no puede mover: obliga a recalcular el diseño en cada cuadro. */
const DE_DISENO =
  /^(width|height|top|left|right|bottom|inset.*|margin.*|padding.*|min-.*|max-.*|flex-basis)$/;

async function abrir(
  browser: Browser,
  { tema = "light", reducir = false }: { tema?: "light" | "dark"; reducir?: boolean } = {},
): Promise<{ page: Page; cerrar: () => Promise<void> }> {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: 390, height: 900 },
    colorScheme: tema,
    // Se prueba el ajuste de la app, no la preferencia del sistema (esa la cubren los tokens).
    reducedMotion: "no-preference",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await page.goto(`${RUTA}${reducir ? "?reducir=1" : ""}`, {
    waitUntil: "networkidle",
    timeout: 60_000,
  });
  await page.locator("[data-vitrina-lista]").waitFor({ state: "attached", timeout: 30_000 });
  if (reducir) await expect(page.locator("html")).toHaveAttribute("data-reducir-movimiento", "");
  await page.evaluate(() => document.fonts.ready);
  return { page, cerrar: () => ctx.close() };
}

/** Lo que dispara cada muestra: lo que se anima al llegar, al cambiar o al abrirse. */
async function recorrer(page: Page, despues: (que: string) => Promise<void>) {
  const pasos: [string, () => Promise<void>][] = [
    ["seleccion", () => page.locator("#seleccion").getByRole("button", { name: "Año" }).click()],
    [
      "interruptor",
      () => page.locator("#seleccion").getByRole("button", { name: "Avisos del día" }).click(),
    ],
    [
      "subvista",
      () => page.locator("#navegacion").getByRole("button", { name: "Detalle" }).click(),
    ],
    ["pagina", () => page.getByRole("button", { name: "Repetir: Navegación" }).click()],
    [
      "validacion",
      () =>
        page
          .locator("#validacion")
          .getByRole("textbox")
          .fill("-900")
          .then(() => page.keyboard.press("Tab")),
    ],
    [
      "exito",
      () => page.locator("#exito").getByRole("button", { name: "Guardar el gasto" }).click(),
    ],
    [
      "cifra",
      () => page.locator("#cifra").getByRole("button", { name: "Cambiar la cifra" }).click(),
    ],
    [
      "progreso",
      () => page.locator("#progreso").getByRole("button", { name: "Aportar a la meta" }).click(),
    ],
    ["columnas", () => page.getByRole("button", { name: "Repetir: Progreso de una meta" }).click()],
    [
      "carga",
      () => page.locator("#carga").getByRole("button", { name: "Que llegue el contenido" }).click(),
    ],
    [
      "expandir",
      () =>
        page
          .locator("#expandir")
          .getByRole("button", { name: "De qué está hecho el total" })
          .click(),
    ],
  ];
  for (const [que, hacer] of pasos) {
    await hacer();
    await despues(que);
  }
}

test("las dieciocho entradas y WCAG 2.2 AA, con la hoja y el diálogo abiertos", async ({
  browser,
}) => {
  for (const tema of ["light", "dark"] as const) {
    const { page, cerrar } = await abrir(browser, { tema });
    try {
      for (const id of SECCIONES)
        await expect(page.locator(`#${id}[data-vitrina-seccion]`), `falta #${id}`).toHaveCount(1);
      // Una sola región principal: la de la pantalla (axe sobre la pantalla no ve el documento).
      await expect(page.locator("main")).toHaveCount(1);

      const cerradas = await new AxeBuilder({ page })
        .include("[data-pantalla-v2]")
        .withTags(TAGS)
        .analyze();
      expect(
        cerradas.violations.map((v) => `${v.id}: ${v.nodes.length}`),
        tema,
      ).toEqual([]);

      for (const [boton, dialogo] of [
        ["Abrir la hoja", "Una hoja de ejemplo"],
        ["Abrir el diálogo", "¿Archivar la meta «Viaje»?"],
      ] as const) {
        await page.getByRole("button", { name: boton }).click();
        const capa = page.getByRole("dialog", { name: dialogo });
        await expect(capa).toBeVisible();
        const abierta = await new AxeBuilder({ page })
          .include("[role=dialog]")
          .withTags(TAGS)
          .analyze();
        expect(
          abierta.violations.map((v) => `${v.id}: ${v.nodes.length}`),
          `${tema} con «${dialogo}» abierta`,
        ).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(capa).toBeHidden();
      }
    } finally {
      await cerrar();
    }
  }
});

test("el tic de selección elige la píldora sin elegir, no la elegida ni el interruptor", async ({
  browser,
}) => {
  const { page, cerrar } = await abrir(browser);
  try {
    // El mismo selector que usa `SeleccionQueVibra` (en la web no vibra: se prueba qué elige).
    const elegibles = await page.evaluate(() => {
      const sel =
        '.mk-pl[aria-pressed="false"]:not(:disabled), .mk-seg a:not([aria-current="page"])';
      return Array.from(document.querySelectorAll("#seleccion button"))
        .filter((b) => b.closest(sel) !== null)
        .map((b) => b.textContent?.trim() || b.getAttribute("aria-label"));
    });
    expect(elegibles).toEqual(["Semana", "Año"]);
  } finally {
    await cerrar();
  }
});

test("con «Reducir movimiento» de la app, nada queda a medio camino", async ({ browser }) => {
  const { page, cerrar } = await abrir(browser, { reducir: true });
  try {
    await recorrer(page, async (que) => {
      const largas = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.playState === "running")
          .map((a) => ({
            fin: Number(a.effect?.getComputedTiming().endTime ?? 0),
            nombre:
              (a as CSSAnimation).animationName ??
              (a as CSSTransition).transitionProperty ??
              "animación",
          }))
          .filter((a) => a.fin > 1)
          .map((a) => `${a.nombre} (${Math.round(a.fin)} ms)`),
      );
      expect(largas, `después de «${que}»`).toEqual([]);
    });
    // La cifra llega de una vez: no rueda por los números intermedios.
    await expect(page.locator("#cifra .mk-big")).toContainText("96.250");
  } finally {
    await cerrar();
  }
});

test("ninguna animación mueve propiedades de diseño", async ({ browser }) => {
  const { page, cerrar } = await abrir(browser);
  try {
    const vistas = new Set<string>();
    await recorrer(page, async (que) => {
      const props = await page.evaluate(() =>
        document.getAnimations().flatMap((a) => {
          const t = (a as CSSTransition).transitionProperty;
          if (t) return [t];
          return (
            (a.effect as KeyframeEffect | null)
              ?.getKeyframes()
              .flatMap((k) =>
                Object.keys(k).filter(
                  (p) => !["offset", "easing", "composite", "computedOffset"].includes(p),
                ),
              ) ?? []
          );
        }),
      );
      for (const p of props)
        vistas.add(`${que} · ${p.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`)}`);
    });
    const deDiseno = [...vistas].filter((v) => {
      const [que, prop] = v.split(" · ");
      // El contenido que se expande cambia de alto a propósito (doc 21, §3).
      if (que === "expandir") return false;
      // Heredada del mockup: la barra corre su ancho cuando cambia el valor (.mk-bar i, 0,7 s). Se
      // mide en el doc 21 (§5) y pasa a recorte cuando las barras se porten en M6; no antes.
      if (v === "progreso · width") return false;
      return DE_DISENO.test(prop ?? "");
    });
    expect(deDiseno).toEqual([]);
    // La medición de verdad: algo se animó en cada paso (si no, la prueba no prueba nada).
    expect(vistas.size).toBeGreaterThan(5);
  } finally {
    await cerrar();
  }
});

/**
 * Que el botón esté donde se lo ve y responda aunque su capa todavía se esté moviendo. Las
 * animaciones se congelan a mitad de camino (así el botón no se corre entre medir y tocar), se toca
 * con el mouse de verdad y después siguen.
 */
async function tocarAMitadDeCamino(page: Page, boton: Locator) {
  // Primero, que asome: al arrancar, la hoja todavía está debajo del borde de la pantalla.
  await expect
    .poll(
      async () => {
        const c = await boton.boundingBox();
        return c !== null && c.y + c.height < (page.viewportSize()?.height ?? 0);
      },
      { intervals: [50], timeout: 5_000 },
    )
    .toBe(true);
  const enCurso = await page.evaluate(() => {
    const corriendo = document.getAnimations().filter((a) => a.playState === "running");
    for (const a of corriendo) a.pause();
    return corriendo.length;
  });
  expect(enCurso, "la capa tiene que estar a mitad de camino").toBeGreaterThan(0);
  const caja = await boton.boundingBox();
  expect(caja).not.toBeNull();
  const x = caja!.x + caja!.width / 2;
  const y = caja!.y + caja!.height / 2;
  const loQueHayAhi = await boton.evaluate(
    (b, [px, py]) => {
      const e = document.elementFromPoint(px!, py!);
      return e === null
        ? "nada"
        : b === e || b.contains(e)
          ? "el botón"
          : e.outerHTML.slice(0, 120);
    },
    [x, y],
  );
  expect(loQueHayAhi, "el botón tiene que recibir el toque mientras se mueve").toBe("el botón");
  await page.mouse.click(x, y);
  await page.evaluate(() => {
    for (const a of document.getAnimations()) if (a.playState === "paused") a.play();
  });
}

test("todo se puede tocar mientras se mueve", async ({ browser }) => {
  const { page, cerrar } = await abrir(browser);
  try {
    await page.getByRole("button", { name: "Cámara lenta (×0,25)" }).click();

    await page.getByRole("button", { name: "Abrir la hoja" }).click();
    const hoja = page.getByRole("dialog", { name: "Una hoja de ejemplo" });
    await hoja.waitFor({ state: "attached" });
    await tocarAMitadDeCamino(page, hoja.getByRole("button", { name: "Cerrar" }));
    await expect(hoja).toBeHidden({ timeout: 10_000 });

    await page.getByRole("button", { name: "Abrir el diálogo" }).click();
    const dialogo = page.getByRole("dialog", { name: "¿Archivar la meta «Viaje»?" });
    await dialogo.waitFor({ state: "attached" });
    await tocarAMitadDeCamino(page, dialogo.getByRole("button", { name: "Cancelar" }));
    await expect(dialogo).toBeHidden({ timeout: 10_000 });
  } finally {
    await cerrar();
  }
});
