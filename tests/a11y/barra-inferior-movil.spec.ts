/**
 * La barra inferior de `/m` (shell v2, pista M) en un navegador de verdad. Portón, no inventario.
 *
 * Los ítems y el núcleo activo se prueban en `tests/unit/barra-inferior-movil.test.ts`; acá va lo
 * que solo se ve corriendo: que la barra y el botón de crear comparten línea sin pisarse, que no
 * tapa el contenido ni la barra legal, que `aria-current` se mueve al navegar de verdad y que no
 * trae ninguna regla de accesibilidad nueva.
 *
 * Requiere el servidor construido con `NEXT_PUBLIC_M_SHELL_V2=1` (el job `E2E nav-v2`); con la
 * bandera apagada los casos se saltan solos, y `scripts/ci/verificar-bandera-nav.mjs` convierte ese
 * salto en un fallo cuando el job dice haberla encendido.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { apareceA, irA } from "./navegar";
import { ESTADO_SESION } from "./sesion";
import { congelarReloj } from "./reloj";
import { TAGS } from "./etiquetas-axe";

/** `/m` es un teléfono: no se mide a otro ancho. */
const ANCHO = { width: 390, height: 844 };
const BARRA = ".m-shell nav.ms2-barra";

let banderaEncendida = false;

/** La bandera se MIDE, no se supone: sin esta sonda todos los casos se saltarían en silencio. */
test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: ESTADO_SESION, viewport: ANCHO });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/m", ".m-shell");
  // La barra es de cliente (lee la ruta): se ESPERA un rato corto en vez de contarla al instante.
  banderaEncendida = await apareceA(page, BARRA);
  await ctx.close();
});

test.beforeEach(() => {
  test.skip(!banderaEncendida, "requiere NEXT_PUBLIC_M_SHELL_V2=1 en el build del servidor");
});

/**
 * Los contextos que abrió `abrir()` y todavía no se cerraron. Un test que falla, o que hace
 * `test.skip()` a mitad de camino, no llega a su `ctx.close()`: el contexto quedaba vivo el resto
 * del spec, y como Playwright saca el snapshot de `error-context.md` del PRIMER contexto abierto,
 * la evidencia de una falla mostraba la pantalla de otro test (Flujo · Gastos, de «Sobre v2»).
 */
const abiertos = new Set<BrowserContext>();

test.afterEach(async ({ browser: _browser }, testInfo) => {
  const fallo = testInfo.status !== testInfo.expectedStatus;
  for (const ctx of abiertos) {
    // La captura de la página DEL TEST, antes de cerrarla: estos tests usan su propio contexto y
    // la opción `screenshot` del config solo cubre la fixture `page`.
    const page = ctx.pages()[0];
    if (fallo && page) {
      await testInfo
        .attach("pantalla-al-fallar.png", {
          body: await page.screenshot(),
          contentType: "image/png",
        })
        .catch(() => {});
    }
    await ctx.close().catch(() => {});
  }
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
  ctx.on("close", () => abiertos.delete(ctx));
  const page = await ctx.newPage();
  // El reloj del navegador, congelado: sin esto el spec mide el día en que corre.
  await congelarReloj(page);
  // La barra ES lo que mide este spec: se espera ella, no un hueco en la red.
  await irA(page, ruta, BARRA);
  return { ctx, page };
}

/**
 * Espera a que la app vuelva ADELANTE después de cerrar una hoja. Mientras hay una hoja abierta,
 * el contenido queda «detrás» (`detras.ts`: `scale: 0.93` y `translate: 0 6px`), y
 * `getBoundingClientRect()` incluye esa transformación: medir el ojo en ese momento daba
 * 83,57 px en vez de 58 (el estado «detrás» entero, con el origen al 40 % de 844 px). Que el
 * diálogo ya no esté (`toHaveCount(0)`) se cumple en el commit de React, y la vuelta la dispara el
 * cleanup del efecto de la hoja, que corre después. `.mkv-vuelve` se retira sola a los 600 ms.
 */
async function esperarAppAdelante(page: Page) {
  await expect(page.locator(".m-shell .mkv-detras, .m-shell .mkv-vuelve")).toHaveCount(0);
}

type Caja = { x: number; y: number; w: number; h: number };

async function caja(page: Page, selector: string): Promise<Caja | null> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }, selector);
}

const sePisan = (a: Caja, b: Caja) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("los cinco núcleos, todos dentro de /m", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, "/m");
  const enlaces = page.locator(`${BARRA} a`);
  await expect(enlaces).toHaveCount(5);
  // El nombre de cada destino es su etiqueta. La ficha «C+» del asesor es un dibujo: no se lee.
  await expect(page.locator(`${BARRA} a .ms2-etq`)).toHaveText([
    "Hoy",
    "Flujo",
    "Planes",
    "Patrimonio",
    "Asesor",
  ]);
  // Después de la etiqueta solo puede venir la insignia («Hoy, 1 acción pendiente»).
  for (const nombre of ["Hoy", "Flujo", "Planes", "Patrimonio", "Asesor"])
    await expect(
      page.locator(BARRA).getByRole("link", { name: new RegExp(`^${nombre}( ?, \\d.*)?$`) }),
      `el lector no anuncia «${nombre}» a secas`,
    ).toHaveCount(1);
  const hrefs = await enlaces.evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  // Un enlace a la web sacaría de la app.
  expect(
    hrefs.filter((h) => h !== "/m" && !h.startsWith("/m/")),
    "destinos de la barra que NO son de /m",
  ).toEqual([]);
  // Son RUTAS, no paneles: no hay tablist que un lector anuncie con flechas.
  await expect(page.locator(`${BARRA}[role="tablist"]`)).toHaveCount(0);
  await ctx.close();
});

test("el núcleo activo se mueve al navegar de verdad", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, "/m/gastos");
  const barra = page.locator(BARRA);
  await expect(barra.getByRole("link", { name: "Flujo" })).toHaveAttribute("aria-current", "page");
  await expect(barra.locator('[aria-current="page"]')).toHaveCount(1);

  await barra.getByRole("link", { name: "Planes" }).click();
  await page.waitForURL(/\/m\/metas/, { timeout: 20_000 });
  const barra2 = page.locator(BARRA);
  await expect(barra2.getByRole("link", { name: "Planes" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(barra2.getByRole("link", { name: "Flujo" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await ctx.close();
});

test("la barra y el botón de crear comparten línea sin pisarse, y cada destino se puede tocar", async ({
  browser,
}) => {
  // `/m/gastos` monta el botón de crear con cualquier cuenta (el Inicio de una cuenta recién
  // sembrada no siempre lo hace): es el caso con las dos piezas a la vez. Se ESPERA el botón: es
  // de cliente, y medirlo al instante lo daba por ausente.
  const { ctx, page } = await abrir(browser, "/m/gastos");
  await page.locator(".m-shell .m-fab").first().waitFor({ state: "visible", timeout: 20_000 });
  const barra = await caja(page, BARRA);
  const boton = await caja(page, ".m-shell .m-fab");
  expect(barra, "no se midió la barra").not.toBeNull();
  expect(boton, "Gastos debería montar el botón de crear").not.toBeNull();

  expect(sePisan(barra!, boton!), "la barra pisa el botón de crear").toBe(false);
  expect(Math.abs(barra!.y - boton!.y), "no están en la misma línea").toBeLessThanOrEqual(1);
  expect(Math.abs(barra!.h - boton!.h), "no miden lo mismo de alto").toBeLessThanOrEqual(1);
  // Ninguna de las dos se sale de la pantalla.
  expect(barra!.x).toBeGreaterThanOrEqual(0);
  expect(boton!.x + boton!.w).toBeLessThanOrEqual(ANCHO.width);

  const destinos = await page.locator(`${BARRA} a`).evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      const etq = e.querySelector(".ms2-etq");
      return {
        w: r.width,
        h: r.height,
        recorta: etq ? etq.scrollWidth > etq.clientWidth : true,
      };
    }),
  );
  for (const d of destinos) {
    expect(d.w, "destino más angosto que 44 px").toBeGreaterThanOrEqual(44);
    expect(d.h, "destino más bajo que 44 px").toBeGreaterThanOrEqual(44);
    expect(d.recorta, "una etiqueta se recorta").toBe(false);
  }
  await ctx.close();
});

test("no tapa el final del contenido ni la barra legal", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, "/m/gastos");

  // La barra vive en el layout y aparece ANTES que el contenido de la pantalla, que llega por
  // streaming: bajar «hasta el fondo» en ese momento es bajar hasta el fondo del esqueleto, y
  // después la lista crece por debajo (así falló en CI: «el contenido termina en 2229»). Se
  // espera el botón de crear —lo monta la pantalla, no el layout— y se baja hasta que el alto
  // del documento deje de cambiar y el fondo esté de verdad a la vista. Quien se desplaza es el
  // documento: `.m-scroll` no tiene overflow propio.
  await page.locator(".m-shell .m-fab").first().waitFor({ state: "visible", timeout: 30_000 });
  // El aviso del ritmo del mes llega después (lo pide el navegador) y solo algunos días: si va a
  // estar, se lo espera, porque al aparecer la pantalla le hace lugar y el documento crece.
  await page
    .locator(".m-shell .m-rhythm-nudge")
    .waitFor({ state: "visible", timeout: 4_000 })
    .catch(() => null);
  await expect(async () => {
    const antes = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return document.documentElement.scrollHeight;
    });
    await page.waitForTimeout(400);
    const ahora = await page.evaluate(() => ({
      alto: document.documentElement.scrollHeight,
      fondo: window.scrollY + window.innerHeight,
    }));
    expect(ahora.alto, "la pantalla todavía está creciendo").toBe(antes);
    expect(ahora.fondo, "no se llegó al fondo del documento").toBeGreaterThanOrEqual(
      ahora.alto - 1,
    );
  }).toPass({ timeout: 20_000 });
  const m = await page.evaluate((sel) => {
    const barra = document.querySelector(sel)!.getBoundingClientRect();
    // En una pantalla copiada del mockup el contenido son los bloques de `.mk-sc` (la pantalla
    // entera mide hasta el final del documento, con su propio aire para la barra).
    const pad =
      document.querySelector(".m-shell [data-pantalla-v2] .mk-sc") ??
      document.querySelector(".m-shell .m-scroll .m-pad") ??
      document.querySelector(".m-shell .m-scroll");
    // Lo último que está EN EL FLUJO. El botón de crear es hijo de `.m-pad` pero va `fixed`: medirlo
    // a él es medir la línea de la barra, no el final del contenido.
    const enFlujo = [...(pad?.children ?? [])].filter((el) => {
      const cs = getComputedStyle(el);
      return (
        cs.position !== "fixed" && cs.display !== "none" && el.getBoundingClientRect().height > 0
      );
    });
    const ultimo = enFlujo[enFlujo.length - 1]?.getBoundingClientRect() ?? null;
    return { barraTop: barra.top, finContenido: ultimo ? ultimo.bottom : null };
  }, BARRA);
  expect(m.finContenido, "no se midió el final del contenido").not.toBeNull();
  expect(
    m.finContenido!,
    `el contenido termina en ${m.finContenido} y la barra empieza en ${m.barraTop}`,
  ).toBeLessThanOrEqual(m.barraTop + 1);

  // Este job deja los términos PENDIENTES para que la barra legal se monte: no pueden pisarse.
  const legal = await caja(page, ".legal-accept-bar");
  const barra = await caja(page, BARRA);
  if (legal) {
    expect(sePisan(legal, barra!), "la barra legal y la de navegación se pisan").toBe(false);
    // En una pantalla copiada del mockup, el último bloque tampoco queda debajo de la barra
    // legal: en una pantalla corta no habría cómo desplazarse para alcanzarlo.
    if ((await page.locator(".m-shell [data-pantalla-v2]").count()) > 0)
      expect(
        m.finContenido!,
        `el contenido termina en ${m.finContenido} y la barra legal empieza en ${legal.y}`,
      ).toBeLessThanOrEqual(legal.y + 1);
  }
  // Tampoco debajo del aviso del ritmo, que flota en el mismo lugar y es más alto: así falló en
  // CI un 4 de diciembre, con el aviso de «acomodá tus sobres» tapando la última píldora.
  const aviso = await caja(page, ".m-shell .m-rhythm-nudge");
  if (aviso && (await page.locator(".m-shell [data-pantalla-v2]").count()) > 0)
    expect(
      m.finContenido!,
      `el contenido termina en ${m.finContenido} y el aviso del ritmo empieza en ${aviso.y}`,
    ).toBeLessThanOrEqual(aviso.y + 1);
  await ctx.close();
});

test("la píldora del activo cae exactamente sobre su núcleo, y sin movimiento si se pidió", async ({
  browser,
}) => {
  for (const ruta of ["/m", "/m/gastos", "/m/patrimonio"]) {
    const { ctx, page } = await abrir(browser, ruta);
    const m = await page.evaluate((sel) => {
      const nav = document.querySelector<HTMLElement>(sel)!;
      const activo = nav.querySelector<HTMLElement>('.ms2-item[aria-current="page"]');
      const cs = getComputedStyle(nav, "::before");
      const tx = new DOMMatrixReadOnly(cs.transform).m41;
      const n = nav.getBoundingClientRect();
      const izquierda =
        n.left + parseFloat(getComputedStyle(nav).borderLeftWidth) + parseFloat(cs.left) + tx;
      const a = activo?.getBoundingClientRect() ?? null;
      return {
        marcado: nav.getAttribute("data-activo"),
        opacidad: cs.opacity,
        transicion: cs.transitionDuration,
        pildora: { x: izquierda, w: parseFloat(cs.width) },
        activo: a ? { x: a.left, w: a.width } : null,
      };
    }, BARRA);
    expect(m.activo, `${ruta}: no hay núcleo activo`).not.toBeNull();
    expect(m.marcado).toBe("si");
    expect(m.opacidad).toBe("1");
    expect(Math.abs(m.pildora.x - m.activo!.x), `${ruta}: la píldora está corrida`).toBeLessThan(1);
    expect(
      Math.abs(m.pildora.w - m.activo!.w),
      `${ruta}: la píldora no mide lo que el destino`,
    ).toBeLessThan(1);
    // `abrir` pide `reducedMotion: "reduce"`: la píldora salta, no se desliza.
    expect(
      m.transicion.split(",").every((d) => parseFloat(d) === 0),
      m.transicion,
    ).toBe(true);
    await ctx.close();
  }
});

