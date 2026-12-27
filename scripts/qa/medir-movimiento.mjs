#!/usr/bin/env node
/**
 * Mide el movimiento firma (Experience 2.0, doc 21 · §5) en tres perfiles:
 *  · escritorio: Chromium a 1280 px;
 *  · teléfono (Chromium): 390 px, táctil, con la CPU limitada ×4 por CDP;
 *  · teléfono (WebKit): 390 px, táctil; el motor de Safari en iOS.
 *
 * Cada escenario se repite N veces (10 por defecto). Mientras se mueve, una sonda en la página anota
 * el intervalo entre cuadros (requestAnimationFrame) y, donde el navegador las da, las
 * *long animation frames*, los corrimientos de diseño y la duración de cada interacción (INP).
 *
 * Umbrales (doc 21): escritorio, mediana ≥ 58 cuadros por segundo y ninguna LoAF > 50 ms;
 * teléfono, mediana ≥ 50 y ningún cuadro > 100 ms; en los dos, INP < 200 ms y 0 de CLS.
 *
 * Es una medición, no una prueba del CI: corre contra un build de producción LOCAL (nunca contra
 * producción) y sin sesión. Hoy necesita el modo demo (`MOBILE_DEMO_PREVIEW=1`), que la arma con
 * datos de ejemplo; el resto de la app pide sesión y no se mide acá. Para medir con el vidrio de
 * la dirección C, compilar con `NEXT_PUBLIC_DIRECCION_C=1`.
 *
 *   MOBILE_DEMO_PREVIEW=1 npx next build --webpack && MOBILE_DEMO_PREVIEW=1 npx next start -p 3318
 *   node scripts/qa/medir-movimiento.mjs --base http://localhost:3318 [--repeticiones 10]
 *        [--perfil escritorio|chromium-telefono|webkit-telefono] [--canal chrome]
 *        [--json resultados.json] [--estricto]
 */
import { writeFileSync } from "node:fs";
import { chromium, webkit } from "playwright";

const args = process.argv.slice(2);
const opcion = (nombre, porDefecto) => {
  const i = args.indexOf(`--${nombre}`);
  return i === -1 ? porDefecto : args[i + 1];
};
const BASE = opcion("base", "http://localhost:3318");
const REPETICIONES = Number(opcion("repeticiones", "10"));
const SOLO = opcion("perfil", null);
const JSON_SALIDA = opcion("json", null);
const ESTRICTO = args.includes("--estricto");
// `--canal chrome` usa el Chrome instalado en la máquina en lugar del Chromium de Playwright.
const CANAL = opcion("canal", null);

if (/cartera|vercel\.app|\.com/.test(BASE)) {
  console.error("La medición corre contra un build local, nunca contra un dominio publicado.");
  process.exit(2);
}

const PERFILES = [
  {
    id: "escritorio",
    nombre: "Escritorio (Chromium, 1280 px)",
    motor: chromium,
    contexto: { viewport: { width: 1280, height: 800 } },
    cpu: 1,
    umbral: { fps: 58, loaf: 50, cuadro: Infinity },
  },
  {
    id: "chromium-telefono",
    nombre: "Teléfono (Chromium, 390 px, CPU ×4)",
    motor: chromium,
    contexto: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    cpu: 4,
    umbral: { fps: 50, loaf: Infinity, cuadro: 100 },
  },
  {
    id: "webkit-telefono",
    nombre: "Teléfono (WebKit, 390 px)",
    motor: webkit,
    contexto: { viewport: { width: 390, height: 844 }, hasTouch: true },
    cpu: 1,
    umbral: { fps: 50, loaf: Infinity, cuadro: 100 },
  },
].filter((p) => !SOLO || p.id === SOLO);

/**
 * La sonda: arranca sola al cargar (para medir la entrada de una pantalla) y `iniciar()` la vuelve
 * a cero antes de cada interacción.
 */
