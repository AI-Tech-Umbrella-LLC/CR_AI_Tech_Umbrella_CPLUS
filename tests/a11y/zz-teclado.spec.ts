/**
 * El teclado del teléfono no tapa NINGÚN campo de `/m`.
 *
 * Recorre las pantallas con campos, abre sus hojas y formularios, enfoca cada campo de texto y
 * comprueba que quede entero entre la barra de estado y el teclado, sin nada encima. Simula la app
 * de iOS como es de verdad: el teclado se avisa con `keyboardWillShow` y `visualViewport` NO cambia
 * (ver `lib/teclado.ts`); medir con `visualViewport` es lo que hacía fallar la app y pasar la prueba.
 *
 * Se llama `zz-` para correr al final: toca botones que pueden escribir en la base de la corrida.
 */
import { test, expect, type Browser, type Page } from "@playwright/test";

import { congelarReloj } from "./reloj";
import { ESTADO_SESION } from "./sesion";

const VENTANA = { width: 402, height: 874 };
const TECLADO = 335;
const BARRA_DE_ESTADO = 59;
/** Cuánto se explora cada pantalla, para no alargar la corrida. */
const TOPE_MS = 60_000;
/** Inicio lleva el menú de crear, con todos los formularios adentro. */
const TOPE_INICIO_MS = 150_000;

const RUTAS = [
  "/m/asesor",
  "/m",
  "/m/perfil?administrar=1",
  "/m/mi-base-financiera?administrar=1",
  "/m/gastos?administrar=1",
  "/m/ingresos?administrar=1",
  "/m/transacciones?administrar=1",
  "/m/deudas?administrar=1",
  "/m/metas?administrar=1",
  "/m/patrimonio?administrar=1",
  "/m/inversiones?administrar=1",
  "/m/proteccion?administrar=1",
  "/m/libertad?administrar=1",
  "/m/configurar/presupuesto",
  "/m/perfil-financiero",
];

type Tapado = { donde: string; campo: string; arriba: number; abajo: number; encima: string };