test("Hoy · Panel v2 es el mockup: una cifra grande, el veredicto, el ritmo y las tres cifras", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m");
  const hoy = page.locator(".m-shell [data-pantalla-v2]");
  // La cuenta de CI tiene presupuesto en el mes en curso: con la bandera, Hoy es la pantalla nueva.
  await hoy.waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: título, y las vistas del núcleo con «Panel» marcada.
  await expect(hoy.locator(".mk-h1")).toHaveText("Hoy");
  const vistas = hoy.locator('nav[aria-label="Vistas de Hoy"] a');
  await expect(vistas).toHaveText(["Panel", "Acciones", "Progreso", "Indicadores"]);
  await expect(vistas.first()).toHaveAttribute("aria-current", "page");

  await expect(hoy.locator(".mk-big")).toHaveCount(1);
  const frase = (await hoy.locator(".mk-vd").innerText()).trim();
  expect(frase, `frase: «${frase}»`).toMatch(
    /ritmo|recién iniciado|presupuesto de gasto|más de lo que entra/,
  );
  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".mk-big")!;
    const r = cifra.getBoundingClientRect();
    const px = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
    // Las demás cifras de la pantalla: ninguna puede competir con el titular.
    const otras = [...document.querySelectorAll(".m-shell [data-pantalla-v2] *")]
      .filter((el) => el !== cifra && !cifra.contains(el) && el.children.length === 0)
      .filter((el) => /\d/.test(el.textContent ?? "") && el.getBoundingClientRect().height > 0)
      .map(px);
    return {
      cifra: px(cifra),
      mayorDeLasDemas: Math.max(0, ...otras),
      cabe: r.left >= 0 && r.right <= window.innerWidth,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      // La geometría del mockup: el ojo a 58 px del borde y la pantalla hasta el final.
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      pantalla: document.querySelector(".m-shell [data-pantalla-v2]")!.getBoundingClientRect()
        .height,
      documento: document.documentElement.scrollHeight,
    };
  });
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  // El fondo de la pantalla llega hasta donde llega el desplazamiento: sin franja del shell abajo.
  expect(
    m.documento - m.pantalla,
    "la pantalla no llega al final del documento",
  ).toBeLessThanOrEqual(1);
  expect(m.cabe, "la cifra se sale de la pantalla").toBe(true);
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  // 46 px en el mockup; la que le sigue es la de las tres cifras, de 16.
  expect(m.cifra).toBe(46);
  expect(
    m.cifra - m.mayorDeLasDemas,
    `titular ${m.cifra} px · la mayor de las demás ${m.mayorDeLasDemas} px`,
  ).toBeGreaterThanOrEqual(6);

  // Ingreso · Gastado · Compromisos, en ese orden.
  await expect(hoy.locator(".mk-g3 .mk-k .mk-l")).toHaveText(["Ingreso", "Gastado", "Compromisos"]);

  // Si hay ritmo que dibujar, el dibujo se describe con palabras y trae su eje con «hoy».
  const grafico = hoy.locator('.mk-ch svg[role="img"]');
  if ((await grafico.count()) > 0) {
    expect((await grafico.getAttribute("aria-label")) ?? "").toMatch(/^Ritmo del mes: llevás /);
    await expect(hoy.locator(".mk-mono .mk-tp")).toHaveText(/^\d+ · hoy$/);
  }

  // Ocultar montos: el botón del mockup difumina la cifra y vuelve.
  const ojo = hoy.getByRole("button", { name: "Ocultar montos" });
  await ojo.click();
  await expect(hoy).toHaveClass(/mk-hide/);
  await hoy.getByRole("button", { name: "Mostrar montos" }).click();
  await expect(hoy).not.toHaveClass(/mk-hide/);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await ctx.close();
});

test("Hoy · Acciones v2 es el mockup: la lista ordenada, y cada acción abre su página", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/mis-acciones");
  const hoy = page.locator(".m-shell [data-pantalla-v2]");
  await hoy.waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup, con «Acciones» marcada.
  await expect(hoy.locator(".mk-h1")).toHaveText("Hoy");
  const vistas = hoy.locator('nav[aria-label="Vistas de Hoy"] a');
  await expect(vistas).toHaveText(["Panel", "Acciones", "Progreso", "Indicadores"]);
  await expect(vistas.nth(1)).toHaveAttribute("aria-current", "page");

  const encabezado = hoy.locator("[data-hoy-acciones-v2]");
  await expect(encabezado.locator(".mk-lb")).toHaveText("Ordenadas por impacto");
  await expect(encabezado.locator(".mk-chip")).toHaveText(/^(\d+ pendientes?|Al día)$/);

  // Cada tarjeta: un título, su porqué, el chip del impacto y UNA píldora que abre su detalle.
  const tarjetas = hoy.locator("[data-accion]");
  const cuantas = await tarjetas.count();
  for (let i = 0; i < cuantas; i++) {
    const t = tarjetas.nth(i);
    await expect(t.locator("b")).not.toBeEmpty();
    await expect(t.locator(".mk-chip")).not.toBeEmpty();
    const pildora = t.locator("a.mk-pl");
    await expect(pildora).toHaveCount(1);
    expect(await pildora.getAttribute("href")).toMatch(/^\/m\/mis-acciones\?accion=/);
    // Solo la primera va llena: es la que se propone hacer ya.
    await expect(pildora).toHaveClass(i === 0 ? /mk-go/ : /^(?!.*mk-go)/);
  }
  if (cuantas > 0) {
    await expect(encabezado.locator(".mk-chip")).toHaveText(
      cuantas === 1 ? "1 pendiente" : `${cuantas} pendientes`,
    );
  }

  const desborde = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(desborde, `la lista desborda ${desborde} px`).toBeLessThanOrEqual(0);

  const lista = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(lista.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // El detalle: la página empujada del mockup. Se abre, se lee y se vuelve; NO se decide nada,
  // para no cambiar el estado de la cuenta que usan los demás casos.
  if (cuantas > 0) {
    const titulo = (await tarjetas.first().locator("b").innerText()).trim();
    await tarjetas.first().locator("a.mk-pl").click();
    const detalle = page.locator(".m-shell [data-accion-v2]");
    await detalle.waitFor({ state: "visible", timeout: 30_000 });
    await expect(detalle.locator(".mk-ey")).toHaveText("Hoy · Acción");
    await expect(detalle.getByRole("heading", { level: 1 })).toHaveText(titulo);
    // La barra inferior no acompaña a la página empujada, igual que en el mockup.
    await expect(page.locator(BARRA)).toBeHidden();
    const principal = detalle.locator("a.mk-btn");
    await expect(principal).toHaveCount(1);
    expect(await principal.getAttribute("href")).toMatch(/^\/m(\/|$)/);
    await expect(detalle.getByRole("button", { name: "Ahora no" })).toBeVisible();
    await expect(detalle.getByRole("button", { name: "Ya lo hice" })).toBeVisible();
    await expect(detalle.getByRole("button", { name: "No me sirve" })).toBeVisible();

    const d = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(d, `el detalle desborda ${d} px`).toBeLessThanOrEqual(0);
    const r = await new AxeBuilder({ page })
      .include(".m-shell [data-accion-v2]")
      .withTags(TAGS)
      .analyze();
    expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

    await detalle.getByRole("link", { name: "Volver a Acciones" }).click();
    await page.locator(".m-shell [data-hoy-acciones-v2]").waitFor({ state: "visible" });
    await expect(page.locator(BARRA)).toBeVisible();
  }
  await ctx.close();
});

test("Hoy · Progreso v2 es el mockup: el ahorro, cómo cerró cada mes y los renglones", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/mis-acciones?tab=progreso");
  const hoy = page.locator(".m-shell [data-pantalla-v2]");
  await hoy.waitFor({ state: "visible", timeout: 30_000 });
  await expect(hoy.locator("[data-hoy-progreso-v2]")).toBeVisible();

  await expect(hoy.locator(".mk-h1")).toHaveText("Hoy");
  const vistas = hoy.locator('nav[aria-label="Vistas de Hoy"] a');
  await expect(vistas).toHaveText(["Panel", "Acciones", "Progreso", "Indicadores"]);
  await expect(vistas.nth(2)).toHaveAttribute("aria-current", "page");

  // El titular: un porcentaje entero, o una raya si todavía no cerró ningún mes. Nunca un «0 %»
  // inventado.
  await expect(hoy.locator(".mk-lb")).toHaveText(/^Ahorro de(l| los) último/);
  const cifra = (await hoy.locator(".mk-big").innerText()).replace(/\s+/g, " ").trim();
  expect(cifra, `cifra: «${cifra}»`).toMatch(/^(−?\d+ %|—)$/);
  await expect(hoy.locator(".mk-vd")).toHaveText(/objetivo de 20 %|Todavía no cerró ningún mes/);

  // Seis meses, el último en curso; el dibujo se describe con palabras.
  await expect(hoy.locator(".mk-vb > div")).toHaveCount(6);
  await expect(hoy.locator(".mk-mono span")).toHaveCount(6);
  expect((await hoy.locator('.mk-vb[role="img"]').getAttribute("aria-label")) ?? "").toMatch(
    /^Libre al cierre de \S+ a \S+: .+ y \S+ en curso$/,
  );
  await expect(hoy.locator(".mk-card .mk-note").last()).toHaveText(/ va en curso\.$/);

  // Los renglones, si hay: cada uno lleva a su pantalla dentro de la app.
  const hrefs = await hoy
    .locator("a.mk-row")
    .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  expect(
    hrefs.filter((h) => !h.startsWith("/m/")),
    "renglones que salen de /m",
  ).toEqual([]);

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await ctx.close();
});

test("Flujo · Resumen v2 es el mockup: balance, avances, seis meses, compromisos y el mes", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/mi-base-financiera");
  const flujo = page.locator(".m-shell [data-pantalla-v2]");
  await flujo.waitFor({ state: "visible", timeout: 30_000 });
  await expect(flujo.locator("[data-flujo-resumen-v2]")).toBeVisible();

  // La cabecera del mockup: el día del mes, el título y las vistas con «Resumen» marcada.
  await expect(flujo.locator(".mk-hd .mk-ey")).toHaveText(/^Día \d+ de \d+$/);
  await expect(flujo.locator(".mk-h1")).toHaveText("Flujo");
  const vistas = flujo.locator('nav[aria-label="Vistas de Flujo"] a');
  await expect(vistas.first()).toHaveText("Resumen");
  await expect(vistas.first()).toHaveAttribute("aria-current", "page");
  // Los nombres son los del mockup: «Gastos», no «Gastos y sobres».
  expect((await vistas.allInnerTexts()).slice(0, 4)).toEqual([
    "Resumen",
    "Ingresos",
    "Gastos",
    "Transacciones",
  ]);

  // El selector de mes: en el mes en curso se puede ir atrás, no adelante.
  const selector = flujo.locator("[data-selector-de-mes]");
  await expect(selector.locator("b")).toHaveText(/^[A-Z][a-z]{2} \d{4}$/);
  await expect(selector.getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
  await expect(selector.getByRole("button", { name: "Mes anterior" })).toBeEnabled();

  // El titular: una cifra y un veredicto en palabras.
  await expect(flujo.locator(".mk-hero .mk-lb")).toHaveText("Balance del mes a hoy");
  await expect(flujo.locator(".mk-big")).toHaveCount(1);
  await expect(flujo.locator(".mk-vd")).toHaveText(
    /^(Entró más de lo que salió|Salió más de lo que entró|Entró lo mismo que salió|Todavía no hay movimientos este mes)$/,
  );

  // Los avances, con la marca de hoy y su explicación.
  const avances = flujo.locator("[data-avances]");
  await expect(avances.locator("b")).toHaveText(["Ingresos", "Gastos"]);
  await expect(avances.locator(".mk-bar")).toHaveCount(2);
  await expect(avances.locator(".mk-bar u")).toHaveCount(1);
  await expect(avances.locator("p.mk-note")).toHaveText(
    "La marca negra es el día de hoy dentro del mes.",
  );

  // Seis meses, dos columnas cada uno, y el dibujo dicho con palabras.
  await expect(flujo.locator(".mk-vb > div")).toHaveCount(6);
  await expect(flujo.locator(".mk-vb > div > i")).toHaveCount(12);
  expect((await flujo.locator('.mk-vb[role="img"]').getAttribute("aria-label")) ?? "").toMatch(
    /^Ingresos y gastos de \S+ a \S+\. .+\(en curso\): entró .+, salió .+\.$/,
  );

  // Los compromisos: a lo sumo dos a la vista, cada uno con cuándo y cuánto.
  const compromisos = flujo.locator("[data-compromisos]");
  await expect(compromisos.locator(".mk-h2")).toHaveText("Compromisos que faltan");
  const filas = compromisos.locator(".mk-row");
  expect(await filas.count()).toBeLessThanOrEqual(2);
  for (const cuando of await filas.locator(".mk-t span").allInnerTexts())
    expect(cuando, `fecha: «${cuando}»`).toMatch(/^(\S{3} \d{1,2} \S{3}|Este mes)$/);

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      // La cifra grande entra entera en su caja: no se corta.
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // El mes en números y la lectura de la base están en la v2 (ola 1 del doc 24), sin enlace a la
  // pantalla anterior.
  await expect(flujo.locator("[data-lectura-del-mes-v2]")).toBeVisible();
  await expect(flujo.locator('a[href*="administrar=1"]')).toHaveCount(0);

  // Un mes cerrado no habla de «hoy» ni lista compromisos; y se vuelve al mes en curso.
  await selector.getByRole("button", { name: "Mes anterior" }).click();
  await page.waitForURL(/\/m\/mi-base-financiera\?mes=\d{4}-\d{2}$/, { timeout: 20_000 });
  await expect(flujo.locator(".mk-hd .mk-ey")).toHaveText("Mes cerrado");
  await expect(flujo.locator(".mk-hero .mk-lb")).toHaveText(/^Balance de [a-z]+$/);
  await expect(flujo.locator("[data-avances] .mk-bar u")).toHaveCount(0);
  await expect(flujo.locator("[data-compromisos]")).toHaveCount(0);
  const siguiente = flujo.getByRole("button", { name: "Mes siguiente" });
  await expect(siguiente).toBeEnabled();
  await siguiente.click();
  await page.waitForURL(/\/m\/mi-base-financiera$/, { timeout: 20_000 });
  await expect(flujo.locator(".mk-hd .mk-ey")).toHaveText(/^Día \d+ de \d+$/);
  await ctx.close();
});