function sonda() {
  const m = {
    inicio: 0,
    cuadros: [],
    loaf: [],
    cambios: [],
    eventos: [],
    activo: false,
    iniciar() {
      m.inicio = performance.now();
      m.cuadros = [];
      m.activo = true;
      let previo = null;
      const tic = (t) => {
        if (previo !== null) m.cuadros.push(t - previo);
        previo = t;
        if (m.activo) requestAnimationFrame(tic);
      };
      requestAnimationFrame(tic);
    },
    parar() {
      m.activo = false;
      const desde = m.inicio;
      return {
        cuadros: m.cuadros,
        loaf: m.loaf.filter((e) => e.inicio >= desde).map((e) => e.duracion),
        cls: m.cambios.filter((e) => e.inicio >= desde).reduce((s, e) => s + e.valor, 0),
        eventos: m.eventos.filter((e) => e.inicio >= desde).map((e) => e.duracion),
      };
    },
  };
  const observar = (tipo, alVer, extra = {}) => {
    try {
      new PerformanceObserver((lista) => lista.getEntries().forEach(alVer)).observe({
        type: tipo,
        buffered: true,
        ...extra,
      });
    } catch {
      // Este navegador no da ese tipo de entrada (WebKit no tiene LoAF ni Event Timing).
    }
  };
  observar("long-animation-frame", (e) =>
    m.loaf.push({ inicio: e.startTime, duracion: e.duration }),
  );
  observar("layout-shift", (e) => {
    if (!e.hadRecentInput) m.cambios.push({ inicio: e.startTime, valor: e.value });
  });
  observar(
    "event",
    (e) => {
      if (e.interactionId) m.eventos.push({ inicio: e.startTime, duracion: e.duration });
    },
    { durationThreshold: 16 },
  );
  window.__medirMovimiento = m;
  m.iniciar();
}

const VITRINA = "/m/dev/movimiento";
const espera = (page, ms) => page.waitForTimeout(ms);
const boton = (page, seccion, nombre) =>
  page.locator(`#${seccion}`).getByRole("button", { name: nombre, exact: true });

/** Cada escenario: dónde, qué se hace en cada repetición y cuánto se mide después. */
const ESCENARIOS = [
  {
    nombre: "Hoja inferior (abrir y cerrar)",
    ruta: VITRINA,
    async accion(page) {
      await boton(page, "hoja", "Abrir la hoja").click();
      await espera(page, 700);
      await page.keyboard.press("Escape");
      await espera(page, 500);
    },
  },
  {
    nombre: "Diálogo modal (abrir y cerrar)",
    ruta: VITRINA,
    async accion(page) {
      await boton(page, "modal", "Abrir el diálogo").click();
      await espera(page, 450);
      await page.keyboard.press("Escape");
      await espera(page, 450);
    },
  },
  {
    nombre: "Menú (abrir y cerrar)",
    ruta: VITRINA,
    async accion(page) {
      await boton(page, "menu", "Más acciones").click();
      await espera(page, 300);
      await page.keyboard.press("Escape");
      await espera(page, 250);
    },
  },
  {
    nombre: "Selección (píldora e interruptor)",
    ruta: VITRINA,
    async accion(page, i) {
      await boton(page, "seleccion", i % 2 ? "Mes" : "Año").click();
      await boton(page, "seleccion", "Avisos del día").click();
      await espera(page, 400);
    },
  },
  {
    nombre: "Progreso de una meta (cambio)",
    ruta: VITRINA,
    async accion(page) {
      await boton(page, "progreso", "Aportar a la meta").click();
      await espera(page, 800);
    },
  },
  {
    nombre: "Columnas que suben (rise, 0,8 s)",
    ruta: VITRINA,
    async accion(page) {
      await page.getByRole("button", { name: "Repetir: Progreso de una meta" }).click();
      await espera(page, 1000);
    },
  },
  {
    nombre: "Cifra que rueda",
    ruta: VITRINA,
    async accion(page) {
      await boton(page, "cifra", "Cambiar la cifra").click();
      await espera(page, 900);
    },
  },
  {
    nombre: "Carga (esqueleto → contenido)",
    ruta: VITRINA,
    async accion(page) {
      const b = page.locator("#carga").getByRole("button");
      await b.last().click();
      await espera(page, 350);
    },
  },
  {
    nombre: "Contenido que se expande",
    ruta: VITRINA,
    async accion(page) {
      await boton(page, "expandir", "De qué está hecho el total").click();
      await espera(page, 350);
    },
  },
  {
    nombre: "Navegación (página que entra)",
    ruta: VITRINA,
    async accion(page) {
      await page.getByRole("button", { name: "Repetir: Navegación" }).click();
      await espera(page, 550);
    },
  },
  {
    nombre: "Arrastrar (renglón)",
    ruta: VITRINA,
    async accion(page) {
      const fila = page.locator("#arrastre .mk-row").first();
      await fila.scrollIntoViewIfNeeded();
      const c = await fila.boundingBox();
      const y = c.y + c.height / 2;
      await page.mouse.move(c.x + c.width - 20, y);
      await page.mouse.down();
      for (let paso = 1; paso <= 12; paso++)
        await page.mouse.move(c.x + c.width - 20 - paso * 10, y);
      await page.mouse.up();
      await espera(page, 550);
      // Vuelve a cerrarlo para la repetición siguiente.
      if (await page.locator("#arrastre .mkv-abierta").count()) {
        await fila.click();
        await espera(page, 500);
      }
    },
  },
  // Sin sesión, solo Hoy tiene modo demo: las demás pantallas de la app redirigen al login.
  { nombre: "Hoy (entrada de la pantalla)", ruta: "/m", entrada: true },
  { nombre: "Vitrina del sistema (entrada)", ruta: "/m/dev/sistema", entrada: true },
];

