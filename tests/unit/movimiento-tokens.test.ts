/**
 * Los tokens de movimiento firma (Experience 2.0, M5 · paso 15, doc 21).
 *
 * Hoy había tres vocabularios de tiempo: las duraciones escritas regla por regla en el mockup, los
 * tokens del sistema 2.0 y los de la web anterior. Los tokens `--mov-*` son el único: cada
 * interacción tiene su duración y su curva. Esta prueba vigila tres cosas:
 * - que cada token valga EXACTAMENTE lo que el mockup aprobado ya escribe suelto (PR 1: no cambia
 *   nada visible);
 * - que con «Reducir movimiento» (la del sistema y el ajuste de la app) ningún token dure;
 * - que las interacciones chicas queden en 100–250 ms y las excepciones sean las justificadas.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const tokens = readFileSync("src/app/(mobile)/m/tokens-semanticos-v2.css", "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
const mockup = readFileSync("src/app/(mobile)/m/mockup-v2.css", "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
const vivo = readFileSync("src/app/(mobile)/m/mockup-v2-vivo.css", "utf8");
const sistema = readFileSync("src/app/(mobile)/m/sistema-v2.css", "utf8");

/** El bloque base (`.mk-ph { … }`), antes de la dirección C. */
const base = tokens.slice(
  tokens.indexOf(".mk-ph {"),
  tokens.indexOf("}", tokens.indexOf(".mk-ph {")),
);

function token(nombre: string): { s: number; curva: string } {
  const m = new RegExp(`--mov-${nombre}:\\s*([\\d.]+)(ms|s)\\s+([^;]+);`).exec(base);
  expect(m, `falta --mov-${nombre}`).not.toBeNull();
  return { s: Number(m![1]) / (m![2] === "ms" ? 1000 : 1), curva: m![3]!.trim() };
}

/** La duración y la curva que el mockup escribe en una regla, para una propiedad. */
function escrito(css: string, selector: string, propiedad: RegExp): { s: number; curva: string } {
  const i = css.indexOf(`${selector} {`);
  expect(i, `no está la regla ${selector}`).toBeGreaterThanOrEqual(0);
  const cuerpo = css.slice(i, css.indexOf("}", i));
  const m = new RegExp(`${propiedad.source}\\s+([\\d.]+)(ms|s)\\s+(var\\(--[a-z-]+\\))`).exec(
    cuerpo,
  );
  expect(m, `${selector} no anima ${propiedad.source}`).not.toBeNull();
  return { s: Number(m![1]) / (m![2] === "ms" ? 1000 : 1), curva: m![3]! };
}

const NOMBRES = [
  "hover",
  "foco",
  "presion-baja",
  "presion-sube",
  "seleccion",
  "seleccion-vistas",
  "menu-abre",
  "menu-cierra",
  "navegacion",
  "subvista",
  "tooltip",
  "popover",
  "modal",
  "velo",
  "hoja",
  "boton-flotante",
  "aviso",
  "validacion",
  "exito",
  "progreso",
  "progreso-cambio",
  "columnas",
  "trazo",
  "carga",
  "carga-pulso",
  "expandir",
  "arrastre-suelta",
  "interruptor",
  "color",
  "desenfoque",
];

describe("cada interacción tiene su token", () => {
  it.each(NOMBRES)("--mov-%s", (n) => {
    const t = token(n);
    expect(t.s).toBeGreaterThan(0);
    expect(t.curva).toMatch(/^var\(--(ease|spring|push)\)$/);
  });
});