test("Flujo · Ingresos v2 es el mockup: lo recibido, de dónde viene, cada fuente y su estabilidad", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/ingresos");
  const flujo = page.locator(".m-shell [data-pantalla-v2]");
  await flujo.waitFor({ state: "visible", timeout: 30_000 });
  await expect(flujo.locator("[data-flujo-ingresos-v2]")).toBeVisible();

  await expect(flujo.locator(".mk-ey")).toHaveText(/^Día \d+ de \d+$/);
  await expect(flujo.locator(".mk-h1")).toHaveText("Flujo");
  const vistas = flujo.locator('nav[aria-label="Vistas de Flujo"] a');
  await expect(vistas.nth(1)).toHaveText("Ingresos");
  await expect(vistas.nth(1)).toHaveAttribute("aria-current", "page");
  await expect(flujo.locator("[data-selector-de-mes] b")).toHaveText(/^[A-Z][a-z]{2} \d{4}$/);

  // El titular: lo recibido, contra lo esperado, y lo que falta dicho en palabras.
  await expect(flujo.locator(".mk-hero .mk-lb")).toHaveText(
    /^(Recibido · de .+ esperados|Recibido este mes)$/,
  );
  await expect(flujo.locator(".mk-big")).toHaveCount(1);
  await expect(flujo.locator(".mk-vd")).toHaveText(
    /^(Entró todo lo esperado|Falta 1 ingreso: .+|Faltan \d+ ingresos: .+|Todavía no hay ingresos este mes)$/,
  );

  // La barra «De dónde viene» y su leyenda dicen lo mismo; el dibujo se describe con palabras.
  const deDonde = flujo.locator("[data-de-donde]");
  if ((await deDonde.count()) > 0) {
    const tramos = await deDonde.locator(".mk-stk i").count();
    expect(tramos).toBeGreaterThan(0);
    await expect(deDonde.locator("[data-leyenda] > span")).toHaveCount(tramos);
    expect((await deDonde.locator(".mk-stk").getAttribute("aria-label")) ?? "").toMatch(
      /^.+ \d+ %(, .+ \d+ %)*$/,
    );
  }

  // Cada fuente: nombre, cuándo entró o cuándo se espera, y su importe.
  const filas = flujo.locator("[data-fuentes] .mk-row");
  for (const detalle of await filas.locator(".mk-t span").allInnerTexts())
    expect(detalle, `detalle: «${detalle}»`).toMatch(
      /^(Recibido( el \d{1,2} \S{3})?( · (fijo|variable|no estaba previsto|más de lo esperado))?|Recibido .+ de .+|Se espera el \d{1,2} \S{3}|Por recibir|Sin fuente asignada)$/,
    );

  // La estabilidad: un chip que la nombra y seis columnas descritas.
  const estabilidad = flujo.locator("[data-estabilidad]");
  await expect(estabilidad.locator(".mk-h2")).toHaveText("Qué tan estable es");
  await expect(estabilidad.locator(".mk-chip")).toHaveText(
    /^(Varía ±\d+ % en \d+ meses|Todavía sin historia)$/,
  );
  await expect(estabilidad.locator(".mk-vb > div")).toHaveCount(6);
  expect((await estabilidad.locator(".mk-vb").getAttribute("aria-label")) ?? "").toMatch(
    /^Ingresos de \S+ a \S+\. /,
  );

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Agregar una fuente es una hoja; la moneda, la fecha y el activo, tras «Más datos» (ola 2).
  await flujo.getByRole("button", { name: "Agregar fuente" }).click();
  const nueva = page.getByRole("dialog", { name: "Nueva fuente de ingreso" });
  await expect(nueva.getByLabel("Nombre")).toBeVisible();
  await expect(nueva.getByLabel("Fecha")).toHaveCount(0);
  await nueva.getByRole("button", { name: /^Más datos/ }).click();
  await expect(nueva.getByLabel("Fecha")).toBeVisible();
  const enHoja = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(TAGS).analyze();
  expect(enHoja.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(nueva).toHaveCount(0);

  // Cambiar la frecuencia y copiar las del mes anterior siguen a un toque: la pantalla anterior.
  await flujo.getByRole("link", { name: "Frecuencia y copiar del mes" }).click();
  await page.waitForURL(/\/m\/ingresos\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Flujo · Gastos v2 es el mockup: lo gastado, el mapa de sobres y los que piden atención", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/gastos");
  const flujo = page.locator(".m-shell [data-pantalla-v2]");
  await flujo.waitFor({ state: "visible", timeout: 30_000 });
  await expect(flujo.locator("[data-flujo-gastos-v2]")).toBeVisible();

  await expect(flujo.locator(".mk-ey")).toHaveText(/^Día \d+ de \d+$/);
  await expect(flujo.locator(".mk-h1")).toHaveText("Flujo");
  const vistas = flujo.locator('nav[aria-label="Vistas de Flujo"] a');
  await expect(vistas.nth(2)).toHaveText("Gastos");
  await expect(vistas.nth(2)).toHaveAttribute("aria-current", "page");

  // El titular: lo gastado contra lo presupuestado, y el mismo veredicto del ritmo que dice Hoy.
  await expect(flujo.locator(".mk-hero .mk-lb")).toHaveText(
    /^(Gastado · de .+ presupuestados|Gastado este mes)$/,
  );
  await expect(flujo.locator(".mk-big")).toHaveCount(1);
  await expect(flujo.locator(".mk-vd")).not.toBeEmpty();

  // El mapa: cada caja es un enlace con nombre para quien no la ve, dentro del lienzo y sin
  // pisarse con las demás.
  const mapa = flujo.locator("[data-en-que-se-fue] .mk-tmap");
  if ((await mapa.count()) > 0) {
    const cajas = await mapa.locator("a.mk-tmc").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          nombre: el.getAttribute("aria-label") ?? "",
          x: r.left,
          y: r.top,
          w: r.width,
          h: r.height,
        };
      }),
    );
    const lienzo = (await mapa.boundingBox())!;
    expect(cajas.length).toBeGreaterThan(0);
    expect(cajas.length).toBeLessThanOrEqual(7);
    for (const c of cajas) {
      expect(c.nombre, "una caja sin nombre").toMatch(/^.+: .+$/);
      expect(c.x).toBeGreaterThanOrEqual(lienzo.x - 0.5);
      expect(c.y).toBeGreaterThanOrEqual(lienzo.y - 0.5);
      expect(c.x + c.w).toBeLessThanOrEqual(lienzo.x + lienzo.width + 0.5);
      expect(c.y + c.h).toBeLessThanOrEqual(lienzo.y + lienzo.height + 0.5);
    }
    for (let i = 0; i < cajas.length; i++)
      for (let j = i + 1; j < cajas.length; j++)
        expect(
          sePisan(cajas[i]!, cajas[j]!),
          `«${cajas[i]!.nombre}» pisa a «${cajas[j]!.nombre}»`,
        ).toBe(false);
  }

  // Los sobres que piden atención: a lo sumo tres, cada uno con su barra.
  const sobres = flujo.locator("[data-sobres] a.mk-col");
  expect(await sobres.count()).toBeLessThanOrEqual(3);
  for (let i = 0; i < (await sobres.count()); i++)
    await expect(sobres.nth(i).locator(".mk-bar")).toHaveCount(1);

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Crear un sobre, cambiarle el presupuesto y registrar en él sigue a un toque.
  await flujo.getByRole("link", { name: "Administrar sobres" }).click();
  await page.waitForURL(/\/m\/gastos\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Flujo · Sobre v2 es el mockup: tocar un sobre abre su detalle, con su gráfico y sus comercios", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/gastos");
  const gastos = page.locator(".m-shell [data-flujo-gastos-v2]");
  await gastos.waitFor({ state: "visible", timeout: 30_000 });

  // Se entra como entra una persona: tocando un sobre del mapa (o de la lista, si no hay mapa).
  const sobre = page
    .locator(
      '.m-shell a.mk-tmc[href*="/m/gastos/sobre/"], .m-shell a.mk-col[href*="/m/gastos/sobre/"]',
    )
    .first();
  test.skip((await sobre.count()) === 0, "la cuenta de CI no tiene ningún sobre con gasto");
  await sobre.click();
  await page.waitForURL(/\/m\/gastos\/sobre\/.+/, { timeout: 20_000 });

  const detalle = page.locator(".m-shell [data-flujo-sobre-v2]");
  await detalle.waitFor({ state: "visible", timeout: 30_000 });
  await expect(detalle.locator(".mk-ey")).toHaveText("Flujo · Gastos");
  await expect(detalle.getByRole("heading", { level: 1 })).not.toBeEmpty();
  await expect(detalle.locator(".mk-hero .mk-lb")).toHaveText(
    /^Gastado · (sobre de .+|sin presupuesto)$/,
  );
  await expect(detalle.locator(".mk-big")).toHaveCount(1);
  await expect(detalle.locator(".mk-vd")).toHaveText(
    /^(Pasado por .+ · .+|Quedan .+ · .+|Sin presupuesto para comparar)$/,
  );

  // El gráfico: el trazo de lo acumulado, descrito con palabras, y el eje con «hoy».
  const grafico = detalle.locator('[data-como-se-lleno] svg[role="img"]');
  if ((await grafico.count()) > 0) {
    expect((await grafico.getAttribute("aria-label")) ?? "").toMatch(
      /^Gasto acumulado del sobre: (cruzó su límite el día \d+|lleva .+ al día \d+)$/,
    );
    await expect(
      detalle.locator("[data-como-se-lleno] .mk-mono span").filter({ hasText: "hoy" }),
    ).toHaveCount(1);
    // El punto de hoy queda dentro del lienzo.
    const dentro = await detalle.locator("[data-como-se-lleno] .mk-ch").evaluate((ch) => {
      const caja = ch.getBoundingClientRect();
      const punto = ch.querySelector(".mk-dot")!.getBoundingClientRect();
      return (
        punto.top >= caja.top - 6 &&
        punto.bottom <= caja.bottom + 6 &&
        punto.right <= caja.right + 6
      );
    });
    expect(dentro, "el punto de hoy se sale del gráfico").toBe(true);
  }

  await expect(detalle.locator("[data-donde-mas] .mk-h2")).toHaveText("Dónde más");
  await expect(detalle.locator("[data-donde-mas] .mk-lk")).toHaveText(/^\d+ movimientos?$/);

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // La barra inferior sigue ahí, con Flujo marcado, y se vuelve a Gastos.
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Flujo");
  await detalle.getByRole("link", { name: "Volver a Gastos" }).click();
  await page.waitForURL(/\/m\/gastos$/, { timeout: 20_000 });
  await ctx.close();
});

