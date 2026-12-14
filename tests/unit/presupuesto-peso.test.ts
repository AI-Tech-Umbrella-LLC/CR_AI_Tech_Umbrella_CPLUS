/**
 * El presupuesto de peso (F5 del rediseño): la parte pura —qué chunks cuentan y el veredicto— y
 * las guardas de que el control está de verdad enchufado al CI.
 *
 * La medición sobre `.next` la hace `scripts/ci/presupuesto-peso.mjs` después del build; acá no
 * hay build, así que se prueba la lógica con manifiestos de mentira y el cableado leyendo texto.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

// @ts-expect-error — `.mjs` sin tipos: es un script del arnés, no código de la app.
import { chunksDeEntrada, evaluarPresupuesto, rutaPublica } from "../../scripts/qa/peso.mjs";

describe("de la entrada del build a la ruta pública", () => {
  it("quita los grupos de rutas y el `page` final", () => {
    expect(rutaPublica("/(dashboard)/gastos/page")).toBe("/gastos");
    expect(rutaPublica("/(mobile)/m/(app)/page")).toBe("/m");
    expect(rutaPublica("/(mobile)/m/(app)/gastos/page")).toBe("/m/gastos");
    expect(rutaPublica("/page")).toBe("/");
    expect(rutaPublica("/(dashboard)/deudas/[debtId]/page")).toBe("/deudas/[debtId]");
  });
});

describe("los chunks de entrada de una ruta", () => {
  const manifiesto = (entradas: unknown) =>
    `globalThis.__RSC_MANIFEST["/x/page"] = {"clientModules":{"a":{"chunks":["static/chunks/diferido.js"]}},` +
    `"entryJSFiles":${JSON.stringify(entradas)},"entryCSSFiles":{"[project]/src/app/layout":[{"path":"static/css/a.css"}]}};`;

  it("une los de todos los segmentos, sin repetir, y solo JavaScript", () => {
    const chunks = chunksDeEntrada(
      manifiesto({
        "[project]/src/app/layout": ["static/chunks/a.js", "static/chunks/b.js"],
        "[project]/src/app/(dashboard)/layout": ["static/chunks/a.js", "static/chunks/c.js"],
        "[project]/src/app/(dashboard)/gastos/page": ["static/chunks/d.js", "static/css/x.css"],
      }),
    );
    expect(chunks).toEqual([
      "static/chunks/a.js",
      "static/chunks/b.js",
      "static/chunks/c.js",
      "static/chunks/d.js",
    ]);
  });

  it("lo diferido NO cuenta: solo lo que está en `entryJSFiles`", () => {
    const chunks = chunksDeEntrada(
      manifiesto({ "[project]/src/app/layout": ["static/chunks/a.js"] }),
    );
    expect(chunks).not.toContain("static/chunks/diferido.js");
  });

  it("lee el formato de Next 16.5, que arma las rutas con constantes", () => {
    const texto = `(() => {
const p0 = "/_next/static/chunks/", p2 = "static/chunks/";
const s = [p0+"x.js",p2+"a.js",p2+"b.js",p2+"c.js"];
const m = {"clientModules":{"m":{"chunks":[s[0]]}},"entryJSFiles":{"[project]/src/app/layout":[s[1],s[2]],"[project]/src/app/(auth)/login/page":[s[1],s[2],s[3]]}};
(globalThis.__RSC_MANIFEST ??= {})["/(auth)/login/page"] = m;
})();`;
    expect(chunksDeEntrada(texto)).toEqual([
      "static/chunks/a.js",
      "static/chunks/b.js",
      "static/chunks/c.js",
    ]);
  });

  it("si no se puede leer devuelve null: «no se midió» no es «pesa cero»", () => {
    expect(chunksDeEntrada("globalThis.__RSC_MANIFEST = {};")).toBeNull();
    expect(chunksDeEntrada('x = {"entryJSFiles":{"a":[')).toBeNull();
    // Una ruta sin chunks propios sí es un cero legítimo, y se distingue.
    expect(chunksDeEntrada(manifiesto({}))).toEqual([]);
  });
});

describe("el veredicto", () => {
  const KB = 1024;
  const presupuesto = { porDefectoKb: 100, rutas: { "/gastos": { kb: 300 }, "/m": { kb: 200 } } };

  it("dentro del tope pasa, con su holgura", () => {
    const r = evaluarPresupuesto(
      { "/gastos": 290 * KB, "/m": 150 * KB, "/nueva": 80 * KB },
      presupuesto,
    );
    expect(r.ok).toBe(true);
    expect(r.filas.map((f: { ruta: string }) => f.ruta)).toEqual(["/gastos", "/m", "/nueva"]);
    expect(r.filas[0]).toMatchObject({ kb: 290, topeKb: 300, holguraKb: 10, propio: true });
    expect(r.filas[2]).toMatchObject({ topeKb: 100, propio: false });
  });

  it("una ruta por encima de su tope falla, y dice cuál", () => {
    const r = evaluarPresupuesto({ "/gastos": 300.2 * KB, "/m": 150 * KB }, presupuesto);
    expect(r.ok).toBe(false);
    expect(r.excedidas.map((f: { ruta: string }) => f.ruta)).toEqual(["/gastos"]);
  });

  it("justo en el tope pasa: el tope es el máximo permitido", () => {
    expect(evaluarPresupuesto({ "/gastos": 300 * KB, "/m": 200 * KB }, presupuesto).ok).toBe(true);
  });

  it("una ruta nueva sin tope propio se mide contra el de por defecto", () => {
    const r = evaluarPresupuesto({ "/gastos": 1, "/m": 1, "/nueva": 101 * KB }, presupuesto);
    expect(r.excedidas.map((f: { ruta: string }) => f.ruta)).toEqual(["/nueva"]);
  });

  it("NO pasa por ausencia: si el presupuesto nombra una ruta que no se midió, falla", () => {
    const r = evaluarPresupuesto({ "/gastos": 1 }, presupuesto);
    expect(r.ok).toBe(false);
    expect(r.ausentes).toEqual(["/m"]);
  });

  it("sin medidas no hay nada que aprobar", () => {
    expect(evaluarPresupuesto({}, { porDefectoKb: 100, rutas: {} }).ok).toBe(false);
  });
});

describe("el control está enchufado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const presupuesto = JSON.parse(leer("qa/presupuesto-peso.json")) as {
    porDefectoKb: number;
    rutas: Record<string, { kb: number }>;
  };

  it("corre en CI justo después del build, en el job obligatorio", () => {
    const ci = leer(".github/workflows/ci.yml");
    const job = ci.slice(ci.indexOf("name: Lint, Typecheck, Test & Build"));
    const hasta = job.indexOf("\n  # Guard BLOQUEANTE");
    const pasos = job.slice(0, hasta > 0 ? hasta : undefined);
    const build = pasos.indexOf("- run: npm run build");
    const peso = pasos.indexOf("run: node scripts/ci/presupuesto-peso.mjs");
    expect(build).toBeGreaterThan(0);
    expect(peso, "el presupuesto de peso no corre en el job").toBeGreaterThan(build);
    // Y es bloqueante: un paso con `continue-on-error` no es un presupuesto, es un adorno.
    expect(pasos.slice(build, peso + 60)).not.toContain("continue-on-error");
  });

  it("el script falla si no hay build o si una ruta no se pudo medir", () => {
    const script = leer("scripts/ci/presupuesto-peso.mjs");
    expect(script).toContain("no hay build de producción en .next");
    expect(script).toContain("no se pudo medir");
    expect(script).toContain("process.exit(r.ok ? 0 : 1)");
  });

  it("las pantallas del rediseño tienen tope PROPIO, no el de por defecto", () => {
    for (const ruta of [
      "/dashboard",
      "/gastos",
      "/ingresos",
      "/transacciones",
      "/mi-base-financiera",
      "/control-financiero",
      "/deudas",
      "/patrimonio",
      "/mi-rich-life",
      "/m",
      "/m/gastos",
      "/",
      "/login",
    ]) {
      expect(presupuesto.rutas[ruta]?.kb, `${ruta} no tiene tope propio`).toBeGreaterThan(0);
    }
  });

  it("los topes son números enteros de kB, y el de por defecto obliga a decidir una ruta pesada", () => {
    for (const [ruta, { kb }] of Object.entries(presupuesto.rutas)) {
      expect(Number.isInteger(kb), `${ruta}: ${kb}`).toBe(true);
      expect(kb).toBeGreaterThan(100);
      expect(kb).toBeLessThan(700);
    }
    // Por debajo de casi todas las pantallas de la app: una ruta nueva y pesada no entra callada.
    expect(presupuesto.porDefectoKb).toBeLessThanOrEqual(350);
  });
});
