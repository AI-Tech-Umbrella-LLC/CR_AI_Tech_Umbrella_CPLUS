/**
 * La apariencia de `/m` en un navegador de verdad: el tema elegido no cambia al recorrer la app, y
 * con «Según el sistema» la app sigue al teléfono en cualquier pantalla.
 *
 * El defecto que cuida: entrar a Cuenta ponía el tema del TELÉFONO antes de leer la preferencia
 * guardada, y ahí se quedaba hasta reabrir la app. Por eso se mira cada valor que tuvo `data-theme`
 * y no solo el final: un instante en el tema equivocado también es el defecto.
 *
 * El nombre empieza como el de `barra-inferior-movil.spec.ts` para que lo tome el filtro del job
 * `E2E nav-v2`, el único que compila con `NEXT_PUBLIC_M_SHELL_V2=1`. Sin la bandera se salta.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

import { apareceA, irA } from "./navegar";
import { congelarReloj } from "./reloj";
import { ESTADO_SESION } from "./sesion";

const BARRA = ".m-shell nav.ms2-barra";
const CLAVE = "ca-theme"; // THEME_KEY en src/components/layout/theme-provider.tsx
type Tema = "light" | "dark";
type Preferencia = "system" | Tema;
const NOMBRE = { system: "Según el sistema", light: "Claro", dark: "Oscuro" } as const;

type Registro = { temas: string[]; filas: string[]; oculta: boolean };
declare global {
  interface Window {
    __apariencia: Registro;
  }
}

let banderaEncendida = false;

test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/m", ".m-shell");
  banderaEncendida = await apareceA(page, BARRA);
  await ctx.close();
});

test.beforeEach(() => {
  test.skip(!banderaEncendida, "requiere NEXT_PUBLIC_M_SHELL_V2=1 en el build del servidor");
});

/** Abre Hoy con una preferencia ya guardada y el teléfono en `telefono`, y anota lo que se ve. */
async function abrirHoy(
  browser: Browser,
  guardada: Preferencia | null,
  telefono: Tema,
  antes?: () => void,
) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: { width: 390, height: 844 },
    colorScheme: telefono,
    reducedMotion: "reduce",
  });
  await ctx.addInitScript(
    ({ clave, valor }) => {
      // Solo la primera vez: al reabrir manda lo que haya guardado la app.
      if (valor && !localStorage.getItem(clave)) localStorage.setItem(clave, valor);

      const r: Registro = { temas: [], filas: [], oculta: false };
      window.__apariencia = r;
      const anotar = (lista: string[], v: string | null | undefined) => {
        if (v && lista.at(-1) !== v) lista.push(v);
      };
      new MutationObserver((cambios) => {
        for (const c of cambios) if (c.type === "attributes") anotar(r.temas, c.oldValue);
        anotar(r.temas, document.documentElement?.getAttribute("data-theme"));
        // Lo que dice la fila «Apariencia» de Cuenta, en cada momento en que existe.
        for (const fila of document.querySelectorAll("button.mk-row"))
          if (fila.querySelector("b")?.textContent === "Apariencia")
            anotar(r.filas, fila.querySelector(".mk-sub")?.textContent);
      }).observe(document, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["data-theme"],
        attributeOldValue: true,
      });

      // Para simular la app en segundo plano: Playwright no la puede ocultar.
      Object.defineProperty(document, "visibilityState", {
        get: () => (r.oculta ? "hidden" : "visible"),
      });
    },
    { clave: CLAVE, valor: guardada },
  );
  if (antes) await ctx.addInitScript(antes);
  const page = await ctx.newPage();
  await congelarReloj(page);
  await irA(page, "/m", BARRA);
  await hidratada(page);
  return { ctx, page };
}

/** La app ya responde: React tomó el control de la barra. */
async function hidratada(page: Page) {
  await page.waitForFunction(
    (sel) => Object.keys(document.querySelector(sel) ?? {}).some((k) => k.startsWith("__react")),
    BARRA,
  );
}