test("Flujo · Transacciones v2 es el mockup: buscar, filtrar y los renglones que se deslizan", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/transacciones");
  const flujo = page.locator(".m-shell [data-pantalla-v2]");
  await flujo
    .locator("[data-flujo-transacciones-v2]")
    .waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup, con «Transacciones» marcada y ENTERA a la vista: es la cuarta vista y
  // no entra a 390 px, así que la tira arranca corrida, como la dibuja el mockup.
  await expect(flujo.locator(".mk-hd .mk-ey")).toHaveText(/^Día \d+ de \d+$/);
  await expect(flujo.locator(".mk-h1")).toHaveText("Flujo");
  const activa = flujo.locator('nav[aria-label="Vistas de Flujo"] a[aria-current="page"]');
  await expect(activa).toHaveText("Transacciones");
  await expect(async () => {
    const cabe = await activa.evaluate((a) => {
      const r = a.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth - 19;
    });
    expect(cabe, "la vista activa queda cortada").toBe(true);
  }).toPass({ timeout: 5_000 });

  // El buscador y las píldoras, con los textos del mockup.
  const buscador = flujo.getByLabel("Buscar movimientos");
  await expect(buscador).toHaveAttribute("placeholder", "Buscar comercio, sobre o monto");
  const pildoras = flujo.locator("[data-filtros] button");
  expect((await pildoras.allTextContents()).slice(0, 3)).toEqual(["Todo", "Gastos", "Ingresos"]);
  await expect(pildoras.first()).toHaveAttribute("aria-pressed", "true");

  const filas = flujo.locator("[data-movimiento]");
  const total = await filas.count();
  test.skip(total === 0, "la cuenta de CI no tiene movimientos este mes");

  // Cada día lleva su rótulo y su neto.
  for (const rotulo of await flujo.locator("[data-dia] h2.mk-ey").allTextContents())
    expect(rotulo, `día: «${rotulo}»`).toMatch(/^(Hoy · \S{3}|[A-ZÁÉ]\S{2}) \d{1,2}$/);
  for (const neto of await flujo.locator("[data-dia] .mk-mono").allTextContents())
    expect(neto, `neto: «${neto}»`).toMatch(/^[+−]?\D{1,4}[\d.,\s]+$/);
  // Cada renglón: título, detalle e importe.
  await expect(filas.first().locator(".mk-t b")).not.toBeEmpty();
  await expect(filas.first().locator(".mk-t > span")).not.toBeEmpty();
  await expect(filas.first().locator(".mk-a")).toHaveText(/\d/);

  // Buscar lo que no existe lo dice; borrar la búsqueda devuelve todo.
  await buscador.fill("zzzzzz");
  await expect(flujo.locator("[data-sin-movimientos]")).toHaveText("Nada coincide con «zzzzzz».");
  await expect(filas).toHaveCount(0);
  await buscador.fill("");
  await expect(filas).toHaveCount(total);

  // Una píldora filtra sin volver al servidor, y «Todo» devuelve todo.
  await pildoras.nth(1).click();
  await expect(pildoras.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(pildoras.first()).toHaveAttribute("aria-pressed", "false");
  expect(await filas.count()).toBeLessThanOrEqual(total);
  await pildoras.first().click();
  await expect(filas).toHaveCount(total);

  // Un renglón que se puede gestionar: tocarlo lo corre los 144 px del mockup y deja ver «Sobre» y
  // «Borrar». Cerrado, esos botones no existen para el teclado. Acá no se borra ni se cambia nada.
  const renglon = flujo.locator(".mkv-desliza:not(:has(.mk-warn)) > button.mk-row").first();
  if ((await renglon.count()) > 0) {
    const acciones = renglon.locator("xpath=following-sibling::div[1]");
    expect(await acciones.evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    await renglon.click();
    await expect(renglon).toHaveAttribute("aria-expanded", "true");
    await expect(async () => {
      const corrido = await renglon.evaluate(
        (el) => new DOMMatrix(getComputedStyle(el).transform).m41,
      );
      expect(Math.round(corrido)).toBe(-144);
    }).toPass({ timeout: 5_000 });
    expect(await acciones.evaluate((el) => (el as HTMLElement).inert)).toBe(false);
    const botones = await acciones.locator("button").evaluateAll((bs) =>
      bs.map((b) => {
        const r = b.getBoundingClientRect();
        return { texto: b.textContent, ancho: Math.round(r.width), dentro: r.right <= innerWidth };
      }),
    );
    expect(botones).toEqual([
      { texto: "Sobre", ancho: 72, dentro: true },
      { texto: "Borrar", ancho: 72, dentro: true },
    ]);

    // «Borrar» pregunta antes: una hoja que tapa la barra, se lee bien y se cierra con Escape.
    await acciones.getByRole("button", { name: "Borrar" }).click();
    const borrar = page.getByRole("dialog", { name: "Borrar movimiento" });
    await expect(borrar).toBeVisible();
    await expect(borrar.locator(".mk-note")).toHaveText(/ · .+\. No se puede deshacer\.$/);
    const tapada = await page.evaluate((sel) => {
      const b = document.querySelector(sel)!.getBoundingClientRect();
      const arriba = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return Boolean(arriba?.closest(".mkv-capa"));
    }, BARRA);
    expect(tapada, "la hoja no tapa la barra inferior").toBe(true);
    const enLaHoja = await new AxeBuilder({ page })
      .include(".m-shell .mkv-capa")
      .withTags(TAGS)
      .analyze();
    expect(enLaHoja.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(borrar).toHaveCount(0);

    // «Sobre» abre la hoja de sobres con el actual marcado; se cierra sin elegir.
    await acciones.getByRole("button", { name: "Sobre" }).click();
    const sobres = page.getByRole("dialog", { name: "Cambiar de sobre" });
    await expect(sobres).toBeVisible();
    expect(await sobres.locator('.mk-pl[aria-pressed="true"]').count()).toBeLessThanOrEqual(1);
    await sobres.getByRole("button", { name: "Cerrar", exact: true }).click();
    await expect(sobres).toHaveCount(0);
    await esperarAppAdelante(page);

    // Con el teclado se cierra igual que se abrió, y no se borró nada.
    await renglon.focus();
    await page.keyboard.press("Enter");
    await expect(renglon).toHaveAttribute("aria-expanded", "false");
    await expect(filas).toHaveCount(total);
  }

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Editar, dividir, cuentas, reglas e importación siguen a un toque: la pantalla anterior.
  await flujo.getByRole("link", { name: "Administrar movimientos" }).click();
  await page.waitForURL(/\/m\/transacciones\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Flujo · Recurrentes v2 es el mockup: lo comprometido, el mes de un vistazo y lo que falta", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/recurrentes");
  const flujo = page.locator(".m-shell [data-pantalla-v2]");
  await flujo.locator("[data-flujo-recurrentes-v2]").waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup, con «Recurrentes» (la quinta vista) marcada y entera a la vista.
  await expect(flujo.locator(".mk-hd .mk-ey")).toHaveText(/^Día \d+ de \d+$/);
  await expect(flujo.locator(".mk-h1")).toHaveText("Flujo");
  const vistas = flujo.locator('nav[aria-label="Vistas de Flujo"] a');
  expect(await vistas.allTextContents()).toEqual([
    "Resumen",
    "Ingresos",
    "Gastos",
    "Transacciones",
    "Recurrentes",
  ]);
  const activa = flujo.locator('nav[aria-label="Vistas de Flujo"] a[aria-current="page"]');
  await expect(activa).toHaveText("Recurrentes");
  await expect(async () => {
    const cabe = await activa.evaluate((a) => {
      const r = a.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth - 19;
    });
    expect(cabe, "la vista activa queda cortada").toBe(true);
  }).toPass({ timeout: 5_000 });
  // La barra inferior sigue marcando Flujo.
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Flujo");

  // El titular: cuántos pagos, una cifra y lo que falta dicho en palabras.
  await expect(flujo.locator(".mk-hero .mk-lb")).toHaveText(/^Comprometido cada mes · \d+ pagos?$/);
  await expect(flujo.locator(".mk-big")).toHaveCount(1);
  await expect(flujo.locator(".mk-vd")).toHaveText(
    /^(Faltan? \d+ pagos?: .+ antes del \d+|Todo pagado este mes|Sin pagos recurrentes)$/,
  );

  // El mes de un vistazo: cada punto dentro de la línea, la marca de hoy y el dibujo en palabras.
  const vistazo = flujo.locator("[data-el-mes-de-un-vistazo]");
  if ((await vistazo.count()) > 0) {
    await expect(vistazo.locator(".mk-h2")).toHaveText("El mes de un vistazo");
    const linea = vistazo.locator('[role="img"]');
    expect((await linea.getAttribute("aria-label")) ?? "").toMatch(
      /^(\d+ pagos? hechos? (el|entre el) \d+|\d+ pendientes? (el|entre el) \d+)/,
    );
    await expect(linea.locator("[data-hoy]")).toHaveCount(1);
    const dentro = await linea.evaluate((el) => {
      const caja = el.getBoundingClientRect();
      // La línea se dibuja 12 px más ancha que su caja a cada lado; un punto de 22 px en el día 1
      // o en el último llega justo hasta ahí.
      return [...el.querySelectorAll("i.mk-dt")].every((p) => {
        const r = p.getBoundingClientRect();
        return r.left >= caja.left - 12 && r.right <= caja.right + 12 && r.width >= 8;
      });
    });
    expect(dentro, "un punto se sale de la línea del mes").toBe(true);
    await expect(vistazo.locator(".mk-mono span").filter({ hasText: "hoy" })).toHaveCount(1);
  }

  // Lo que falta: a lo sumo tres a la vista, cada uno con cuándo; «Ver los N» los abre todos.
  const falta = flujo.locator("[data-lo-que-falta]");
  if ((await falta.count()) > 0) {
    await expect(falta.locator(".mk-h2")).toHaveText("Lo que falta");
    const filas = falta.locator(".mk-row");
    expect(await filas.count()).toBeLessThanOrEqual(3);
    for (const cuando of await filas.locator(".mk-t span").allTextContents())
      expect(cuando, `cuándo: «${cuando}»`).toMatch(
        /^([A-ZÁÉ]\S{2} \d{1,2} · (hoy|mañana|ayer|en \d+ días|hace \d+ días)|Este mes)$/,
      );
    const verLos = falta.getByRole("button", { name: /^Ver los \d+$/ });
    if ((await verLos.count()) > 0) {
      const cuantos = Number((await verLos.textContent())!.replace(/\D/g, ""));
      await verLos.click();
      const hoja = page.getByRole("dialog", { name: "Lo que falta" });
      await expect(hoja).toBeVisible();
      await expect(hoja.locator(".mk-row")).toHaveCount(cuantos);
      await page.keyboard.press("Escape");
      await expect(hoja).toHaveCount(0);
      await esperarAppAdelante(page);
    }
  }

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Un mes cerrado no habla de «hoy» ni promete: dice qué quedó, sin marca en la línea.
  await flujo.getByRole("button", { name: "Mes anterior" }).click();
  await page.waitForURL(/\/m\/recurrentes\?mes=\d{4}-\d{2}$/, { timeout: 20_000 });
  await expect(flujo.locator(".mk-hd .mk-ey")).toHaveText("Mes cerrado");
  await expect(flujo.locator(".mk-hero .mk-lb")).toHaveText(/^Comprometido ese mes · \d+ pagos?$/);
  await expect(flujo.locator("[data-hoy]")).toHaveCount(0);
  await ctx.close();
});

test("Planes · Metas v2 es el mockup: lo ahorrado, un anillo por meta y el simulador", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/metas");
  const planes = page.locator(".m-shell [data-pantalla-v2]");
  await planes.locator("[data-planes-metas-v2]").waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: cuántas metas, el título, el botón de la cuenta y las tres vistas.
  await expect(planes.locator(".mk-hd .mk-ey")).toHaveText(/^(\d+ metas? activas?|Sin metas)$/);
  await expect(planes.locator(".mk-h1")).toHaveText("Planes");
  await expect(planes.getByRole("link", { name: "Cuenta y configuración" })).toHaveAttribute(
    "href",
    "/m/perfil",
  );
  const vistas = planes.locator('nav[aria-label="Vistas de Planes"] a');
  expect(await vistas.allTextContents()).toEqual(["Metas", "Deudas", "Fondos"]);
  await expect(vistas.first()).toHaveAttribute("aria-current", "page");
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Planes");

  // El titular: una cifra y si las metas van a tiempo, en palabras.
  await expect(planes.locator(".mk-hero .mk-lb")).toHaveText(
    /^Ahorrado para tus metas( · \d+ % del total)?$/,
  );
  await expect(planes.locator(".mk-big")).toHaveCount(1);
  await expect(planes.locator(".mk-vd")).toHaveText(
    /^((Va a tiempo|Las \d+ van a tiempo) con .+ al mes|\d+ de \d+ necesitan? más aporte|Necesita más aporte para llegar a tiempo|Todavía no hay metas con objetivo)$/,
  );

  // Una tarjeta por meta: el anillo dice lo mismo que su número, y debajo cuánto y cuándo.
  const metas = planes.locator("[data-meta]");
  for (const meta of await metas.all()) {
    const numero = (await meta.locator(".mk-num").textContent()) ?? "";
    expect(numero, `avance: «${numero}»`).toMatch(/^(\d{1,3}%|—)$/);
    const trazo = meta.locator("circle.mk-rf");
    if (/^[1-9]/.test(numero))
      expect(await trazo.evaluate((c) => getComputedStyle(c).strokeDasharray)).toMatch(
        new RegExp(`^${numero.replace("%", "")}(px)?,? 100`),
      );
    else await expect(trazo).toHaveCount(0);
    await expect(meta.locator(".mk-sub")).toHaveText(/^.+ (de .+|ahorrados)$/);
    await expect(meta.locator(".mk-note")).toHaveText(
      /^(.+ al mes · (llega en \S{3} \d{4}|sin objetivo)|Llega en \S{3} \d{4} · necesita .+ al mes|Meta cumplida|Sin aporte mensual|Sin objetivo)$/,
    );
  }

  // El simulador: mover el deslizador cambia cuándo llega, sin volver al servidor ni guardar.
  const simulador = planes.locator("[data-simulador]");
  if ((await simulador.count()) > 0) {
    const rango = simulador.getByRole("slider", { name: "¿Y si le sumás?" });
    const chip = simulador.locator(".mk-chip");
    await rango.focus();
    await page.keyboard.press("Home");
    await expect(simulador.locator(".mk-num")).toHaveText(/^\+\D{1,4}0$/);
    await expect(chip).toHaveText(/^(Sin cambio|Sin aporte)$/);
    await page.keyboard.press("End");
    await expect(chip).toHaveText(/^(\d+ mes(es)? antes|Empieza a avanzar|Sin cambio)$/);
    await expect(simulador.locator(".mk-sub")).toHaveText(/ llega en \S{3} \d{4}$/);
    expect((await rango.getAttribute("aria-valuetext")) ?? "").toMatch(/^\+.+ al mes$/);
  }

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Agregar una meta es una hoja con lo indispensable; lo demás, tras «Más datos» (ola 2 del doc 24).
  await planes.getByRole("button", { name: "Agregar meta" }).click();
  const nueva = page.getByRole("dialog", { name: "Nueva meta" });
  await expect(nueva.getByLabel("Nombre")).toBeVisible();
  await expect(nueva.getByLabel("Aporte mensual")).toBeVisible();
  await expect(nueva.getByLabel("Referencia (banco / cuenta)")).toHaveCount(0);
  await nueva.getByRole("button", { name: /^Más datos/ }).click();
  await expect(nueva.getByLabel("Referencia (banco / cuenta)")).toBeVisible();
  const enHoja = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(TAGS).analyze();
  expect(enHoja.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(nueva).toHaveCount(0);

  // Gastar del frasco y sus movimientos siguen a un toque: la pantalla anterior.
  await planes.getByRole("link", { name: "Gastar y movimientos" }).click();
  await page.waitForURL(/\/m\/metas\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Planes · Deudas v2 es el mockup: cuándo queda libre, cómo baja y cada deuda", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/deudas");
  const planes = page.locator(".m-shell [data-pantalla-v2]");
  await planes.locator("[data-planes-deudas-v2]").waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: cuántas deudas y cuánto, con «Deudas» marcada.
  await expect(planes.locator(".mk-hd .mk-ey")).toHaveText(/^(\d+ deudas? · .+|Sin deudas)$/);
  await expect(planes.locator(".mk-h1")).toHaveText("Planes");
  const vistas = planes.locator('nav[aria-label="Vistas de Planes"] a');
  expect(await vistas.allTextContents()).toEqual(["Metas", "Deudas", "Fondos"]);
  await expect(vistas.nth(1)).toHaveAttribute("aria-current", "page");
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Planes");

  // El titular: un mes (o que no hay fecha) y el veredicto en palabras.
  await expect(planes.locator(".mk-hero .mk-lb")).toContainText("Libre de deudas en");
  await expect(planes.locator(".mk-big")).toHaveText(/^([A-Z][a-z]{2} \d{4}|Sin fecha)$/);
  await expect(planes.locator(".mk-vd")).toHaveText(
    /^(\d+ (mes(es)?|años) antes que pagando solo los mínimos|El mismo plazo que pagando los mínimos|Solo con los mínimos no terminaría nunca|Con lo que hoy se paga, la deuda no baja|No hay deudas registradas)$/,
  );

  // El «?» explica cómo sale la fecha, en la hoja del mockup, y se cierra con Escape.
  await planes.getByRole("button", { name: "Cómo se calcula" }).click();
  const ayuda = page.getByRole("dialog", { name: "Cómo se calcula" });
  await expect(ayuda).toBeVisible();
  await expect(ayuda.locator(".mk-note")).toContainText("Supone que las tasas no cambian.");
  await page.keyboard.press("Escape");
  await expect(ayuda).toHaveCount(0);
  await esperarAppAdelante(page);

  // El gráfico: dicho con palabras, el trazo dentro de su lienzo y el eje con el fin del plan.
  const grafico = planes.locator("[data-como-baja]");
  if ((await grafico.count()) > 0) {
    expect((await grafico.locator('svg[role="img"]').getAttribute("aria-label")) ?? "").toMatch(
      /^Saldo total: con tu plan llega a cero en \S+ de \d{4}(; con los mínimos, en \S+ de \d{4})?$/,
    );
    const dentro = await grafico.locator(".mk-ch").evaluate((ch) => {
      const caja = ch.getBoundingClientRect();
      const linea = ch.querySelector("path.mk-ln")!.getBoundingClientRect();
      return (
        linea.left >= caja.left - 2 &&
        linea.right <= caja.right + 2 &&
        linea.top >= caja.top - 2 &&
        linea.bottom <= caja.bottom + 2
      );
    });
    expect(dentro, "el trazo del plan se sale del gráfico").toBe(true);
    await expect(grafico.locator(".mk-mono .mk-tp")).toHaveCount(1);
  }

  // Cada deuda: su orden y su tasa, y lo que se paga por mes.
  const deudas = planes.locator("[data-deuda]");
  const cuantas = await deudas.count();
  for (let i = 0; i < cuantas; i++) {
    await expect(deudas.nth(i).locator(".mk-chip")).toHaveText(
      new RegExp(`^${i + 1}\\.º · [\\d.,]+ % anual$`),
    );
    await expect(deudas.nth(i).locator(".mk-note > span").last()).toHaveText(
      /^.+ al mes( · sale en \S{3} \d{4})?$/,
    );
  }
  if (cuantas > 0) await expect(deudas.first().locator(".mk-chip")).toHaveClass(/mk-neg/);

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Agregar una deuda es una hoja con lo indispensable; lo demás, tras «Más datos» (ola 2 del doc 24).
  await planes.getByRole("button", { name: "Agregar deuda" }).click();
  const nueva = page.getByRole("dialog", { name: "Nueva deuda" });
  await expect(nueva.getByLabel("Nombre")).toBeVisible();
  await expect(nueva.getByLabel("Saldo actual")).toBeVisible();
  await expect(nueva.getByLabel("Plazo en meses (opcional)")).toHaveCount(0);
  await nueva.getByRole("button", { name: /^Más datos/ }).click();
  await expect(nueva.getByLabel("Plazo en meses (opcional)")).toBeVisible();
  const enHoja = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(TAGS).analyze();
  expect(enHoja.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(nueva).toHaveCount(0);

  // Los pagos anteriores y la calculadora siguen a un toque: la pantalla anterior.
  await planes.getByRole("link", { name: "Pagos y calculadora" }).click();
  await page.waitForURL(/\/m\/deudas\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Planes · Fondos v2 es el mockup: los meses cubiertos y cada fondo con su avance", async ({
  browser,
}) => {
  // Se entra como entra una persona: desde Metas, tocando la vista «Fondos».
  const { ctx, page } = await abrir(browser, "/m/metas");
  const planes = page.locator(".m-shell [data-pantalla-v2]");
  await planes.locator("[data-planes-metas-v2]").waitFor({ state: "visible", timeout: 30_000 });
  await planes.locator('nav[aria-label="Vistas de Planes"] a', { hasText: "Fondos" }).click();
  await page.waitForURL(/\/m\/fondos$/, { timeout: 20_000 });
  await planes.locator("[data-planes-fondos-v2]").waitFor({ state: "visible", timeout: 30_000 });

  await expect(planes.locator(".mk-hd .mk-ey")).toHaveText(/^(\d+ fondos? · .+|Sin fondos)$/);
  await expect(planes.locator(".mk-h1")).toHaveText("Planes");
  await expect(
    planes.locator('nav[aria-label="Vistas de Planes"] a[aria-current="page"]'),
  ).toHaveText("Fondos");
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Planes");

  // El titular: los meses que cubren los fondos, y el objetivo en palabras.
  await expect(planes.locator(".mk-hero .mk-lb")).toContainText("Tu fondo de emergencia cubre");
  await expect(planes.locator(".mk-big")).toHaveText(/^([\d.,]+|—) meses$/);
  await expect(planes.locator(".mk-vd")).toHaveText(
    /^(Objetivo: [\d,]+ mes(es)? · faltan .+|Objetivo cumplido: [\d,]+ mes(es)?|Falta saber cuánto gastás en lo esencial|Todavía no hay un objetivo)$/,
  );
  await planes.getByRole("button", { name: "Cómo se calcula" }).click();
  const ayuda = page.getByRole("dialog", { name: "Cómo se calcula" });
  await expect(ayuda.locator(".mk-note")).toContainText("fondos de emergencia y de paz");
  await page.keyboard.press("Escape");
  await expect(ayuda).toHaveCount(0);
  await esperarAppAdelante(page);

  // Una celda por mes del objetivo, numeradas, y el dibujo dicho con palabras.
  const meses = planes.locator("[data-meses-cubiertos]");
  if ((await meses.count()) > 0) {
    const celdas = await meses.locator('[role="img"] .mk-bar').count();
    expect(celdas).toBeGreaterThanOrEqual(1);
    expect(celdas).toBeLessThanOrEqual(12);
    await expect(meses.locator(".mk-mono span")).toHaveCount(celdas);
    expect((await meses.locator('[role="img"]').getAttribute("aria-label")) ?? "").toMatch(
      /(completos?|por ciento|sin cubrir)/,
    );
    await expect(meses.locator(".mk-note")).toHaveText(/ por mes$/);
  }

  // Cada fondo: lo que tiene, su avance y cuándo se usa.
  for (const fondo of await planes.locator("[data-fondo]").all()) {
    await expect(fondo.locator(".mk-note > span").first()).toHaveText(
      /^(\d+ % de .+|Faltan .+ de .+|Sin objetivo)$/,
    );
    await expect(fondo.locator(".mk-note > span").last()).toHaveText(
      /^(Sin fecha límite|Próximo uso: \S{3} \d{4}|Vence (hoy|en \d+ días?))$/,
    );
  }

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await ctx.close();
});

test("Patrimonio · Resumen v2 es el mockup: el neto, cómo ha crecido y de qué está hecho", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/patrimonio");
  const pat = page.locator(".m-shell [data-pantalla-v2]");
  await pat.locator("[data-patrimonio-resumen-v2]").waitFor({ state: "visible", timeout: 30_000 });

  await expect(pat.locator(".mk-hd .mk-ey")).toHaveText("Lo que tenés menos lo que debés");
  await expect(pat.locator(".mk-h1")).toHaveText("Patrimonio");
  const vistas = pat.locator('nav[aria-label="Vistas de Patrimonio"] a');
  expect(await vistas.allTextContents()).toEqual([
    "Resumen",
    "Inversiones",
    "Protección",
    "Libertad",
  ]);
  await expect(vistas.first()).toHaveAttribute("aria-current", "page");
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Patrimonio");

  // El titular: una cifra y lo que cambió este mes, en palabras.
  await expect(pat.locator(".mk-hero .mk-lb")).toHaveText("Patrimonio neto");
  await expect(pat.locator(".mk-big")).toHaveCount(1);
  await expect(pat.locator(".mk-vd")).toHaveText(
    /^([+−].+ este mes( · [+−][\d.,]+ %)?|Sin cambios este mes|Primer mes con registro)$/,
  );

  // Cómo ha crecido: tres rangos, uno marcado; cambiar de rango no vuelve al servidor.
  const crecido = pat.locator("[data-como-ha-crecido]");
  await expect(crecido.locator(".mk-h2")).toHaveText("Cómo ha crecido");
  const rangos = crecido.locator("button.mk-pl");
  if ((await rangos.count()) > 0) {
    expect(await rangos.allTextContents()).toEqual(["6 M", "1 A", "Todo"]);
    await expect(rangos.nth(1)).toHaveAttribute("aria-pressed", "true");
    await rangos.nth(2).click();
    await expect(rangos.nth(2)).toHaveAttribute("aria-pressed", "true");
    await expect(rangos.nth(1)).toHaveAttribute("aria-pressed", "false");
    const dibujo = crecido.locator('svg[role="img"]');
    if ((await dibujo.count()) > 0) {
      expect((await dibujo.getAttribute("aria-label")) ?? "").toMatch(
        /^Patrimonio neto de todo el registro: (sube|baja) de .+ a .+|se mantiene en .+$/,
      );
      const dentro = await crecido.locator(".mk-ch").evaluate((ch) => {
        const caja = ch.getBoundingClientRect();
        const linea = ch.querySelector("path.mk-ln")!.getBoundingClientRect();
        return linea.top >= caja.top - 2 && linea.bottom <= caja.bottom + 2;
      });
      expect(dentro, "el trazo se sale del gráfico").toBe(true);
      await expect(crecido.locator(".mk-mono .mk-tp")).toHaveCount(1);
    }
  } else {
    await expect(crecido.locator(".mk-note")).toContainText("Todavía no hay historia");
  }

  // De qué está hecho: la barra reparte el 100 % y cada tramo tiene su renglón.
  const hecho = pat.locator("[data-de-que-esta-hecho]");
  if ((await hecho.count()) > 0) {
    await expect(hecho.locator(".mk-note")).toHaveText(/^Activos .+$/);
    const tramos = hecho.locator(".mk-stk i");
    const cuantos = await tramos.count();
    if (cuantos > 0) {
      const suma = await tramos.evaluateAll((is) =>
        is.reduce((s, i) => s + parseFloat((i as HTMLElement).style.width), 0),
      );
      expect(Math.abs(suma - 100), `la barra suma ${suma} %`).toBeLessThan(1);
      await expect(hecho.locator(".mk-col .mk-dt")).toHaveCount(
        cuantos + (await hecho.locator("[data-deudas]").count()),
      );
    }
    const deudas = hecho.locator("[data-deudas]");
    if ((await deudas.count()) > 0) {
      await expect(deudas.locator(".mk-num")).toHaveText(/^−/);
      await expect(deudas).toHaveAttribute("href", "/m/deudas");
    }
  }

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Anotar y editar activos y pasivos sigue a un toque: la pantalla anterior.
  await pat.getByRole("link", { name: "Administrar patrimonio" }).click();
  await page.waitForURL(/\/m\/patrimonio\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Patrimonio · Inversiones v2 es el mockup: el valor, frente a los aportes y en qué está", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/inversiones");
  const pat = page.locator(".m-shell [data-pantalla-v2]");
  await pat
    .locator("[data-patrimonio-inversiones-v2]")
    .waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: cuántas posiciones, con «Inversiones» marcada.
  await expect(pat.locator(".mk-hd .mk-ey")).toHaveText(/^(\d+ posici(ón|ones)|Sin inversiones)$/);
  await expect(pat.locator(".mk-h1")).toHaveText("Patrimonio");
  const vistas = pat.locator('nav[aria-label="Vistas de Patrimonio"] a');
  expect(await vistas.allTextContents()).toEqual([
    "Resumen",
    "Inversiones",
    "Protección",
    "Libertad",
  ]);
  await expect(vistas.nth(1)).toHaveAttribute("aria-current", "page");
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Patrimonio");

  // El titular: una cifra y la ganancia sobre lo aportado, en palabras.
  await expect(pat.locator(".mk-hero .mk-lb")).toHaveText("Valor de tus inversiones");
  await expect(pat.locator(".mk-big")).toHaveCount(1);
  await expect(pat.locator(".mk-vd")).toHaveText(
    /^([+−].+ (sobre|bajo) lo aportado( · [+−][\d.,]+ %)?|Igual a lo aportado|Todavía no hay inversiones registradas)$/,
  );

  const frente = pat.locator("[data-valor-frente-a-aportes]");
  const enQue = pat.locator("[data-en-que-esta]");
  if ((await enQue.count()) > 0) {
    // Valor frente a aportes: las dos líneas dentro del gráfico, o la nota de que falta historia.
    await expect(frente.locator(".mk-h2")).toHaveText("Valor frente a aportes");
    const dibujo = frente.locator('svg[role="img"]');
    if ((await dibujo.count()) > 0) {
      expect((await dibujo.getAttribute("aria-label")) ?? "").toMatch(
        /^[A-Z][a-z]+ meses: el valor termina (por encima de|por debajo de|igual que) lo aportado$/,
      );
      const dentro = await frente.locator(".mk-ch").evaluate((ch) => {
        const caja = ch.getBoundingClientRect();
        return ["path.mk-ln", "path.mk-ld"].every((q) => {
          const linea = ch.querySelector(q)!.getBoundingClientRect();
          return linea.top >= caja.top - 2 && linea.bottom <= caja.bottom + 2;
        });
      });
      expect(dentro, "un trazo se sale del gráfico").toBe(true);
      expect(await frente.locator(".mk-note").allTextContents()).toEqual([
        "Valor",
        "Aportado",
        expect.stringMatching(
          /^(La distancia entre las dos líneas es|Las dos líneas terminan juntas)/,
        ),
      ]);
    } else {
      await expect(frente.locator(".mk-note")).toContainText("Todavía no hay historia");
    }

    // En qué está: la barra reparte el 100 % y a la vista hay tres posiciones como mucho.
    await expect(enQue.locator(".mk-h2")).toHaveText("En qué está");
    const tramos = enQue.locator(".mk-stk i");
    if ((await tramos.count()) > 0) {
      const suma = await tramos.evaluateAll((is) =>
        is.reduce((s, i) => s + parseFloat((i as HTMLElement).style.width), 0),
      );
      expect(Math.abs(suma - 100), `la barra suma ${suma} %`).toBeLessThan(1);
    }
    const filas = enQue.locator("[data-posicion]");
    const aLaVista = await filas.count();
    expect(aLaVista).toBeGreaterThan(0);
    expect(aLaVista).toBeLessThanOrEqual(3);
    for (const detalle of await filas.locator(".mk-t span").allTextContents())
      expect(detalle, `detalle: «${detalle}»`).toMatch(/^.+ · \d+ %$/);

    // «Ver las N» abre todas en la hoja del mockup, y se cierra con Escape.
    const verLas = enQue.getByRole("button", { name: /^Ver las \d+$/ });
    if ((await verLas.count()) > 0) {
      const cuantas = Number((await verLas.textContent())!.replace(/\D/g, ""));
      await verLas.click();
      const hoja = page.getByRole("dialog", { name: "En qué está" });
      await expect(hoja).toBeVisible();
      await expect(hoja.locator("[data-posicion]")).toHaveCount(cuantas);
      await page.keyboard.press("Escape");
      await expect(hoja).toHaveCount(0);
      await esperarAppAdelante(page);
    }
  } else {
    await expect(frente).toHaveCount(0);
    await expect(pat.locator("[data-sin-inversiones] b")).toHaveText("Empezá por la primera");
  }

  const m = await page.evaluate(() => {
    const cifra = document.querySelector(".m-shell .mk-big")!;
    const rango = document.createRange();
    rango.selectNodeContents(cifra);
    return {
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
      cifraCabe: rango.getBoundingClientRect().right <= cifra.getBoundingClientRect().right + 0.5,
    };
  });
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);
  expect(m.cifraCabe, "la cifra grande se corta").toBe(true);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Registrar y editar posiciones, compras, ventas y aportes sigue a un toque: la pantalla anterior.
  await pat.getByRole("link", { name: "Administrar inversiones" }).click();
  await page.waitForURL(/\/m\/inversiones\?administrar=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await ctx.close();
});

test("Patrimonio · Protección v2 es el mockup: los cinco riesgos, agregar una póliza y los meses de aguante", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/proteccion");
  const pat = page.locator(".m-shell [data-pantalla-v2]");
  await pat
    .locator("[data-patrimonio-proteccion-v2]")
    .waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: cuántas pólizas y lo que cuestan, con «Protección» marcada.
  await expect(pat.locator(".mk-hd .mk-ey")).toHaveText(
    /^(\d+ pólizas?( · .+ al mes)?|Sin pólizas)$/,
  );
  await expect(pat.locator(".mk-h1")).toHaveText("Patrimonio");
  const vistas = pat.locator('nav[aria-label="Vistas de Patrimonio"] a');
  await expect(vistas.nth(2)).toHaveText("Protección");
  await expect(vistas.nth(2)).toHaveAttribute("aria-current", "page");
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Patrimonio");

  // El titular: cuántos de los cinco (cuatro si no tiene vehículo), y el veredicto en palabras.
  await expect(pat.locator(".mk-hero .mk-lb")).toHaveText("Riesgos cubiertos");
  await expect(pat.locator(".mk-big")).toHaveText(/^[0-5] de [45]$/);
  await expect(pat.locator(".mk-vd")).toHaveText(
    /^(Tus? .+ est(á|án) expuest[ao]s?|(Tres|Cuatro) de los (cuatro|cinco) riesgos están expuestos|Los (cuatro|cinco) riesgos están expuestos|Los (cuatro|cinco) riesgos tienen póliza|Todavía no hay pólizas registradas)$/,
  );

  // Cinco fichas, en el orden del mockup, cada una con su estado; las cubiertas son las del titular.
  const fichas = pat.locator("[data-riesgos] [data-riesgo]");
  expect(await fichas.locator("b").allTextContents()).toEqual([
    "Vida",
    "Salud",
    "Vehículo",
    "Hogar",
    "Ingresos",
  ]);
  for (const chip of await fichas.locator(".mk-chip").allTextContents())
    expect(chip).toMatch(/^(Cubierto|Parcial|Sin cubrir|No aplica)$/);
  const cubiertas = await pat.locator('[data-riesgo="cubierto"]').count();
  expect((await pat.locator(".mk-big").textContent())!.trim().startsWith(`${cubiertas} `)).toBe(
    true,
  );
  // En dos columnas iguales, como el mockup.
  const cajas = await pat
    .locator("[data-riesgos] > *")
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  expect(cajas).toHaveLength(6);
  expect(new Set(cajas).size, `anchos de las fichas: ${cajas.join(", ")}`).toBe(1);

  // Los meses que se aguanta sin ingresos llevan a Planes · Fondos.
  const aguante = pat.locator("[data-aguante]");
  await expect(aguante).toHaveAttribute("href", "/m/fondos");
  await expect(aguante.locator("b")).toHaveText(
    /^(Sin ingresos, aguantás .+ mes(es)?|Sin ingresos, hoy no hay colchón|¿Cuánto aguantás sin ingresos\?)$/,
  );

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Ingresos depende de si cotiza al seguro social: la ficha lo pregunta, y con un «sí» queda a
  // medias, como el mockup («Parcial · Solo el seguro social»). Solo si no hay póliza de ingresos.
  const ingresos = pat.locator('[data-pregunta="cotizaSeguroSocial"]');
  if ((await ingresos.count()) > 0) {
    const pregunta = page.getByRole("dialog", { name: "¿Cotizás al seguro social?" });
    // La ficha es de cliente: se insiste hasta que hidrata.
    await expect(async () => {
      await ingresos.click();
      await expect(pregunta).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 20_000 });
    await expect(pregunta.locator(".mk-note")).toContainText("CCSS");
    await pregunta.getByRole("button", { name: "Sí, cotizo" }).click();
    await expect(pregunta).toHaveCount(0, { timeout: 10_000 });
    await expect(ingresos.locator(".mk-note")).toHaveText("Solo el seguro social", {
      timeout: 20_000,
    });
    await expect(ingresos.locator(".mk-chip")).toHaveText("Parcial");
  }

  // «Agregar póliza · O escaneá el documento»: abre las dos formas; «Llenarla a mano» lleva a la
  // pantalla anterior con el formulario de alta ya abierto.
  const agregar = pat.locator("[data-agregar-poliza]");
  await expect(agregar.locator(".mk-note")).toHaveText("O escaneá el documento");
  const hoja = page.getByRole("dialog", { name: "Agregar póliza" });
  await expect(async () => {
    await agregar.click();
    await expect(hoja).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
  await expect(hoja.getByRole("button", { name: "Escanear el documento" })).toBeVisible();
  await hoja.getByRole("link", { name: "Llenarla a mano" }).click();
  await page.waitForURL(/\/m\/proteccion\?administrar=1&nueva=1$/, { timeout: 20_000 });
  await expect(page.locator(".m-shell [data-pantalla-v2]")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Añadir póliza" })).toBeVisible();
  await ctx.close();
});

test("Patrimonio · Libertad v2 es el mockup: el avance, el año de llegada, el camino y con qué se calcula", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/libertad");
  const pat = page.locator(".m-shell [data-pantalla-v2]");
  await pat.locator("[data-patrimonio-libertad-v2]").waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: el capital objetivo, con «Libertad» marcada y a la vista.
  await expect(pat.locator(".mk-hd .mk-ey")).toHaveText(
    /^(Capital objetivo .+|Sin objetivo todavía)$/,
  );
  await expect(pat.locator(".mk-h1")).toHaveText("Patrimonio");
  const vistas = pat.locator('nav[aria-label="Vistas de Patrimonio"] a');
  await expect(vistas.nth(3)).toHaveText("Libertad");
  await expect(vistas.nth(3)).toHaveAttribute("aria-current", "page");
  await expect(vistas.nth(3)).toBeInViewport({ ratio: 1 });
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Patrimonio");

  // El titular: el avance en porcentaje, y el «?» que explica de dónde sale el objetivo.
  await expect(pat.locator(".mk-hero .mk-lb")).toContainText("Avance hacia tu libertad financiera");
  await expect(pat.locator(".mk-big")).toHaveText(/^(\d{1,3},\d|—) %$/);
  await pat.getByRole("button", { name: "Qué significa" }).click();
  const ayuda = page.getByRole("dialog", { name: "Qué significa" });
  await expect(ayuda).toBeVisible();
  await expect(ayuda.locator(".mk-note")).toContainText("capital objetivo");
  await page.keyboard.press("Escape");
  await expect(ayuda).toHaveCount(0);
  await esperarAppAdelante(page);

  const camino = pat.locator("[data-el-camino]");
  if ((await camino.count()) > 0) {
    // En qué año se llega, con el aporte actual marcado.
    const llegada = pat.locator("[data-llegada]");
    const LLEGADA =
      /^(Llegás en \d{4}|Ya llegaste|Con este aporte no se llega|Faltan más de 80 años)$/;
    await expect(llegada.locator(".mk-vd")).toHaveText(LLEGADA);
    await expect(llegada.locator(".mk-chip")).toHaveText("Con tu aporte actual");

    // El camino: el objetivo rotulado, cuatro años en el eje y todo dentro del gráfico.
    await expect(camino.locator(".mk-h2")).toHaveText("El camino");
    expect(await camino.locator(".mk-tag").allTextContents()).toEqual(["Dato real", "Proyección"]);
    await expect(camino.locator(".mk-ch .mk-mono")).toHaveText(/^Objetivo .+$/);
    const eje = await camino.locator(".mk-r.mk-mono span").allTextContents();
    expect(eje).toHaveLength(4);
    for (const anio of eje) expect(anio).toMatch(/^\d{4}$/);
    const dentro = await camino.locator(".mk-ch").evaluate((ch) => {
      const caja = ch.getBoundingClientRect();
      return [...ch.querySelectorAll("circle, path.mk-lp, path.mk-ln")].every((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= caja.left - 6 &&
          r.right <= caja.right + 6 &&
          r.top >= caja.top - 6 &&
          r.bottom <= caja.bottom + 6
        );
      });
    });
    expect(dentro, "el camino se sale del gráfico").toBe(true);
    // El dato real: si la cuenta tiene cierres que guardaron su capital (la demo sembrada los
    // tiene; la cuenta de esta corrida, no), el trazo verde termina en el punto de hoy, de donde
    // sale la proyección.
    const real = camino.locator("path.mk-ln[data-dato-real]");
    expect(await real.count()).toBeLessThanOrEqual(1);
    if ((await real.count()) === 1) {
      const union = await camino.locator(".mk-ch svg").evaluate((svg) => {
        const trazo = svg.querySelector("path.mk-ln")!.getBoundingClientRect();
        const hoy = svg.querySelector('circle[r="4"]')!.getBoundingClientRect();
        return Math.abs(trazo.right - (hoy.left + hoy.width / 2));
      });
      expect(union, "el dato real no llega al punto de hoy").toBeLessThan(3);
    }

    // Con qué se calcula: elegir más aporte mueve el año sin volver al servidor.
    const calculo = pat.locator("[data-con-que-se-calcula]");
    await expect(calculo.locator(".mk-tag")).toHaveText("Supuesto");
    await expect(calculo.locator(".mk-num").first()).toHaveText(/^\d+(,\d)? % anual$/);
    await expect(calculo.locator("p.mk-note")).toHaveText(/Hoy tenés .+\.$/);
    const aportes = calculo.locator("button.mk-pl");
    await expect(aportes.first()).toHaveAttribute("aria-pressed", "true");
    if ((await aportes.count()) > 1) {
      await aportes.last().click();
      await expect(aportes.last()).toHaveAttribute("aria-pressed", "true");
      await expect(aportes.first()).toHaveAttribute("aria-pressed", "false");
      await expect(llegada.locator(".mk-vd")).toHaveText(LLEGADA);
      await expect(llegada.locator(".mk-chip")).toHaveText(
        /^(\d+ años? antes|El mismo año|Con este aporte sí se llega|Tampoco alcanza|Con tu aporte actual)$/,
      );
      await aportes.first().click();
      await expect(llegada.locator(".mk-chip")).toHaveText("Con tu aporte actual");
    }
  } else {
    await expect(pat.locator("[data-sin-objetivo] b")).toHaveText("Falta saber cuánto gastás");
  }

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // La escalera está en la v2 (ola 1 del doc 24): ya no se va a la pantalla anterior.
  await expect(pat.locator('a[href*="administrar=1"]')).toHaveCount(0);
  const escalera = pat.locator("[data-escalera-v2]");
  if ((await escalera.count()) > 0) {
    await expect(escalera.getByRole("heading", { name: "Tus tres hitos" })).toBeVisible();
    await expect(pat.getByRole("group", { name: "Retorno anual" }).getByRole("button")).toHaveCount(
      4,
    );
  }
  await ctx.close();
});

test("Hoy · Indicadores v2 es el mockup: el dólar, su serie, cuatro indicadores y qué significa para vos", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/indicadores");
  const pat = page.locator(".m-shell [data-pantalla-v2]");
  await pat
    .locator("[data-patrimonio-indicadores-v2]")
    .waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: la fuente y de cuándo es el dato, con «Indicadores» marcada y a la vista.
  await expect(pat.locator(".mk-hd .mk-ey")).toHaveText(
    /^Fuente: BCCR · (actualizado (hoy|ayer)|dato del \d{1,2} [a-z]{3}|sin datos todavía)$/,
  );
  await expect(pat.locator(".mk-h1")).toHaveText("Hoy");
  const vistas = pat.locator('nav[aria-label="Vistas de Hoy"] a');
  await expect(vistas.nth(3)).toHaveText("Indicadores");
  await expect(vistas.nth(3)).toHaveAttribute("aria-current", "page");
  await expect(vistas.nth(3)).toBeInViewport({ ratio: 1 });
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Hoy");

  // El titular: el dólar de venta y lo que cambió, sin afirmar un «ayer» que no fue.
  await expect(pat.locator(".mk-hero .mk-lb")).toHaveText("Dólar · tipo de cambio de venta");
  await expect(pat.locator(".mk-big")).toHaveText(/^(₡[\d.]+,\d{2}|—)$/);
  await expect(pat.locator(".mk-vd")).toHaveText(
    /^([+−]₡[\d.]+,\d{2} frente (a ayer|al dato anterior)|Sin cambios frente (a ayer|al dato anterior)|Primer dato registrado|Todavía no hay datos del BCCR)$/,
  );

  // La serie: tres rangos; cambiar de rango cambia el título sin volver al servidor.
  const serie = pat.locator("[data-serie-del-dolar]");
  const rangos = serie.locator("button.mk-pl");
  expect(await rangos.allTextContents()).toEqual(["30 D", "1 A", "5 A"]);
  await expect(rangos.first()).toHaveAttribute("aria-pressed", "true");
  await expect(serie.locator(".mk-h2")).toHaveText("Últimos 30 días");
  await rangos.nth(2).click();
  await expect(rangos.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(serie.locator(".mk-h2")).toHaveText("Últimos 5 años");
  const dibujo = serie.locator('svg[role="img"]');
  if ((await dibujo.count()) > 0) {
    expect((await dibujo.getAttribute("aria-label")) ?? "").toMatch(
      /^Serie del tipo de cambio de venta: ((sube|baja) de ₡.+ a ₡.+|se mantiene en ₡.+)$/,
    );
    const dentro = await serie.locator(".mk-ch").evaluate((ch) => {
      const caja = ch.getBoundingClientRect();
      const linea = ch.querySelector("path.mk-ln")!.getBoundingClientRect();
      return linea.top >= caja.top - 2 && linea.bottom <= caja.bottom + 2;
    });
    expect(dentro, "el trazo se sale del gráfico").toBe(true);
  } else {
    await expect(serie.locator(".mk-note")).toContainText("Todavía no hay datos suficientes");
  }
  await rangos.first().click();
  await expect(serie.locator(".mk-h2")).toHaveText("Últimos 30 días");

  // Cuatro fichas, las del mockup, cada una con un valor o con la raya de «sin dato».
  const fichas = pat.locator("[data-indicadores] .mk-k");
  expect(await fichas.locator(".mk-l").allTextContents()).toEqual([
    "Dólar · compra",
    "Tasa básica pasiva",
    "Inflación interanual",
    "Política monetaria",
  ]);
  const valores = await fichas.locator(".mk-v").allTextContents();
  expect(valores[0]).toMatch(/^(₡[\d.]+,\d{2}|—)$/);
  for (const v of valores.slice(1)) expect(v).toMatch(/^(−?[\d.]+,\d{2} %|—)$/);
  // Ninguna etiqueta se sale de su ficha.
  const seSale = await fichas.evaluateAll((ks) =>
    ks.some((k) => {
      const caja = k.getBoundingClientRect();
      const r = document.createRange();
      r.selectNodeContents(k.querySelector(".mk-l")!);
      return r.getBoundingClientRect().right > caja.right - 11;
    }),
  );
  expect(seSale, "una etiqueta se sale de su ficha").toBe(false);

  // Qué significa para vos: lo dice con las deudas de la persona, y lleva a Planes · Deudas.
  const paraVos = pat.locator("[data-para-vos]");
  await expect(paraVos).toHaveAttribute("href", "/m/deudas");
  await expect(paraVos.locator(".mk-note")).toHaveText(
    /^(Si la tasa básica sube 1 punto, .+ cuestan? unos .+ más al mes\.|No tenés deudas atadas a la tasa básica: si sube, tus cuotas no cambian\.)$/,
  );

  const m = await page.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - window.innerWidth,
    ojoY: document.querySelector(".m-shell .mk-ey")!.getBoundingClientRect().top + window.scrollY,
  }));
  expect(m.desborde, `el documento desborda ${m.desborde} px`).toBeLessThanOrEqual(0);
  expect(m.ojoY, "el ojo no está a los 58 px del mockup").toBe(58);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // Todos los indicadores están en la v2 (ola 1 del doc 24): al tocar uno, su historia va arriba.
  await expect(pat.locator('a[href*="administrar=1"]')).toHaveCount(0);
  const todos = pat.locator("[data-todos-los-indicadores-v2]");
  await expect(todos).toBeVisible();
  const filas = pat.locator(".mk-rows > button.mk-row");
  expect(await filas.count()).toBeGreaterThan(1);
  await filas.nth(1).click();
  await expect(filas.nth(1)).toHaveAttribute("aria-pressed", "true");
  await ctx.close();
});

