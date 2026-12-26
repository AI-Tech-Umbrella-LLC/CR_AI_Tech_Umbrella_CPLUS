/**
 * La hoja de estilos de `/m` v2 ES la de los mockups aprobados (decisión 20: la app queda tal
 * cual). No se reescribe a mano: se genera con `scripts/design/portar-mockup.mjs`. Esta prueba
 * cierra las dos puertas por las que podría desviarse:
 *
 *  1. que alguien edite el archivo de la app a mano (deja de ser la salida del generador);
 *  2. que el generador cambie algo más que lo que dice cambiar (se deshacen sus tres cambios y
 *     tiene que quedar el mockup, carácter por carácter).
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

// @ts-expect-error — `.mjs` sin tipos: es un script de diseño, no código de la app.
import * as porte from "../../scripts/design/portar-mockup.mjs";

const {
  DESTINO,
  ORIGEN,
  PREFIJO,
  TEMAS_APP,
  TEMA_MOCKUP,
  clasesDe,
  generarMockupV2,
  portarMockupCss,
} = porte as {
  DESTINO: string;
  ORIGEN: string;
  PREFIJO: string;
  TEMAS_APP: string[];
  TEMA_MOCKUP: string;
  clasesDe: (css: string) => Set<string>;
  generarMockupV2: () => Promise<string>;
  portarMockupCss: (css: string) => string;
};

const mockup = readFileSync(ORIGEN, "utf8");
const app = readFileSync(DESTINO, "utf8");

describe("la hoja de /m v2 es la de los mockups", () => {
  it("el archivo de la app es exactamente la salida del generador (nadie lo editó a mano)", async () => {
    expect(app).toBe(await generarMockupV2());
  });

  it("el generador no cambia NADA más que prefijo, tipografías y tema: deshechos, queda el mockup", () => {
    let vuelta = portarMockupCss(mockup);
    // 0. La cabecera que avisa que es generado.
    vuelta = vuelta.slice(vuelta.indexOf("*/\n") + 3);
    // 3. Tema: fuera las dos formas de la app que se sumaron a cada selector oscuro.
    for (const forma of TEMAS_APP) {
      const patron = new RegExp(
        `,[^,{}]*${forma.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^,{}]*`,
        "g",
      );
      vuelta = vuelta.replace(patron, "");
    }
    // 2. Tipografías: el nombre literal del mockup.
    vuelta = vuelta
      .replaceAll('var(--font-space-mono), "Space Mono"', '"Space Mono"')
      .replaceAll("var(--font-manrope), Manrope", "Manrope")
      .replaceAll("var(--font-sora), Sora", "Sora");
    // 1. Prefijo.
    vuelta = vuelta.replaceAll(`.${PREFIJO}`, ".");
    expect(vuelta).toBe(mockup);
  });

  it("ninguna clase del mockup se perdió, y todas llevan el prefijo", () => {
    const delMockup = [...clasesDe(mockup)].sort();
    const deLaApp = [...clasesDe(app)].sort();
    expect(delMockup.length).toBeGreaterThan(70);
    expect(deLaApp).toEqual(delMockup.map((c) => `${PREFIJO}${c}`));
  });

  it("las siete animaciones del mockup están, con sus nombres", () => {
    const nombres = (css: string) =>
      [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]).sort();
    expect(nombres(app)).toEqual(["grow", "inA", "inB", "pop", "rise", "rvA", "rvB"]);
    expect(nombres(app)).toEqual(nombres(mockup));
  });

  it("respeta «reducir movimiento» igual que el mockup", () => {
    expect(app).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it("el tema oscuro responde al mockup y a las dos formas de la app", () => {
    expect(app).toContain(TEMA_MOCKUP);
    for (const forma of TEMAS_APP) expect(app).toContain(forma);
    // Cada selector que dependía del tema ganó sus dos formas: ninguno quedó solo con la del mockup.
    const conTema = (aguja: string) => app.split(aguja).length - 1;
    expect(conTema(TEMAS_APP[0]!)).toBe(conTema(TEMA_MOCKUP));
    expect(conTema(TEMAS_APP[1]!)).toBe(conTema(TEMA_MOCKUP));
  });

  it("las tipografías salen de las variables de next/font, no de un nombre que no existe", () => {
    // Prettier parte las listas de familias en renglones: se compara sin saltos de línea.
    const plano = app.replace(/\s+/g, " ");
    expect(plano).toContain("var(--font-manrope), Manrope");
    expect(plano).toContain("var(--font-sora), Sora");
    expect(plano).toContain('var(--font-space-mono), "Space Mono"');
    // Ninguna familia quedó con el nombre literal a secas: cada mención va detrás de su variable.
    const menciones = (nombre: string) => plano.split(nombre).length - 1;
    expect(menciones("Manrope")).toBe(menciones("var(--font-manrope), Manrope"));
    expect(menciones("Sora")).toBe(menciones("var(--font-sora), Sora"));
    expect(menciones('"Space Mono"')).toBe(menciones('var(--font-space-mono), "Space Mono"'));
  });

  it("con la bandera apagada no aplica nada: toda regla depende de una clase `mk-`", () => {
    const sinComentarios = app.replace(/\/\*[\s\S]*?\*\//g, "");
    const selectores = [...sinComentarios.matchAll(/(^|[}{])([^{}@]+)\{/g)]
      .map((m) => m[2]!.trim())
      .filter((s) => s && !/^(from|to|\d+%)(\s*,\s*(from|to|\d+%))*$/.test(s));
    expect(selectores.length).toBeGreaterThan(150);
    // `sc-if` y `sc-for` son etiquetas de plantilla del lienzo de diseño: el mockup las declara y
    // se copian, pero en la app no existe ningún elemento así, de modo que esa regla no toca nada.
    const DEL_LIENZO = new Set(["sc-if", "sc-for"]);
    for (const lista of selectores)
      for (const sel of lista.split(",").map((x) => x.trim()))
        if (!DEL_LIENZO.has(sel))
          expect(sel, `selector sin clase del mockup: «${sel}»`).toContain(`.${PREFIJO}`);
  });
});

describe("lo que flota sobre una pantalla de /m v2 no le tapa el final", () => {
  const vivo = readFileSync("src/app/(mobile)/m/mockup-v2-vivo.css", "utf8");
  const aviso = readFileSync("src/app/(mobile)/m/components/mobile-rhythm-nudge.tsx", "utf8");
  const gancho = readFileSync("src/app/(mobile)/m/lib/alto-en-variable.ts", "utf8");

  it("la barra de términos: la pantalla le deja sus 64 px más la separación", () => {
    expect(vivo).toMatch(
      /\.m-shell:has\(\.legal-accept-bar\) \.mk-sc,\s*body:has\(\.legal-accept-bar\) \.m-shell \.mk-sc \{\s*padding-bottom: calc\(196px \+/,
    );
  });

  it("el aviso del ritmo publica su alto, y la pantalla le deja ese lugar", () => {
    expect(aviso).toContain('useAltoEnVariable<HTMLDivElement>("--m-aviso-ritmo", nudge !== null)');
    expect(aviso).toMatch(/className="m-rhythm-nudge card"[^>]*ref=\{caja\}/);
    expect(vivo).toMatch(
      /body \.m-shell:has\(\.m-rhythm-nudge\) \.mk-sc \{\s*padding-bottom: calc\(132px \+ var\(--m-aviso-ritmo, 170px\)/,
    );
    // Con las dos cosas a la vez manda la del aviso, que reserva más: va después y pesa lo mismo.
    expect(vivo.indexOf(":has(.m-rhythm-nudge) .mk-sc")).toBeGreaterThan(
      vivo.indexOf(":has(.legal-accept-bar) .mk-sc"),
    );
  });

  it("la variable se retira cuando el aviso se va: la pantalla vuelve a su aire de siempre", () => {
    expect(gancho).toContain("raiz.style.removeProperty(variable)");
    expect(gancho).toContain("new ResizeObserver(medir)");
    expect(gancho).toContain("if (!activo || !el) return;");
  });

  it("el aviso queda por encima del degradado del pie y por debajo de la barra", () => {
    expect(vivo).toMatch(/\.m-shell:has\(\.mk-ph\) \.m-rhythm-nudge \{\s*z-index: 31;/);
  });
});

describe("Experience 2.0: la dirección C y los tokens semánticos salen del mismo porte", () => {
  const extra = porte as unknown as {
    HOJAS: { origen: string; destino: string }[];
    DIRECCION_APP: string;
    DIRECCION_MOCKUP: string;
    DIRECCION_OSCURA_APP: string[];
    DIRECCION_OSCURA_MOCKUP: string;
    generarHojaE2: (origen: string, destino: string) => Promise<string>;
  };
  const [hojaC, hojaTokens] = extra.HOJAS;
  const c = readFileSync(hojaC!.destino, "utf8");
  const tokens = readFileSync(hojaTokens!.destino, "utf8");
  const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const selectoresDe = (css: string) =>
    [...sinComentarios(css).matchAll(/(^|[}{])([^{}@]+)\{/g)]
      .map((m) => m[2]!.trim())
      .filter((s) => s && !/^(from|to|\d+%)(\s*,\s*(from|to|\d+%))*$/.test(s))
      // Las comas de adentro de `:is(…)` no separan selectores.
      .flatMap((lista) => lista.split(/,(?![^(]*\))/).map((x) => x.trim()));
  /** La hoja sin las reglas repetidas para «Reducir transparencia» de la app (las cuenta su prueba). */
  const sinLasDeLaApp = (css: string) =>
    sinComentarios(css).replace(/[^{}]*:is\(\[data-reducir-transparencia\][^{}]*\{[^{}]*\}/g, "");

  it.each(extra.HOJAS)(
    "$destino es exactamente la salida del generador",
    async ({ origen, destino }) => {
      expect(readFileSync(destino, "utf8")).toBe(await extra.generarHojaE2(origen, destino));
    },
  );

  it("con la bandera apagada la dirección C no aplica nada: todo selector depende de ella", () => {
    const selectores = selectoresDe(c);
    expect(selectores.length).toBeGreaterThan(80);
    for (const sel of selectores)
      expect(
        sel.includes(extra.DIRECCION_MOCKUP) || sel.includes('[data-direccion="c"]'),
        `selector que aplicaría sin la bandera: «${sel}»`,
      ).toBe(true);
  });

  it("cada selector de la dirección C ganó su forma de la app (y las dos del oscuro)", () => {
    const cuenta = (aguja: string) => sinLasDeLaApp(c).split(aguja).length - 1;
    const oscuros = cuenta(extra.DIRECCION_OSCURA_MOCKUP);
    expect(oscuros).toBeGreaterThan(0);
    for (const forma of extra.DIRECCION_OSCURA_APP) expect(cuenta(forma)).toBe(oscuros);
    // La forma clara también aparece dentro de la segunda forma oscura («… .mk-ph[data-theme…»),
    // así que su cuenta es la de todos los selectores de la dirección: claros más oscuros.
    expect(cuenta(extra.DIRECCION_APP)).toBe(cuenta(extra.DIRECCION_MOCKUP));
  });

  it("la dirección C respeta «reducir transparencia» y no trae fuentes nuevas", () => {
    expect(c).toMatch(/@media \(prefers-reduced-transparency: reduce\)/);
    const plano = sinComentarios(c).replace(/\s+/g, " ");
    const familias = new Set([...plano.matchAll(/var\(--font-([a-z-]+)\)/g)].map((m) => m[1]));
    for (const f of familias) expect(["sora", "manrope"]).toContain(f);
  });

  it("los tokens semánticos valen lo mismo que lo aprobado (nada cambia de valor)", () => {
    const plano = sinComentarios(tokens).replace(/\s+/g, " ");
    const base = plano.slice(0, plano.indexOf(".mk-ph.mk-dirc"));
    const vale = (token: string) => base.match(new RegExp(`--${token}: ([^;]+);`))?.[1];
    // Anclas contra las reglas del mockup aprobado.
    const regla = (sel: string) =>
      mockup.match(new RegExp(`(^|\\n)${sel.replace(".", "\\.")}\\{([^}]*)\\}`))?.[2] ?? "";
    expect(regla(".card")).toContain(`border-radius:${vale("radio-tarjeta")}`);
    expect(regla(".big")).toContain("font:700 46px/1 Sora");
    expect(vale("cifra-principal")).toContain("700 46px/1 var(--font-sora), Sora");
    expect(regla(".h1")).toContain("font:700 30px/1.1 Sora");
    expect(vale("titulo-1")).toContain("700 30px/1.1 var(--font-sora), Sora");
    expect(vale("elev-1")).toBe("var(--e1)");
    // Toda variable que un token nombra existe en cartera.css o en direccion-c.css.
    const definidas = new Set(
      [...(mockup + readFileSync(hojaC!.origen, "utf8")).matchAll(/(--[\w-]+)\s*:/g)].map(
        (m) => m[1],
      ),
    );
    for (const m of plano.matchAll(/var\((--[\w-]+)\)/g))
      if (!m[1]!.startsWith("--font-") && !m[1]!.startsWith("--lq-a"))
        expect(definidas.has(m[1]) || plano.includes(`${m[1]}:`), `${m[1]} no existe`).toBe(true);
  });
});
