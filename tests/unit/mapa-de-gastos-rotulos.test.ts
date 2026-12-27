/** Lo que apareció al recorrer la app con otras cuentas: en dólares, vacía y en computadora. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("el mapa «En qué se fue»", () => {
  const css = readFileSync("src/app/(mobile)/m/mockup-v2-vivo.css", "utf8");
  it("las cajas chicas se escriben si la caja real da el tamaño, y una cifra no se corta", () => {
    expect(css).toMatch(/\.mk-tmc\[data-rotulo="nada"\] > \*/);
    expect(css).toMatch(/@container \(min-width: 64px\) and \(min-height: 32px\)/);
    expect(css).toMatch(/\.mk-tmc\[data-rotulo="corto"\] > b/);
  });
});