test("Asesor v2 es el mockup: la cabecera, el saludo, las sugerencias y el compositor sobre la barra", async ({
  browser,
}) => {
  // Se llega por la barra, que con el shell v2 lleva al Asesor del mockup.
  const { ctx, page } = await abrir(browser, "/m");
  await page.locator(BARRA).getByRole("link", { name: "Asesor", exact: true }).click();
  await page.waitForURL(/\/m\/asesor$/, { timeout: 20_000 });
  const ase = page.locator(".m-shell [data-pantalla-v2]");
  await ase.locator("[data-asesor-v2]").waitFor({ state: "attached", timeout: 30_000 });
  await expect(page.locator(`${BARRA} a[aria-current="page"] .ms2-etq`)).toHaveText("Asesor");

  // La cabecera del mockup: la marca, el ojo, el título y las conversaciones.
  await expect(ase.locator(".mk-hd .mk-cp.mk-l")).toHaveText("C+");
  await expect(ase.locator(".mk-hd .mk-ey")).toHaveText("My Agent C+");
  await expect(ase.locator(".mk-h1")).toHaveText("Asesor");

  // El saludo abre el hilo, en una burbuja del asesor, y dice algo de la persona o invita a preguntar.
  const burbujas = ase.locator(".mkv-hilo .mk-bu");
  await expect(burbujas.first()).toHaveClass(/mk-ai/);
  await expect(burbujas.first()).toHaveText(/^Buenas(, .+)?\. .+[.?]$/);
  // Sin avatar ni aviso de retención encabezando el hilo: eso va en la cabecera y en su hoja.
  await expect(ase.locator(".mkv-ava").first()).toBeHidden();

  // «Conversaciones anteriores» dice hasta dónde llega la conversación y se cierra con Escape.
  await ase.getByRole("button", { name: "Conversaciones anteriores" }).click();
  const hoja = page.getByRole("dialog", { name: "Conversaciones anteriores" });
  await expect(hoja).toBeVisible();
  await expect(hoja.locator(".mk-note").first()).toContainText(
    "Tu historial de chat se guarda por",
  );
  await expect(hoja.getByRole("button", { name: "Enviarme por correo la de hoy" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hoja).toHaveCount(0);

  // Las sugerencias del mockup, con el mes que corre.
  const sugerencias = ase.locator(".mkv-sugerencias .mk-pl");
  await expect(sugerencias).toHaveCount(3);
  await expect(sugerencias.first()).toHaveText(/^¿Cómo cierro [a-z]+\?$/);

  // El compositor: el campo con su texto, enviar apagado hasta que hay algo escrito, y todo por
  // encima de la barra y de lo que flote (acá, la barra de términos), sin taparse entre sí.
  const campo = ase.getByRole("textbox", { name: "Escribile al Asesor" });
  await expect(campo).toHaveAttribute("placeholder", "Preguntá sobre tu plata");
  const enviar = ase.getByRole("button", { name: "Enviar", exact: true });
  await expect(enviar).toBeDisabled();
  await campo.fill("Hola");
  await expect(enviar).toBeEnabled();
  await campo.fill("");
  const cajas = await page.evaluate((sel) => {
    const caja = (q: string) => {
      const el = document.querySelector(q);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    return {
      compositor: caja(".m-shell .mk-cmp"),
      nota: caja(".m-shell .mkv-aviso"),
      barra: caja(sel),
      legal: caja(".legal-accept-bar"),
      ultimo: caja(".m-shell .mkv-sugerencias"),
      alto: window.innerHeight,
    };
  }, BARRA);
  expect(cajas.compositor && cajas.barra && cajas.nota).toBeTruthy();
  const c = cajas.compositor!;
  expect(c.h, "el compositor mide los 54 px del mockup con un renglón").toBe(54);
  expect(c.y + c.h, "el compositor pisa la barra").toBeLessThanOrEqual(cajas.barra!.y);
  if (cajas.legal)
    expect(c.y + c.h, "el compositor pisa la barra de términos").toBeLessThanOrEqual(cajas.legal.y);
  expect(cajas.nota!.y + cajas.nota!.h, "la nota pisa el compositor").toBeLessThanOrEqual(c.y);
  // Con el hilo corto, lo último de la pantalla (las sugerencias) queda por encima de la nota.
  expect(cajas.ultimo!.y + cajas.ultimo!.h).toBeLessThanOrEqual(cajas.nota!.y);

  const desborde = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(desborde, `el documento desborda ${desborde} px`).toBeLessThanOrEqual(0);

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);

  // La ruta de siempre lleva a la nueva, con la pregunta que traía como borrador sin enviar.
  await irA(page, "/m/asistente?consulta=%C2%BFMe%20conviene%3F", BARRA);
  await page.waitForURL(/\/m\/asesor\?consulta=/, { timeout: 20_000 });
  await expect(
    page.locator(".m-shell").getByRole("textbox", { name: "Escribile al Asesor" }),
  ).toHaveValue("¿Me conviene?");
  await expect(page.locator(".m-shell .mkv-hilo .mk-bu.mk-me")).toHaveCount(0);
  await ctx.close();
});

test("Registrar v2 es el mockup: el «+» abre la hoja, el teclado escribe el monto y lo que falta se avisa", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m");
  const mas = page.locator(".m-shell").getByRole("button", { name: "Registrar movimiento" });
  const hoja = page.getByRole("dialog", { name: "Registrar un movimiento" });
  // El «+» es de cliente: se insiste hasta que la hoja abre, en vez de suponer que ya hidrató.
  await expect(async () => {
    if (!(await hoja.isVisible())) await mas.click();
    await expect(hoja).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });

  // Los tres tipos del mockup, con «Gasto» elegido.
  const tipos = hoja.getByRole("group", { name: "Tipo de movimiento" }).getByRole("button");
  await expect(tipos).toHaveText(["Gasto", "Ingreso", "Traslado"]);
  await expect(tipos.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(tipos.nth(0)).toHaveClass(/mk-on/);

  // El teclado: doce teclas, escribe con puntos de miles y borra la última cifra.
  const teclado = hoja.getByRole("group", { name: "Teclado del monto" });
  await expect(teclado.getByRole("button")).toHaveCount(12);
  const monto = hoja.locator("[data-monto]");
  await expect(monto).toHaveText(/^\D{1,3}0$/);
  for (const tecla of ["1", "8", "000"])
    await teclado.getByRole("button", { name: tecla, exact: true }).click();
  await expect(monto).toHaveText(/18\.000$/);
  await teclado.getByRole("button", { name: "Borrar" }).click();
  await expect(monto).toHaveText(/1\.800$/);

  // Un gasto pide sobre, día y cuenta; el día arranca en hoy.
  await expect(hoja.locator("[data-pildora]")).toHaveCount(3);
  await expect(hoja.locator('[data-pildora="fecha"]')).toHaveText("Hoy");
  await expect(hoja.getByRole("button", { name: "Escanear recibo" })).toBeVisible();
  await expect(hoja.getByRole("link", { name: "Dictar" })).toHaveAttribute(
    "href",
    "/m/asesor?dictar=1",
  );

  // Sin sobre no se guarda nada: se avisa qué falta y la hoja sigue abierta.
  await hoja.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(page.locator(".mk-toast.mk-on")).toHaveText("Elegí un sobre");
  await expect(hoja).toBeVisible();

  // El día se elige en su propia hoja: una semana, y Escape cierra esa y no la de registrar.
  await hoja.locator('[data-pildora="fecha"]').click();
  const dias = page.getByRole("dialog", { name: "¿Qué día fue?" });
  await expect(dias.locator(".mk-pl")).toHaveCount(7);
  await dias.getByRole("button", { name: "Ayer", exact: true }).click();
  await expect(dias).toHaveCount(0);
  await expect(hoja.locator('[data-pildora="fecha"]')).toHaveText("Ayer");
  await hoja.locator('[data-pildora="sobre"]').click();
  const sobres = page.getByRole("dialog", { name: "¿De qué sobre?" });
  await expect(sobres).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sobres).toHaveCount(0);
  await expect(hoja).toBeVisible();

  // Cada tipo pide lo suyo y el botón dice qué guarda.
  await tipos.nth(1).click();
  await expect(hoja.locator("[data-pildora]")).toHaveCount(2);
  await expect(hoja.getByRole("button", { name: "Guardar ingreso" })).toBeVisible();
  await tipos.nth(2).click();
  await expect(hoja.locator("[data-pildora]")).toHaveCount(3);
  await expect(hoja.getByRole("button", { name: "Guardar traslado" })).toBeVisible();

  // La hoja no se desplaza por dentro ni se sale del teléfono.
  const medidas = await hoja.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return {
      sobra: el.scrollHeight - el.clientHeight,
      izquierda: r.left,
      derecha: r.right,
      abajo: r.bottom,
      ancho: window.innerWidth,
      alto: window.innerHeight,
    };
  });
  expect(medidas.sobra).toBeLessThanOrEqual(1);
  expect(medidas.izquierda).toBeGreaterThanOrEqual(0);
  expect(medidas.derecha).toBeLessThanOrEqual(medidas.ancho);
  expect(medidas.abajo).toBeLessThanOrEqual(medidas.alto + 1);

  const axe = await new AxeBuilder({ page }).withTags(TAGS).include(".mk-sh.mk-on").analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // «Más opciones» cierra la hoja y abre el menú de siempre, con todo lo demás que se registra.
  await hoja.getByRole("button", { name: "Más opciones" }).click();
  await expect(hoja).toHaveCount(0);
  await expect(page.getByText("¿Qué registrás?")).toBeVisible();

  await ctx.close();
});