const mediana = (xs) => {
  if (!xs.length) return NaN;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

async function medirPerfil(perfil) {
  const navegador = await perfil.motor.launch(
    perfil.motor === chromium && CANAL ? { channel: CANAL } : {},
  );
  const ctx = await navegador.newContext({ ...perfil.contexto, reducedMotion: "no-preference" });
  await ctx.addInitScript(sonda);
  const page = await ctx.newPage();
  if (perfil.cpu > 1) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: perfil.cpu });
  }
  const filas = [];
  for (const esc of ESCENARIOS) {
    const muestras = [];
    if (!esc.entrada) {
      await page.goto(`${BASE}${esc.ruta}`, { waitUntil: "networkidle", timeout: 120_000 });
      await page.locator("[data-vitrina-lista]").waitFor({ state: "attached", timeout: 60_000 });
      await espera(page, 600);
    }
    for (let i = 0; i < REPETICIONES; i++) {
      if (esc.entrada) {
        await page.goto(`${BASE}${esc.ruta}`, { waitUntil: "commit", timeout: 120_000 });
        await page.waitForLoadState("load");
        await espera(page, 1500);
        // Que se mida la pantalla pedida y no una redirección (al login, por ejemplo).
        const llego = new URL(page.url()).pathname;
        if (llego !== esc.ruta) throw new Error(`${esc.ruta} redirigió a ${llego}: no se mide.`);
      } else {
        await page.evaluate(() => window.__medirMovimiento.iniciar());
        await esc.accion(page, i);
      }
      muestras.push(await page.evaluate(() => window.__medirMovimiento.parar()));
    }
    // En la entrada de una pantalla, los primeros cuadros son la carga, no el movimiento: se
    // descartan los 5 primeros intervalos.
    const cuadros = muestras.flatMap((m) => (esc.entrada ? m.cuadros.slice(5) : m.cuadros));
    const intervalo = mediana(cuadros);
    const fps = 1000 / intervalo;
    const peorCuadro = Math.max(...cuadros);
    const loafs = muestras.flatMap((m) => m.loaf);
    const peorLoaf = loafs.length ? Math.max(...loafs) : 0;
    const cls = Math.max(...muestras.map((m) => m.cls));
    const eventos = muestras.flatMap((m) => m.eventos);
    const inp = eventos.length ? Math.max(...eventos) : null;
    const u = perfil.umbral;
    const fallas = [];
    if (!(fps >= u.fps)) fallas.push(`fps ${fps.toFixed(1)} < ${u.fps}`);
    if (peorLoaf > u.loaf) fallas.push(`LoAF ${Math.round(peorLoaf)} ms`);
    if (!esc.entrada && peorCuadro > u.cuadro) fallas.push(`cuadro ${Math.round(peorCuadro)} ms`);
    if (inp !== null && inp >= 200) fallas.push(`INP ${Math.round(inp)} ms`);
    if (!esc.entrada && cls > 0) fallas.push(`CLS ${cls.toFixed(3)}`);
    filas.push({
      escenario: esc.nombre,
      fps: Number(fps.toFixed(1)),
      peorCuadroMs: Math.round(peorCuadro),
      peorLoafMs: perfil.motor === webkit ? null : Math.round(peorLoaf),
      cls: Number(cls.toFixed(4)),
      inpMs: inp === null ? null : Math.round(inp),
      ok: fallas.length === 0,
      fallas,
    });
  }
  await navegador.close();
  return { perfil: perfil.nombre, filas };
}

const resultados = [];
for (const perfil of PERFILES) {
  const r = await medirPerfil(perfil);
  resultados.push(r);
  console.log(`\n${r.perfil} · ${REPETICIONES} repeticiones`);
  console.table(
    r.filas.map((f) => ({
      Escenario: f.escenario,
      "Cuadros/s (mediana)": f.fps,
      "Peor cuadro (ms)": f.peorCuadroMs,
      "Peor LoAF (ms)": f.peorLoafMs ?? "—",
      CLS: f.cls,
      "INP (ms)": f.inpMs ?? "—",
      Resultado: f.ok ? "ok" : f.fallas.join("; "),
    })),
  );
}
if (JSON_SALIDA) writeFileSync(JSON_SALIDA, JSON.stringify({ base: BASE, resultados }, null, 2));
if (ESTRICTO && resultados.some((r) => r.filas.some((f) => !f.ok))) process.exit(1);