const registro = (page: Page) => page.evaluate(() => window.__apariencia);
const tema = (page: Page) => page.locator("html");

/** De Hoy a Cuenta, y de ahí a «Apariencia y accesibilidad» (M6 · paso 16 · PR 5). */
async function irACuenta(page: Page) {
  await page.getByRole("link", { name: "Cuenta y configuración" }).first().click();
  await page.waitForURL(/\/m\/perfil$/);
  await page.getByRole("link", { name: /^Apariencia y accesibilidad/ }).click();
  await page.waitForURL(/\/m\/perfil\/apariencia$/);
  await expect(filaApariencia(page)).toBeVisible();
}

const filaApariencia = (page: Page) => page.locator("button.mk-row", { hasText: "Apariencia" });

async function elegir(page: Page, nombre: string) {
  await filaApariencia(page).click();
  const hoja = page.getByRole("dialog", { name: "Apariencia" });
  await hoja.getByRole("button", { name: nombre, exact: true }).click();
  await expect(hoja).toHaveCount(0);
}

async function ocultar(page: Page, oculta: boolean) {
  await page.evaluate((o) => {
    window.__apariencia.oculta = o;
    document.dispatchEvent(new Event("visibilitychange"));
  }, oculta);
}

for (const guardada of ["light", "dark", "system"] as const) {
  for (const telefono of ["light", "dark"] as const) {
    const esperado = guardada === "system" ? telefono : guardada;
    test(`«${NOMBRE[guardada]}» con el teléfono en ${telefono}: el tema no cambia al recorrer la app`, async ({
      browser,
    }) => {
      const { ctx, page } = await abrirHoy(browser, guardada, telefono);
      try {
        await expect(tema(page)).toHaveAttribute("data-theme", esperado);

        await irACuenta(page);
        await expect(filaApariencia(page)).toContainText(NOMBRE[guardada]);
        await expect(tema(page)).toHaveAttribute("data-theme", esperado);

        // Otra sección de Cuenta (M6 · paso 16 · PR 5), sin salir de la app: el tema sigue igual.
        await page.getByRole("link", { name: "Volver a Cuenta" }).click();
        await page.waitForURL(/\/m\/perfil$/);
        await page.getByRole("link", { name: /^General/ }).click();
        await page.waitForURL(/\/m\/perfil\/general$/);
        const fila = page.getByRole("button", { name: /^Moneda principal/ });
        await expect(fila).toBeVisible();
        await expect(tema(page)).toHaveAttribute("data-theme", esperado);

        // Con pendientes se llama «Hoy, 1 acción pendiente»: la insignia llega cuando llega.
        await page
          .locator(BARRA)
          .getByRole("link", { name: /^Hoy\b/ })
          .click();
        await page.waitForURL(/\/m$/);
        await expect(fila).toHaveCount(0);

        // Todo fue navegación dentro de la app, así que el registro cubre el recorrido entero.
        const r = await registro(page);
        expect(r.temas, "cada valor que tuvo data-theme").toEqual([esperado]);
        expect(r.filas, "cada valor que mostró la fila Apariencia").toEqual([NOMBRE[guardada]]);
      } finally {
        await ctx.close();
      }
    });
  }
}

test("entrar directo a Cuenta: la fila no nombra una opción que no es", async ({ browser }) => {
  const { ctx, page } = await abrirHoy(browser, "light", "dark");
  try {
    await irA(page, "/m/perfil/apariencia", BARRA);
    await expect(filaApariencia(page)).toContainText("Claro");
    const r = await registro(page);
    expect(r.temas).toEqual(["light"]);
    expect(r.filas).toEqual(["Claro"]);
  } finally {
    await ctx.close();
  }
});

