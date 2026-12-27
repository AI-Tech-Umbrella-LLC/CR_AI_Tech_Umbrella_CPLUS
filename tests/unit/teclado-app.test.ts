/**
 * El teclado del teléfono no tapa lo que se escribe. La lección que cuida este archivo: en la app de
 * iOS `visualViewport` no se entera del teclado (el plugin le quita los avisos al WebView), así que
 * cualquier pieza que mida por su cuenta funciona en el navegador y falla en la app.
 */
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, it, expect, vi } from "vitest";

import { cuantoDesplazar } from "@/app/(mobile)/m/components/teclado-app";
import {
  altoDelEvento,
  altoTeclado,
  oirTeclado,
  tapaElTeclado,
} from "@/app/(mobile)/m/lib/teclado";

const M = "src/app/(mobile)/m";
const leer = (p: string) => readFileSync(p, "utf8");

function eventoDeTeclado(nombre: string, alto?: number): Event {
  return Object.assign(new Event(nombre), alto === undefined ? {} : { keyboardHeight: alto });
}

describe("tapaElTeclado · la app de iOS", () => {
  /** La ventana de la app: 874 px de alto, y `visualViewport` igual con teclado o sin él. */
  const plataforma = (p: string) =>
    vi.stubGlobal(
      "window",
      Object.assign(new EventTarget(), {
        innerHeight: 874,
        visualViewport: Object.assign(new EventTarget(), { height: 874, offsetTop: 0, scale: 1 }),
        Capacitor: { getPlatform: () => p, isNativePlatform: () => true },
      }),
    );
  let dejar = () => {};
  afterEach(() => {
    dejar();
    dejar = () => {};
    vi.unstubAllGlobals();
  });

  it("usa el alto que avisa el plugin aunque la ventana visible no cambie", () => {
    plataforma("ios");
    const alCambiar = vi.fn();
    dejar = oirTeclado(alCambiar);
    expect(tapaElTeclado()).toBe(0);
    window.dispatchEvent(eventoDeTeclado("keyboardWillShow", 335));
    expect(tapaElTeclado()).toBe(335);
    window.dispatchEvent(eventoDeTeclado("keyboardWillHide"));
    expect(tapaElTeclado()).toBe(0);
    expect(alCambiar).toHaveBeenCalledTimes(2);
  });

  it("en Android no lo suma: ahí la ventana ya se achicó", () => {
    plataforma("android");
    dejar = oirTeclado(() => {});
    window.dispatchEvent(eventoDeTeclado("keyboardWillShow", 335));
    expect(tapaElTeclado()).toBe(0);
  });

  it("lee el alto del evento o de su `detail`, y no inventa", () => {
    expect(altoDelEvento(eventoDeTeclado("x", 335.4))).toBe(335);
    expect(altoDelEvento(new CustomEvent("x", { detail: { keyboardHeight: 300 } }))).toBe(300);
    expect(altoDelEvento(new Event("x"))).toBe(0);
  });
});

describe("altoTeclado · el navegador", () => {
  it("lo que falta de la ventana visible; diferencias chicas no son un teclado", () => {
    expect(altoTeclado(844, 844, 0)).toBe(0);
    expect(altoTeclado(844, 508, 0)).toBe(336);
    expect(altoTeclado(844, 508, 20)).toBe(316);
    expect(altoTeclado(844, 800, 0)).toBe(0);
  });
});

/** Un iPhone de 844 px con 336 de teclado: entre la barra de estado y el teclado. */
const ZONA = { arriba: 71, abajo: 496 };

describe("cuantoDesplazar", () => {
  it("un campo que ya se ve no se mueve", () => {
    expect(cuantoDesplazar({ top: 200, bottom: 250 }, ZONA, false)).toBe(0);
  });

  it("uno tapado por el teclado sube al centro de lo visible", () => {
    const y = cuantoDesplazar({ top: 600, bottom: 650 }, ZONA, false);
    expect(600 - y).toBeGreaterThanOrEqual(ZONA.arriba);
    expect(650 - y).toBeLessThanOrEqual(ZONA.abajo);
  });

  it("uno que quedó detrás de la hora baja", () => {
    expect(cuantoDesplazar({ top: 20, bottom: 70 }, ZONA, false)).toBeLessThan(0);
  });

  it("uno más alto que lo visible se muestra desde arriba", () => {
    expect(cuantoDesplazar({ top: 300, bottom: 1100 }, ZONA, false)).toBe(300 - ZONA.arriba);
  });

  it("el que abre una lista debajo va arriba de todo, aunque ya se viera", () => {
    expect(cuantoDesplazar({ top: 440, bottom: 490 }, ZONA, true)).toBe(440 - ZONA.arriba);
  });
});

describe("vale para todo /m y sigue valiendo", () => {
  const fuentes = readdirSync(M, { recursive: true, encoding: "utf8" });

  it("lo monta el layout raíz: también el ingreso, el registro y el perfil inicial", () => {
    expect(leer(`${M}/layout.tsx`)).toContain("<TecladoApp />");
  });

  it("nadie más mide el teclado por su cuenta", () => {
    const miden = fuentes.filter(
      (f) =>
        /\.tsx?$/.test(f) &&
        /visualViewport\b/.test(leer(`${M}/${f}`).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")),
    );
    expect(miden).toEqual(["lib/teclado.ts"]);
  });

  /**
   * Lo clavado abajo que NO necesita subir con el teclado abierto, y por qué. Algo nuevo que lleve
   * un campo o un botón va en las reglas de `html[data-m-teclado]`, no acá.
   */
  const NO_SUBE = [
    ".m-fab", // crear: no se usa mientras se escribe
    ".ms2-barra", // la navegación
    ".ms2-cuenta", // solo en escritorio
    ".ms2-buscar", // solo en escritorio (doc 22): abre la paleta, no se usa mientras se escribe
    ".m-rhythm-nudge", // un aviso sin campos
    ".mkv-pie-plan", // elegir plan: la pantalla no tiene campos
  ];

  it("todo lo clavado abajo con contenido propio sube con el teclado", () => {
    const hojas = fuentes.filter((f) => f.endsWith(".css")).map((f) => leer(`${M}/${f}`));
    const css = hojas.join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    const reglas = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selector: (m[1] ?? "").trim(),
      cuerpo: m[2] ?? "",
    }));
    const conTeclado = reglas.filter((r) => r.selector.includes("[data-m-teclado]"));
    const clavadas = reglas.filter(
      (r) =>
        !r.selector.includes("[data-m-teclado]") &&
        /position:\s*(fixed|sticky)/.test(r.cuerpo) &&
        /(^|[;\s])bottom:/.test(r.cuerpo),
    );
    expect(clavadas.length).toBeGreaterThan(5);
    for (const r of clavadas) {
      const clase = r.selector.match(/\.[a-z0-9-]+(?=[^.]*$)/i)?.[0] ?? r.selector;
      if (NO_SUBE.includes(clase)) continue;
      expect(
        conTeclado.some((t) => t.selector.includes(clase)),
        `«${r.selector}» va clavada abajo y nadie la sube con el teclado`,
      ).toBe(true);
    }
  });

  it("el buscador de sobres pide el tope de lo visible, para que quepa su lista", () => {
    expect(leer("src/components/ai/sobre-combobox.tsx")).toContain("data-teclado-arriba");
  });

  it("nada pasa por detrás de la hora y la batería", () => {
    expect(leer(`${M}/mockup-v2-vivo.css`)).toMatch(
      /\.m-shell \.mk-app::before \{[^}]*position: fixed;[^}]*env\(safe-area-inset-top, 0px\)/,
    );
  });
});
