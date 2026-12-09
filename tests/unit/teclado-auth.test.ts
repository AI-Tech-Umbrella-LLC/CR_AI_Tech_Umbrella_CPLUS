import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { altoTeclado } from "@/app/(mobile)/m/components/teclado-auth";

describe("altoTeclado", () => {
  it("sin teclado, no reserva nada", () => {
    expect(altoTeclado(844, 844, 0)).toBe(0);
  });

  it("con el teclado abierto, reserva lo que tapa", () => {
    expect(altoTeclado(844, 508, 0)).toBe(336);
  });

  it("descuenta el desplazamiento del viewport visible", () => {
    expect(altoTeclado(844, 508, 20)).toBe(316);
  });

  it("diferencias chicas (barras, redondeos) no cuentan como teclado", () => {
    expect(altoTeclado(844, 800, 0)).toBe(0);
  });
});

describe("las pantallas de entrada lo usan", () => {
  const leer = (p: string) => readFileSync(p, "utf8");
  for (const p of [
    "src/app/(mobile)/m/login/page.tsx",
    "src/app/(mobile)/m/signup/page.tsx",
    "src/app/(mobile)/m/reset-password/page.tsx",
  ]) {
    it(p, () => {
      expect(leer(p)).toContain("<TecladoAuth />");
    });
  }

  it(".m-login reserva el alto del teclado abajo", () => {
    expect(leer("src/app/(mobile)/m/mobile.css")).toMatch(
      /\.m-shell \.m-login \{[^}]*padding-bottom:[^;]*var\(--m-teclado, 0px\)/,
    );
  });
});