for (const guardada of ["system", null] as const) {
  test(`el teléfono cambia de modo estando en Hoy, ${guardada ? "con «Según el sistema»" : "sin haber elegido nunca"}`, async ({
    browser,
  }) => {
    const { ctx, page } = await abrirHoy(browser, guardada, "light");
    try {
      await expect(tema(page)).toHaveAttribute("data-theme", "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(tema(page)).toHaveAttribute("data-theme", "dark");
      await page.emulateMedia({ colorScheme: "light" });
      await expect(tema(page)).toHaveAttribute("data-theme", "light");
      expect((await registro(page)).temas).toEqual(["light", "dark", "light"]);
    } finally {
      await ctx.close();
    }
  });
}

test("el teléfono cambia de modo con un tema fijo: la elección se respeta", async ({ browser }) => {
  const { ctx, page } = await abrirHoy(browser, "light", "light");
  try {
    await page.emulateMedia({ colorScheme: "dark" });
    await ocultar(page, true);
    await ocultar(page, false);
    await irACuenta(page);
    expect((await registro(page)).temas).toEqual(["light"]);
  } finally {
    await ctx.close();
  }
});

test("la barra de estado del teléfono sigue al tema cuando cambia estando en Hoy", async ({
  browser,
}) => {
  const { ctx, page } = await abrirHoy(browser, "system", "light", () => {
    // Un puente de Capacitor con un solo plugin: el de la barra de estado.
    // `@capacitor/core` rearma `window.Capacitor` al cargar, y de ahí toma la plataforma y los
    // plugins: por eso van también `CapacitorCustomPlatform` y `PluginHeaders`.
    const pedidos: string[] = [];
    Object.assign(window, {
      __barra: pedidos,
      CapacitorCustomPlatform: { name: "ios", plugins: {} },
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "ios",
        PluginHeaders: [{ name: "StatusBar", methods: [] }],
        isPluginAvailable: (nombre: string) => nombre === "StatusBar",
        Plugins: {
          StatusBar: { setStyle: async ({ style }: { style: string }) => void pedidos.push(style) },
        },
      },
    });
  });
  try {
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(tema(page)).toHaveAttribute("data-theme", "dark");
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __barra: string[] }).__barra))
      .toEqual(["LIGHT", "DARK"]);
  } finally {
    await ctx.close();
  }
});

test("con la app en segundo plano no cambia nada, y al volver se pone al día", async ({
  browser,
}) => {
  const { ctx, page } = await abrirHoy(browser, "system", "light");
  try {
    // Un cambio pasajero mientras está oculta, como el de la imagen del selector de apps.
    await ocultar(page, true);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.emulateMedia({ colorScheme: "light" });
    await ocultar(page, false);
    expect((await registro(page)).temas).toEqual(["light"]);

    // Uno de verdad: el teléfono pasó a oscuro mientras la app estaba en segundo plano.
    await ocultar(page, true);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(tema(page)).toHaveAttribute("data-theme", "light");
    await ocultar(page, false);
    await expect(tema(page)).toHaveAttribute("data-theme", "dark");
  } finally {
    await ctx.close();
  }
});

test("elegir en Cuenta cambia el tema, se conserva al reabrir y «Según el sistema» vuelve a seguir", async ({
  browser,
}) => {
  const { ctx, page } = await abrirHoy(browser, "system", "dark");
  try {
    await irACuenta(page);
    await elegir(page, "Claro");
    await expect(tema(page)).toHaveAttribute("data-theme", "light");
    await expect(filaApariencia(page)).toContainText("Claro");

    // Reabrir la app: otra página, con el mismo almacenamiento.
    await page.close();
    const otra = await ctx.newPage();
    await congelarReloj(otra);
    await irA(otra, "/m", BARRA);
    await hidratada(otra);
    await irACuenta(otra);
    await expect(filaApariencia(otra)).toContainText("Claro");
    expect((await registro(otra)).temas).toEqual(["light"]);

    await elegir(otra, "Según el sistema");
    await expect(tema(otra)).toHaveAttribute("data-theme", "dark");
    await otra.emulateMedia({ colorScheme: "light" });
    await expect(tema(otra)).toHaveAttribute("data-theme", "light");
  } finally {
    await ctx.close();
  }
});