describe("los tokens valen lo que el mockup aprobado ya escribe (nada cambia en el PR 1)", () => {
  const casos: [string, string, RegExp, string?][] = [
    ["hoja", ".mk-sh.mk-mv", /transform/],
    ["aviso", ".mk-toast", /transform/],
    ["seleccion-vistas", ".mk-tbi", /transform/],
    ["navegacion", ".mk-pg", /transform/],
    ["velo", ".mk-dim", /opacity/],
    ["presion-sube", ".mk-btn", /transform/],
    ["boton-flotante", ".mk-fab", /transform/],
    ["progreso-cambio", ".mk-bar i", /width/],
    ["interruptor", ".mk-sw::after", /left/],
    ["desenfoque", ".mk-big", /filter/],
    ["color", ".mk-pl", /background/],
  ];
  it.each(casos)("--mov-%s = %s", (n, selector, propiedad) => {
    expect(token(n)).toEqual(escrito(mockup, selector, propiedad));
  });

  it("y lo que escriben sus animaciones", () => {
    const anim = (selector: string) => {
      const i = mockup.indexOf(`${selector} {`);
      const m = /animation:\s*[\w-]+\s+([\d.]+)s\s+(var\(--[a-z-]+\))/.exec(
        mockup.slice(i, mockup.indexOf("}", i)),
      );
      expect(m, `${selector} sin animación`).not.toBeNull();
      return { s: Number(m![1]), curva: m![2]! };
    };
    expect(token("progreso")).toEqual(anim(".mk-bar i"));
    expect(token("columnas")).toEqual(anim(".mk-vb i"));
    expect(token("trazo")).toEqual(anim(".mk-rv"));
    expect(token("subvista")).toEqual(anim(".mk-inA"));
    expect(vivo).toContain("mkv-push 0.42s var(--push)");
    expect(token("navegacion")).toEqual({ s: 0.42, curva: "var(--push)" });
    // Soltar el renglón que se desliza: los 0,42 s con --push que ya tenía (PR 3).
    expect(vivo).toMatch(/transform var\(--mov-arrastre-suelta\),\s+box-shadow 0\.3s var\(--ease\);/);
    expect(token("arrastre-suelta")).toEqual({ s: 0.42, curva: "var(--push)" });
    // El pulso del esqueleto valía 1,4 s escrito a mano; desde el PR 2 usa el token.
    expect(sistema).toMatch(/mks-late var\(--mov-carga-pulso\)/);
    expect(token("carga-pulso")).toEqual({ s: 1.4, curva: "var(--ease)" });
    // `pop` va por clase con su resorte de medio segundo.
    expect(mockup).toMatch(/animation: pop 0\.5s var\(--spring\) both;/);
    expect(token("exito")).toEqual({ s: 0.5, curva: "var(--spring)" });
  });
});

describe("tiempos (doc 21: lo chico entre 100 y 250 ms, con excepciones justificadas)", () => {
  /** Más de 250 ms solo por continuidad espacial, por contar un cambio o por comunicar un estado. */
  const EXCEPCIONES = new Set([
    "seleccion-vistas",
    "navegacion",
    "velo",
    "hoja",
    "aviso",
    "exito",
    "progreso",
    "progreso-cambio",
    "columnas",
    "trazo",
    "carga-pulso",
    "arrastre-suelta",
    "interruptor",
    "desenfoque",
  ]);
  it.each(NOMBRES.filter((n) => !EXCEPCIONES.has(n)))("--mov-%s ≤ 250 ms", (n) => {
    expect(token(n).s).toBeLessThanOrEqual(0.25);
  });
  it("al bajar, el dedo se siente al instante (< 100 ms)", () => {
    expect(token("presion-baja").s).toBeLessThan(0.1);
  });
  it("ninguna excepción pasa de 1,4 s", () => {
    for (const n of EXCEPCIONES) expect(token(n).s, n).toBeLessThanOrEqual(1.4);
  });
});

describe("con «Reducir movimiento» ningún token dura", () => {
  const bloques = [
    /@media \(prefers-reduced-motion: reduce\) \{\s*\.mk-ph \{([^}]*)\}/,
    /html\[data-reducir-movimiento\] \.mk-ph \{([^}]*)\}/,
  ];
  it.each(bloques.map((b, i) => [i === 0 ? "la del sistema" : "el ajuste de la app", b] as const))(
    "%s",
    (_, patron) => {
      const cuerpo = patron.exec(tokens)?.[1] ?? "";
      for (const n of NOMBRES) expect(cuerpo, n).toMatch(new RegExp(`--mov-${n}:\\s*0s linear;`));
      expect(cuerpo).toMatch(/--mov-tooltip-espera:\s*0s;/);
    },
  );
});
