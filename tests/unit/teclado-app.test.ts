import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { cuantoDesplazar } from "@/app/(mobile)/m/components/teclado-app";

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

describe("el teclado no tapa lo que se escribe", () => {
  const leer = (p: string) => readFileSync(p, "utf8");
  const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");

  it("lo monta el armazón: vale para toda pantalla con sesión", () => {
    expect(leer("src/app/(mobile)/m/components/armazon-app.tsx")).toContain("<TecladoApp />");
  });

  it("las hojas y el compositor del Asesor suben lo que mide el teclado", () => {
    expect(vivo).toMatch(
      /html\[data-m-teclado\] \.m-shell \.mk-ph\.mkv-capa:not\(\.mkv-capa-aviso\) \{[^}]*bottom: var\(--m-teclado, 0px\)/,
    );
    expect(vivo).toMatch(
      /html\[data-m-teclado\] \.m-shell \.mk-cmp \{[^}]*var\(--m-teclado, 0px\)/,
    );
  });

  it("el buscador de sobres pide el tope de lo visible, para que quepa su lista", () => {
    expect(leer("src/components/ai/sobre-combobox.tsx")).toContain("data-teclado-arriba");
  });

  it("nada pasa por detrás de la hora y la batería", () => {
    expect(vivo).toMatch(
      /\.m-shell \.mk-app::before \{[^}]*position: fixed;[^}]*env\(safe-area-inset-top, 0px\)/,
    );
  });
});
