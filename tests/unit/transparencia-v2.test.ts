/**
 * «Reducir transparencia» en la app (Experience 2.0, M5 · PR 5, doc 19 H-2).
 *
 * WebKit no soporta `prefers-reduced-transparency`: en el iPhone la media query no llega nunca.
 * La reemplazan dos marcas del `<html>`, el ajuste de la app y el puente iOS, y cada regla de
 * «sin transparencia» tiene que existir también colgada de ellas. Si alguien agrega una regla a la
 * media query y se olvida de la otra, el iPhone sigue con vidrio: eso es lo que vigila esto.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// @ts-expect-error — `.mjs` sin tipos: es un script de diseño, no código de la app.
import * as porte from "../../scripts/design/portar-mockup.mjs";
import { estiloDeBarra } from "@/app/(mobile)/m/components/sistema-del-telefono";
import { ATRIBUTO, GUION_DE_PREFERENCIAS, PREFERENCIA } from "@/app/(mobile)/m/lib/cuenta-v2";

const { conTransparenciaDeLaApp, SIN_TRANSPARENCIA_APP } = porte as unknown as {
  conTransparenciaDeLaApp: (selectores: string) => string;
  SIN_TRANSPARENCIA_APP: string;
};

function hojas(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? hojas(p) : p.endsWith(".css") ? [p] : [];
  });
}

const plano = (s: string) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .trim();
const declaraciones = (d: string) =>
  d
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean)
    .join(";");

/** Las reglas de cada bloque «sin transparencia» de una hoja, y el resto de la hoja. */
function partir(css: string) {
  const limpio = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const reglas: { selectores: string[]; decl: string }[] = [];
  let afuera = "";
  let i = 0;
  const marca = /@media \(prefers-reduced-transparency: reduce\) \{/g;
  for (let m = marca.exec(limpio); m; m = marca.exec(limpio)) {
    afuera += limpio.slice(i, m.index);
    let j = m.index + m[0].length;
    let nivel = 1;
    const inicio = j;
    while (nivel > 0) {
      if (limpio[j] === "{") nivel++;
      else if (limpio[j] === "}") nivel--;
      j++;
    }
    for (const r of limpio.slice(inicio, j - 1).matchAll(/([^{}]+)\{([^{}]*)\}/g))
      reglas.push({ selectores: r[1]!.split(",").map(plano), decl: declaraciones(r[2]!) });
    i = j;
    marca.lastIndex = j;
  }
  afuera += limpio.slice(i);
  const sueltas = [...afuera.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({
    selectores: r[1]!.split(",").map(plano),
    decl: declaraciones(r[2]!),
  }));
  return { reglas, sueltas };
}

describe("cada regla «sin transparencia» llega también al iPhone", () => {
  const todas = hojas("src").map((p) => ({ p, css: readFileSync(p, "utf8") }));
  const conMedia = todas.filter(({ css }) => css.includes("prefers-reduced-transparency"));

  it("hay hojas que vigilar (si no, la prueba no mide nada)", () => {
    expect(conMedia.map(({ p }) => p).sort()).toEqual(
      [
        "src/app/(mobile)/m/direccion-c-v2.css",
        "src/app/(mobile)/m/mobile.css",
        "src/app/(mobile)/m/shell-v2-movil.css",
        "src/app/(mobile)/m/sistema-v2.css",
      ].sort(),
    );
  });

  for (const { p, css } of conMedia) {
    it(p, () => {
      const { reglas, sueltas } = partir(css);
      expect(reglas.length).toBeGreaterThan(0);
      for (const { selectores, decl } of reglas) {
        const esperados = conTransparenciaDeLaApp(selectores.join(",")).split(",").map(plano);
        const gemela = sueltas.find(
          (s) => s.decl === decl && esperados.every((e) => s.selectores.includes(e)),
        );
        expect(gemela, `falta la regla de la app para «${selectores[0]}»`).toBeDefined();
      }
    });
  }
});

describe("el selector de la app", () => {
  it("cuelga de las dos marcas del <html>", () => {
    expect(SIN_TRANSPARENCIA_APP).toBe(
      `:is([${ATRIBUTO.reducirTransparencia}], [${ATRIBUTO.sistemaSinTransparencia}])`,
    );
  });

  it("antepone html, o se suma a los atributos que ya son del html", () => {
    expect(conTransparenciaDeLaApp(".m-shell .x")).toBe(`html${SIN_TRANSPARENCIA_APP} .m-shell .x`);
    expect(conTransparenciaDeLaApp('[data-direccion="c"] .mk-ph .mk-card')).toBe(
      `[data-direccion="c"]${SIN_TRANSPARENCIA_APP} .mk-ph .mk-card`,
    );
    expect(conTransparenciaDeLaApp('[data-direccion="c"][data-theme="dark"] .mk-ph')).toBe(
      `[data-direccion="c"][data-theme="dark"]${SIN_TRANSPARENCIA_APP} .mk-ph`,
    );
  });
});

describe("el ajuste de la app", () => {
  const correr = (local: Record<string, string>) => {
    const puestos: string[] = [];
    new Function("document", "localStorage", "sessionStorage", GUION_DE_PREFERENCIAS)(
      { documentElement: { setAttribute: (n: string) => puestos.push(n) } },
      { getItem: (k: string) => local[k] ?? null },
      { getItem: () => null },
    );
    return puestos;
  };

  it("se aplica antes de pintar, sin arrastrar a las otras", () => {
    expect(correr({ [PREFERENCIA.reducirTransparencia]: "1" })).toEqual([
      ATRIBUTO.reducirTransparencia,
    ]);
    expect(correr({ [PREFERENCIA.reducirTransparencia]: "0" })).toEqual([]);
    expect(
      correr({ [PREFERENCIA.reducirMovimiento]: "1", [PREFERENCIA.reducirTransparencia]: "1" }),
    ).toEqual([ATRIBUTO.reducirMovimiento, ATRIBUTO.reducirTransparencia]);
  });

  it("si el iPhone ya lo pide, el interruptor se ve prendido y no se puede tocar", () => {
    const ajustes = readFileSync("src/app/(mobile)/m/components/v2/cuenta-ajustes-v2.tsx", "utf8");
    expect(ajustes).toContain('nombre="Reducir transparencia"');
    expect(ajustes).toContain("prendido={vidrioPropio || vidrioDelSistema}");
    expect(ajustes).toContain("quieto={vidrioDelSistema}");
    expect(ajustes).toContain(
      "cambiarPreferencia(ATRIBUTO.reducirTransparencia, PREFERENCIA.reducirTransparencia, p)",
    );
    expect(ajustes).toMatch(
      /document\.documentElement\.toggleAttribute\(atributo, prendido\);\s+guardarEnElTelefono\(clave, prendido\);/,
    );
  });
});

describe("el puente iOS y la barra de estado", () => {
  const swift = readFileSync("mobile-shell/ios/App/App/AppDelegate.swift", "utf8");
  const nativo = readFileSync("src/lib/capacitor/native.ts", "utf8");

  it("el plugin vive en AppDelegate.swift y se registra en el bridge (sin tocar project.pbxproj)", () => {
    expect(swift).toContain("bridge?.registerPluginInstance(AccesibilidadCarteraPlugin())");
    expect(swift).toContain('public let jsName = "AccesibilidadCartera"');
    expect(swift).toContain('CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise)');
    expect(swift).toContain("UIAccessibility.reduceTransparencyStatusDidChangeNotification");
    expect(swift).toContain('notifyListeners("cambio"');
    // La web lo pide por el mismo nombre, y solo en iOS.
    expect(nativo).toContain('b.isPluginAvailable("AccesibilidadCartera")');
    expect(nativo).toContain('b.getPlatform?.() !== "ios"');
  });

  it("la barra de estado sigue al tema de la app", () => {
    expect(estiloDeBarra("dark")).toBe("DARK");
    expect(estiloDeBarra("light")).toBe("LIGHT");
    expect(estiloDeBarra(null)).toBe("LIGHT");
    const pkg = JSON.parse(readFileSync("mobile-shell/package.json", "utf8"));
    expect(pkg.dependencies["@capacitor/status-bar"]).toMatch(/^\^8\./);
    expect(readFileSync("mobile-shell/ios/App/Podfile", "utf8")).toContain(
      "pod 'CapacitorStatusBar'",
    );
  });

  it("el componente está montado una sola vez, en el layout de /m", () => {
    const layout = readFileSync("src/app/(mobile)/m/layout.tsx", "utf8");
    expect(layout.match(/<SistemaDelTelefono \/>/g)).toHaveLength(1);
  });
});