test("Cuenta v2 es el mockup: quién es, las ocho secciones y cerrar sesión", async ({
  browser,
}) => {
  // Se llega por el círculo de la cabecera de Hoy.
  const { ctx, page } = await abrir(browser, "/m");
  await page
    .locator(".m-shell [data-pantalla-v2]")
    .getByRole("link", { name: "Cuenta y configuración" })
    .click();
  await page.waitForURL(/\/m\/perfil$/, { timeout: 20_000 });
  const cuenta = page.locator(".m-shell [data-pantalla-v2]");
  await cuenta.locator("[data-cuenta-v2]").waitFor({ state: "visible", timeout: 30_000 });

  // La cabecera del mockup: volver a Hoy y «Cuenta»; ningún núcleo de la barra queda marcado.
  await expect(cuenta.getByRole("link", { name: "Volver a Hoy" })).toHaveAttribute("href", "/m");
  await expect(cuenta.getByRole("heading", { level: 1 })).toHaveText("Cuenta");
  await expect(page.locator(`${BARRA} a[aria-current="page"]`)).toHaveCount(0);

  // La tarjeta: la inicial, el nombre (o el correo), el plan y su estado.
  const tarjeta = cuenta.locator("[data-cuenta-v2]");
  await expect(tarjeta.locator(".mk-av")).toHaveText(/^\S$/);
  await expect(tarjeta.locator("b")).not.toHaveText("");
  await expect(tarjeta.locator(".mk-sub")).toHaveText(
    /^(Plan \S+( · (mensual|anual|de tu hogar))?|Sin plan)$/,
  );
  await expect(tarjeta.locator(".mk-chip")).toHaveText(/^(Activo|No se renueva|Sin plan)$/);

  // Las ocho secciones (M6 · paso 16 · PR 5), en su orden, y cerrar sesión al pie. Ningún ajuste
  // suelto y ninguna puerta a la pantalla de siempre.
  const indice = cuenta.getByRole("navigation", { name: "Secciones de la cuenta" });
  expect(await indice.locator(".mk-row .mk-t b").allTextContents()).toEqual([
    "General",
    "Avisos",
    "Correo y Wallet",
    "Apariencia y accesibilidad",
    "Seguridad y privacidad",
    "Plan y hogar",
    "Perfil financiero e IA",
    "Ayuda y legal",
  ]);
  await expect(cuenta.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await expect(cuenta.locator('a[href*="administrar=1"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(
    0,
  );
  const entrada = await new AxeBuilder({ page })
    .withTags(TAGS)
    .include(".m-shell [data-pantalla-v2]")
    .analyze();
  expect(entrada.violations.map((v) => v.id)).toEqual([]);

  /** Abre una sección desde Cuenta: su nombre arriba y volver a Cuenta. */
  const abrirSeccion = async (nombre: string, ruta: string) => {
    await page.goto("/m/perfil");
    await cuenta.locator("[data-cuenta-v2]").waitFor({ state: "visible", timeout: 30_000 });
    await indice.getByRole("link", { name: new RegExp(`^${nombre}`) }).click();
    await page.waitForURL(new RegExp(`/m/perfil/${ruta}$`), { timeout: 20_000 });
    await expect(cuenta.getByRole("heading", { level: 1 })).toHaveText(nombre);
    await expect(cuenta.getByRole("link", { name: "Volver a Cuenta" })).toHaveAttribute(
      "href",
      "/m/perfil",
    );
  };
  const axeSinNada = async () => {
    const r = await new AxeBuilder({ page })
      .withTags(TAGS)
      .include(".m-shell [data-pantalla-v2]")
      .analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  };

  // Apariencia y accesibilidad: reducir movimiento y transparencia, las insignias y el tema.
  await abrirSeccion("Apariencia y accesibilidad", "apariencia");
  // Solo el contenido: las secciones de la izquierda son del escritorio y en el teléfono no se ven.
  expect(await cuenta.locator(".mkc-contenido .mk-row .mk-t b").allTextContents()).toEqual([
    "Apariencia",
    "Reducir movimiento",
    "Reducir transparencia",
    "Ocultar montos al abrir",
    "Insignias en la barra",
  ]);
  const movimiento = cuenta.getByRole("button", { name: "Reducir movimiento" });
  await expect(async () => {
    if ((await movimiento.getAttribute("aria-pressed")) !== "true") await movimiento.click();
    await expect(movimiento).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator("html")).toHaveAttribute("data-reducir-movimiento", "");
  await movimiento.click();
  await expect(movimiento).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).not.toHaveAttribute("data-reducir-movimiento", "");

  // En un navegador no hay puente iOS, así que la transparencia se puede tocar.
  const transparencia = cuenta.getByRole("button", { name: "Reducir transparencia" });
  await expect(transparencia).toBeEnabled();
  await transparencia.click();
  await expect(transparencia).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-reducir-transparencia", "");
  await transparencia.click();
  await expect(page.locator("html")).not.toHaveAttribute("data-reducir-transparencia", "");

  // Las insignias, prendidas de entrada; al apagarlas la barra deja de mostrarlas.
  const insignias = cuenta.getByRole("button", { name: "Insignias en la barra" });
  await expect(insignias).toHaveAttribute("aria-pressed", "true");
  await insignias.click();
  await expect(page.locator("html")).toHaveAttribute("data-sin-insignias", "");
  await expect(page.locator(`${BARRA} .ms2-insignia`)).toHaveCount(0);
  await insignias.click();
  await expect(page.locator("html")).not.toHaveAttribute("data-sin-insignias", "");

  // La apariencia se elige en su hoja y la fila dice lo elegido; en oscuro axe no ve nada.
  const apariencia = cuenta.getByRole("button", { name: /^Apariencia/ });
  await apariencia.click();
  const hoja = page.getByRole("dialog", { name: "Apariencia" });
  await expect(hoja.locator(".mk-pl")).toHaveText(["Según el sistema", "Claro", "Oscuro"]);
  await hoja.getByRole("button", { name: "Oscuro" }).click();
  await expect(hoja).toHaveCount(0);
  await expect(apariencia.locator(".mk-sub")).toHaveText("Oscuro");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  // Recién cambiado el tema, los rótulos todavía se están repintando: se insiste unos segundos.
  await expect(axeSinNada).toPass({ timeout: 8_000 });
  await apariencia.click();
  await hoja.getByRole("button", { name: "Claro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // General: la moneda ofrece las de la app; Escape cierra sin cambiar nada.
  await abrirSeccion("General", "general");
  await cuenta.getByRole("button", { name: /^Moneda principal/ }).click();
  const monedas = page.getByRole("dialog", { name: "Moneda principal" });
  await expect(monedas.locator(".mk-pl.mk-on")).toHaveCount(1);
  await expect(monedas.locator(".mk-pl").filter({ hasText: "Colones (₡)" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(monedas).toHaveCount(0);
  await expect(cuenta.getByRole("button", { name: /^Zona horaria/ })).toBeVisible();
  await axeSinNada();

  // Avisos: los interruptores a la vista, sin una hoja; no se toca ninguno (es la cuenta de CI).
  await abrirSeccion("Avisos", "avisos");
  await expect(cuenta.getByRole("button", { name: "En la app" })).toBeVisible();
  await expect(cuenta.getByRole("button", { name: "Por correo" })).toBeVisible();
  await axeSinNada();

  // Seguridad y privacidad: la biometría es de la app del teléfono, y la contraseña.
  await abrirSeccion("Seguridad y privacidad", "seguridad");
  const biometria = cuenta.getByRole("button", { name: "Pedir Face ID al abrir" });
  await expect(biometria).toBeDisabled();
  await expect(biometria).toHaveAttribute("aria-pressed", "false");
  // La contraseña se cambia en el lugar, sin hoja (ola 1 del doc 24); «Cancelar» la cierra.
  await cuenta.getByRole("button", { name: /^Cambiar contraseña/ }).click();
  const enElLugar = cuenta.locator("[data-contrasena-en-el-lugar]");
  await expect(enElLugar.getByLabel("Nueva contraseña")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Cambiar contraseña" })).toHaveCount(0);
  await axeSinNada();
  await enElLugar.getByRole("button", { name: "Cancelar" }).click();
  await expect(enElLugar).toHaveCount(0);

  // Ayuda y legal (ola 1 del doc 24): lo legal, tus datos y, al final, borrar.
  await abrirSeccion("Ayuda y legal", "ayuda-y-legal");
  await cuenta.getByRole("button", { name: "Exportar o importar datos" }).click();
  const datos = page.getByRole("dialog", { name: "Exportar o importar datos" });
  await expect(datos.getByRole("button", { name: "Descargar mis datos" })).toBeVisible();
  await expect(datos.getByRole("link", { name: "Ir a correos del banco" })).toHaveAttribute(
    "href",
    "/m/perfil/correo-y-wallet",
  );
  await page.keyboard.press("Escape");
  await expect(cuenta.getByRole("button", { name: "Borrar todos mis datos" })).toBeVisible();
  await axeSinNada();

  // Correo y Wallet: los correos del banco, y «Conectar mi Wallet» en su lugar, apagado (doc 23).
  await abrirSeccion("Correo y Wallet", "correo-y-wallet");
  const conectar = cuenta.locator("[data-conectar-wallet-v2]");
  await expect(conectar).toHaveAttribute("aria-disabled", "true");
  await expect(cuenta.locator(".mkc-indice")).toBeHidden();
  await expect(conectar.locator(".mk-chip")).toHaveText("Pronto");
  await axeSinNada();

  // Volver a Cuenta desde una sección.
  await cuenta.getByRole("link", { name: "Volver a Cuenta" }).click();
  await page.waitForURL(/\/m\/perfil$/, { timeout: 20_000 });

  // La pantalla de siempre sigue en su dirección hasta el doc 24, con su cabecera.
  await page.goto("/m/perfil?administrar=1");
  await expect(page.locator(".m-shell [data-cuenta-v2]")).toHaveCount(0);
  await expect(page.getByText("Configuración", { exact: true }).first()).toBeVisible();

  await ctx.close();
});

test("El movimiento del mockup: la app queda detrás de la hoja", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, "/m");
  const hoy = page.locator(".m-shell [data-pantalla-v2]");
  await hoy.waitFor({ state: "visible", timeout: 30_000 });

  // ── La app «detrás»: con una hoja abierta, el contenido, la barra y el «+» se achican al 93 %.
  const escalas = () =>
    page.evaluate((barra) => {
      const de = (q: string) => {
        const el = document.querySelector(q);
        return el ? getComputedStyle(el).scale : "falta";
      };
      return [de(".m-shell .mk-app > .mk-sc"), de(barra), de(".m-shell .m-fab")];
    }, BARRA);
  expect(await escalas()).toEqual(["none", "none", "none"]);
  const mas = page.locator(".m-shell").getByRole("button", { name: "Registrar movimiento" });
  const hoja = page.getByRole("dialog", { name: "Registrar un movimiento" });
  await expect(async () => {
    if (!(await hoja.isVisible())) await mas.click();
    await expect(hoja).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect.poll(escalas).toEqual(["0.93", "0.93", "0.93"]);
  // Una elección encima no la achica otra vez, y al cerrarla sigue detrás de la hoja.
  await hoja.locator('[data-pildora="fecha"]').click();
  await expect(page.getByRole("dialog", { name: "¿Qué día fue?" })).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await escalas()).toEqual(["0.93", "0.93", "0.93"]);
  // Al cerrar la hoja todo vuelve a su tamaño y a su origen de siempre.
  await page.keyboard.press("Escape");
  await expect(hoja).toHaveCount(0);
  await expect.poll(escalas).toEqual(["none", "none", "none"]);
  await expect
    .poll(() =>
      page.evaluate(() => [
        document.querySelectorAll(".mkv-detras, .mkv-vuelve").length,
        (document.querySelector(".m-shell .m-fab") as HTMLElement).style.transformOrigin,
      ]),
    )
    .toEqual([0, ""]);

  await ctx.close();
});

test("El movimiento del mockup: «Ritmo del mes» se explora con el dedo", async ({ browser }) => {
  const { ctx, page } = await abrir(browser, "/m");
  const hoy = page.locator(".m-shell [data-pantalla-v2]");
  await hoy.waitFor({ state: "visible", timeout: 30_000 });
  // Al pasar por el gráfico aparecen el cursor y la etiqueta del día; al salir, se van.
  const grafico = hoy.locator("[data-ritmo-explorable]");
  test.skip((await grafico.count()) === 0, "la cuenta de CI no tiene ritmo que dibujar este mes");
  // Al centro de la ventana: lejos de la barra y de lo que flota sobre ella.
  await grafico.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const caja = (await grafico.boundingBox())!;
  await expect(hoy.locator(".mk-tip")).toHaveCount(0);
  const etiqueta = hoy.locator(".mk-tip");
  // El gráfico es de cliente: hasta que hidrata, pasar por encima no hace nada. Se insiste —salir y
  // volver a entrar— en vez de suponer que ya hidrató.
  await expect(async () => {
    await page.mouse.move(caja.x + caja.width / 2, caja.y - 60);
    // El día 1 cae a 6 de 318 del borde (1,9 %): se apunta ahí, no a «cerca del borde».
    await page.mouse.move(caja.x + caja.width * (6 / 318), caja.y + caja.height / 2);
    await expect(etiqueta).toHaveText(/^Día 1 · \S+ · ideal \S+$/, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(hoy.locator(".mk-cx")).toHaveCount(1);
  // La etiqueta no se sale de la tarjeta ni ensancha la página.
  const medidas = await page.evaluate(() => {
    const t = document.querySelector(".m-shell .mk-tip")!.getBoundingClientRect();
    return {
      izquierda: t.left,
      derecha: t.right,
      sobra: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(medidas.izquierda).toBeGreaterThanOrEqual(0);
  expect(medidas.derecha).toBeLessThanOrEqual(ANCHO.width);
  expect(medidas.sobra).toBe(0);
  // Al salir del gráfico, se van.
  await page.mouse.move(caja.x + caja.width / 2, caja.y - 120);
  await expect(etiqueta).toHaveCount(0);

  await ctx.close();
});

test("Flujo · Recurrentes v2: «Un cargo se repite · Sumar», si la cuenta tiene uno", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/recurrentes");
  const flujo = page.locator(".m-shell [data-pantalla-v2]");
  await flujo.locator("[data-flujo-recurrentes-v2]").waitFor({ state: "visible", timeout: 30_000 });
  const tarjeta = flujo.locator("[data-cargo-que-se-repite]");
  // La cuenta de CI puede no tener ningún cargo que se repita: entonces la tarjeta no aparece, y
  // eso también es lo correcto. No se toca «Sumar»: cambiaría el presupuesto de la cuenta de CI.
  test.skip((await tarjeta.count()) === 0, "la cuenta de CI no tiene un cargo que se repita");
  await expect(tarjeta.locator("b")).toHaveText(/^Un cargo de \S+ se repite$/);
  await expect(tarjeta.locator(".mk-note")).toHaveText(
    /^(.+ · )?([a-zé]+ mes seguido|\d+ meses seguidos|[A-ZÉ][a-zé]+ mes seguido)\. ¿Lo sumamos\?$/,
  );
  await expect(tarjeta.getByRole("button", { name: /^Sumar .+ a tus recurrentes$/ })).toHaveText(
    "Sumar",
  );
  // Es la última tarjeta de la pantalla, como en el mockup.
  await expect(flujo.locator(".mk-card").last()).toHaveAttribute("data-cargo-que-se-repite", "");
  const axe = await new AxeBuilder({ page })
    .withTags(TAGS)
    .include(".m-shell [data-cargo-que-se-repite]")
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await ctx.close();
});

test("Asesor v2: cada respuesta dice «Basado en», con las etiquetas del mockup", async ({
  browser,
}) => {
  const { ctx, page } = await abrir(browser, "/m/asesor");
  // La ruta del chat rechaza el origen del servidor de pruebas («Origen no permitido»): acá se
  // responde con lo que devuelve la ruta (cómo se calcula y se guarda lo cubren
  // `basado-en.test.ts` y `chat-store-basado-en.test.ts`). Lo que se prueba es la pantalla.
  await page.route("**/api/assistant/chat", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: "Te alcanza, pero queda justo: en Restaurantes te quedan ₡9.000.",
        action: null,
        basadoEn: ["Hoy", "Sobres"],
        messageIds: { user: null, assistant: null },
      }),
    }),
  );
  const ase = page.locator(".m-shell [data-pantalla-v2]");
  await ase.locator("[data-asesor-v2]").waitFor({ state: "attached", timeout: 30_000 });
  const campo = ase.getByRole("textbox", { name: "Escribile al Asesor" });
  const enviar = ase.getByRole("button", { name: "Enviar", exact: true });
  // El compositor es de cliente: se insiste hasta que hidrata y deja enviar.
  await expect(async () => {
    await campo.fill("¿Me alcanza para la cena del viernes?");
    await expect(enviar).toBeEnabled({ timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
  await enviar.click();

  // La respuesta llega con la fila del mockup, dentro de su burbuja: «Basado en» en neutro y
  // cada parte de la app en verde.
  const fila = ase.locator(".mk-bu.mk-ai [data-basado-en]").last();
  await expect(fila).toBeVisible({ timeout: 20_000 });
  expect(await fila.locator("span").allTextContents()).toEqual(["Basado en", "Hoy", "Sobres"]);
  await expect(fila).toHaveClass(/mk-r/);
  await expect(fila.locator("span").first()).toHaveClass(/mk-tag mk-neu/);
  for (const i of [1, 2]) await expect(fila.locator("span").nth(i)).toHaveClass(/mk-tag mk-pos/);
  // En una sola fila, dentro de la burbuja.
  const m = await fila.evaluate((el) => {
    const tags = [...el.children].map((c) => c.getBoundingClientRect());
    const bu = el.closest(".mk-bu")!.getBoundingClientRect();
    return {
      unaFila: new Set(tags.map((t) => Math.round(t.top))).size === 1,
      dentro: tags.every((t) => t.left >= bu.left && t.right <= bu.right),
      alto: Math.round(tags[0]!.height),
    };
  });
  expect(m).toEqual({ unaFila: true, dentro: true, alto: 20 });

  const r = await new AxeBuilder({ page })
    .include(".m-shell [data-pantalla-v2]")
    .withTags(TAGS)
    .analyze();
  expect(r.violations.map((v) => `${v.id}(${v.nodes.length})`)).toEqual([]);
  await ctx.close();
});

test("Acceso v2 es el mockup: la marca, las formas de entrar, y entra de verdad", async ({
  browser,
}) => {
  // Sin sesión: es la puerta de entrada. Hay que DECIRLO: `browser.newContext()` hereda el `use`
  // del config, y ahí está la sesión compartida (`storageState: ESTADO_SESION`). Con sesión,
  // /m/login redirige a /m (middleware) y esta pantalla no se ve nunca.
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: ANCHO,
    colorScheme: "light",
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await page.goto("/m/login", { waitUntil: "networkidle" });
  const acceso = page.locator(".m-shell [data-acceso-v2]");
  await acceso.waitFor({ state: "visible", timeout: 30_000 });

  await expect(acceso.getByRole("heading", { level: 1 })).toHaveText("CARTERA+");
  await expect(acceso.locator(".mk-sub")).toHaveText(
    "Sabé cuánto podés gastar hoy sin descuidar lo que viene.",
  );
  // En el navegador no hay Apple (solo existe dentro de la app en iOS); Google y el correo, sí.
  await expect(acceso.getByRole("button", { name: "Continuar con Apple" })).toHaveCount(0);
  await expect(acceso.getByRole("button", { name: "Continuar con Google" })).toBeVisible();
  await expect(acceso.getByText("o con tu correo")).toBeVisible();
  await expect(acceso.getByRole("link", { name: "¿Olvidaste tu contraseña?" })).toHaveAttribute(
    "href",
    "/m/reset-password",
  );
  await expect(acceso.getByRole("link", { name: "Términos" })).toHaveAttribute("href", "/terminos");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(
    0,
  );
  const axe = await new AxeBuilder({ page }).withTags(TAGS).include(".m-shell").analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Una contraseña equivocada se avisa y el correo queda escrito.
  const correo = acceso.getByLabel("Correo electrónico");
  await correo.fill(process.env.E2E_EMAIL!);
  await acceso.getByLabel("Contraseña").fill("no-es-la-contraseña");
  await acceso.getByRole("button", { name: "Entrar" }).click();
  await expect(acceso.getByRole("alert")).toHaveText(
    "Correo o contraseña incorrectos. Si creaste tu cuenta con Google, tocá «Continuar con Google».",
  );
  await expect(correo).toHaveValue(process.env.E2E_EMAIL!);

  // Y con la de verdad, entra a Hoy.
  await acceso.getByLabel("Contraseña").fill(process.env.E2E_PASSWORD!);
  await acceso.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/m$/, { timeout: 30_000 });
  await ctx.close();
});

test("axe con la barra montada: 0 critical y ninguna regla dentro de la barra", async ({
  browser,
}) => {
  for (const ruta of ["/m", "/m/patrimonio"]) {
    const { ctx, page } = await abrir(browser, ruta);
    const r = await new AxeBuilder({ page }).include(BARRA).withTags(TAGS).analyze();
    expect(
      r.violations.map((v) => `${v.id}(${v.nodes.length})`),
      `${ruta}: violaciones dentro de la barra`,
    ).toEqual([]);
    await ctx.close();
  }
});

test("Todo gráfico que cuenta algo en el tiempo se explora con el dedo", async ({ browser }) => {
  // La cuenta de CI es mínima: un gráfico sin historia no se dibuja. Se recorre cada pantalla y se
  // explora lo que haya; al menos uno tiene que existir para que la prueba diga algo.
  const rutas = [
    "/m/mis-acciones?tab=progreso",
    "/m/mi-base-financiera",
    "/m/ingresos",
    "/m/deudas",
    "/m/patrimonio",
    "/m/inversiones",
    "/m/libertad",
    "/m/indicadores",
  ];
  let explorados = 0;
  for (const ruta of rutas) {
    const { ctx, page } = await abrir(browser, ruta);
    const pantalla = page.locator(".m-shell [data-pantalla-v2]");
    await pantalla.first().waitFor({ state: "visible", timeout: 30_000 });
    const graficos = pantalla.locator("[data-explorable]");
    for (let i = 0; i < (await graficos.count()); i++) {
      const g = graficos.nth(i);
      await g.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const caja = (await g.boundingBox())!;
      const etiqueta = g.locator(".mk-tip");
      // Es de cliente: hasta que hidrata, pasar por encima no hace nada. Se insiste.
      await expect(async () => {
        await page.mouse.move(caja.x + caja.width / 2, caja.y - 80);
        await page.mouse.move(caja.x + caja.width * 0.98, caja.y + caja.height / 2);
        await expect(etiqueta).toHaveText(/\S+ · \S+/, { timeout: 1_000 });
      }).toPass({ timeout: 20_000 });
      await expect(g.locator(".mk-cx")).toHaveCount(1);
      // La etiqueta no se sale de la pantalla ni la ensancha.
      const m = await etiqueta.evaluate((t) => {
        const r = t.getBoundingClientRect();
        return {
          izq: r.left,
          der: r.right,
          sobra: document.documentElement.scrollWidth - innerWidth,
        };
      });
      expect(m.izq).toBeGreaterThanOrEqual(0);
      expect(m.der).toBeLessThanOrEqual(ANCHO.width);
      expect(m.sobra).toBeLessThanOrEqual(0);
      // Al salir, se va.
      await page.mouse.move(caja.x + caja.width / 2, caja.y - 80);
      await expect(etiqueta).toHaveCount(0);
      explorados++;
    }
    await ctx.close();
  }
  test.skip(explorados === 0, "la cuenta de CI no tiene historia que dibujar");
});