async function abrirComoApp(browser: Browser) {
  const ctx = await browser.newContext({
    storageState: ESTADO_SESION,
    viewport: VENTANA,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  // Solo la plataforma: `isNativePlatform` en falso, para que nadie llame a un plugin que no está.
  await ctx.addInitScript(() => {
    // Con `set` vacío: `@capacitor/core`, al cargarse, reemplaza estas funciones por las suyas, que
    // en un navegador contestan «web» y dejarían la prueba sin teclado.
    const fijo = (valor: () => unknown) => ({ get: () => valor, set: () => {}, enumerable: true });
    const capacitor = { Plugins: {} };
    Object.defineProperty(
      capacitor,
      "getPlatform",
      fijo(() => "ios"),
    );
    Object.defineProperty(
      capacitor,
      "isNativePlatform",
      fijo(() => false),
    );
    (window as unknown as { Capacitor: unknown }).Capacitor = capacitor;
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5_000);
  page.setDefaultNavigationTimeout(30_000);
  await congelarReloj(page);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send(
    "Emulation.setSafeAreaInsetsOverride" as never,
    {
      insets: { top: BARRA_DE_ESTADO, bottom: 34, left: 0, right: 0 },
    } as never,
  );
  return { ctx, page };
}

const CAMPOS = "input:visible, textarea:visible";
const SIN_TECLADO =
  "button checkbox color date datetime-local file hidden month radio range reset submit time week";

/** Enfoca cada campo a la vista que no se haya probado y anota los que quedan tapados. */
async function probarCampos(page: Page, donde: string, vistos: Set<string>, tapados: Tapado[]) {
  const n = Math.min(await page.locator(CAMPOS).count(), 20);
  for (let i = 0; i < n; i++) {
    const campo = page.locator(CAMPOS).nth(i);
    const nombre = await campo
      .evaluate((nodo, sinTeclado) => {
        const e = nodo as HTMLInputElement;
        if (e.readOnly || e.disabled || sinTeclado.split(" ").includes(e.type)) return null;
        const hoja = e.closest("[role=dialog]")?.getAttribute("aria-label") ?? "la pantalla";
        const rotulo = e.getAttribute("aria-label") || e.labels?.[0]?.textContent || e.placeholder;
        return `${(rotulo || e.name || e.id || "sin nombre").trim().slice(0, 50)} (${hoja})`;
      }, SIN_TECLADO)
      .catch(() => null);
    if (!nombre || vistos.has(nombre)) continue;
    vistos.add(nombre);
    const m = await campo
      .evaluate(async (nodo, alto) => {
        const e = nodo as HTMLElement;
        const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
        e.focus();
        const ev = new Event("keyboardWillShow") as Event & { keyboardHeight: number };
        ev.keyboardHeight = alto;
        window.dispatchEvent(ev);
        await esperar(700);
        const abierto = document.documentElement.hasAttribute("data-m-teclado");
        const r = e.getBoundingClientRect();
        const limite = window.innerHeight - alto;
        const c = document.elementFromPoint(
          r.left + r.width / 2,
          Math.min(r.top + r.height / 2, limite - 4),
        );
        const propio =
          !c || c === e || c.contains(e) || Boolean(e.closest("label")?.contains(c as Node));
        e.blur();
        window.dispatchEvent(new Event("keyboardWillHide"));
        await esperar(60);
        return {
          abierto,
          arriba: Math.round(r.top),
          abajo: Math.round(r.bottom),
          limite,
          encima: propio ? "" : (c?.getAttribute("class") ?? c?.tagName ?? "?"),
        };
      }, TECLADO)
      .catch(() => null);
    // El campo pudo irse al perder el foco (un buscador que se cierra): no hay nada que medir.
    if (!m) continue;
    expect(m.abierto, `${nombre}: la app no se enteró del teclado simulado`).toBe(true);
    // Uno más alto que lo visible no puede caber entero: alcanza con que empiece a la vista.
    const cabe = m.abajo <= m.limite + 1 || m.abajo - m.arriba > m.limite - BARRA_DE_ESTADO;
    if (m.arriba < BARRA_DE_ESTADO - 10 || !cabe || m.encima)
      tapados.push({ donde, campo: nombre, arriba: m.arriba, abajo: m.abajo, encima: m.encima });
  }
}

const NO_TOCAR = /cerrar|eliminar|borrar|cancelar|google|apple|salir/i;

for (const ruta of RUTAS) {
  test(`teclado · ningún campo queda tapado en ${ruta}`, async ({ browser }, info) => {
    const { ctx, page } = await abrirComoApp(browser);
    const hasta = performance.now() + (ruta === "/m" ? TOPE_INICIO_MS : TOPE_MS);
    test.setTimeout(240_000);
    const ir = async () => {
      await page.goto(ruta, { waitUntil: "load" });
      await page.locator(".m-shell").waitFor({ state: "visible" });
      await page.waitForTimeout(900);
    };
    await ir();
    const camino = new URL(page.url()).pathname;
    const vistos = new Set<string>();
    const tapados: Tapado[] = [];
    await probarCampos(page, "al abrir", vistos, tapados);

    const botones = page.locator("button:visible, [role=button]:visible, summary:visible");
    const total = Math.min(await botones.count(), 40);
    let i = 0;
    for (; i < total && performance.now() < hasta; i++) {
      const boton = botones.nth(i);
      const rotulo = await boton
        .evaluate((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 40))
        .catch(() => "");
      if (NO_TOCAR.test(rotulo)) continue;
      const antes = await page.locator(CAMPOS).count();
      await boton.click({ timeout: 1_000 }).catch(() => {});
      await page.waitForTimeout(450);
      const hojas = await page.locator("[role=dialog]:visible").count();
      if (new URL(page.url()).pathname === camino) {
        if (hojas === 0 && (await page.locator(CAMPOS).count()) === antes) continue;
        await probarCampos(page, rotulo, vistos, tapados);
        // Un nivel más: las opciones del menú de crear abren cada una su formulario.
        const opciones = page.locator("[role=dialog]:visible button:visible");
        const cuantas = hojas > 0 ? Math.min(await opciones.count(), 10) : 0;
        for (let j = 0; j < cuantas && performance.now() < hasta; j++) {
          const opcion = opciones.nth(j);
          const texto = (await opcion.innerText({ timeout: 500 }).catch(() => "")).slice(0, 30);
          if (!texto || NO_TOCAR.test(texto) || /^(guardar|[\d←]+$)/i.test(texto)) continue;
          await opcion.click({ timeout: 800 }).catch(() => {});
          await page.waitForTimeout(350);
          if (new URL(page.url()).pathname !== camino) break;
          await probarCampos(page, `${rotulo} → ${texto}`, vistos, tapados);
        }
      }
      await ir();
    }
    console.log(`[teclado] ${ruta} → ${camino}: ${vistos.size} campos, ${i}/${total} botones`);
    info.annotations.push({ type: "campos", description: [...vistos].join(" · ") });
    await ctx.close();
    expect(tapados, JSON.stringify(tapados, null, 1)).toEqual([]);
  });
}
