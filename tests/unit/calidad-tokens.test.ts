/** Control de tokens de diseño (scripts/calidad/revisar-tokens.mjs). */
import { describe, expect, it } from "vitest";

import { alcanceTokens, esV2, revisarLineaTokens } from "../../scripts/calidad/revisar-tokens.mjs";

const V2 = "src/app/(mobile)/m/components/v2/hoja-v2.tsx";
const LEGADO = "src/components/dashboard/tarjeta.tsx";
const CSS_V2 = "src/app/(mobile)/m/components/v2/hoja-v2.css";
const r = (linea: string, archivo: string) =>
  revisarLineaTokens(linea, archivo).map((h: { nivel: string; regla: string }) => `${h.nivel}:${h.regla}`);

describe("bloquea en v2", () => {
  it.each([
    ['<p style={{ color: "#378451" }}>', V2],
    ["const fondo = 'rgba(20, 18, 14, .34)';", V2],
    ['<div style={{ background: "#fff" }} />', V2],
    ["  color: #378451;", CSS_V2],
    ["  box-shadow: 0 2px 4px rgba(20,18,14,.15);", CSS_V2],
  ])("color suelto: %s", (linea, archivo) => {
    expect(r(linea, archivo)).toContain("BLOQUEA:color-suelto");
  });
  it("fuente fija", () => {
    expect(r("  font-family: Sora, sans-serif;", CSS_V2)).toContain("BLOQUEA:fuente-fija");
    expect(r('<p style={{ fontFamily: "Manrope" }} />', V2)).toContain("BLOQUEA:fuente-fija");
  });
});

describe("fuera de v2 solo avisa", () => {
  it("el mismo color es aviso en el kit anterior", () => {
    expect(r('<p style={{ color: "#378451" }}>', LEGADO)).toEqual(["AVISO:color-suelto"]);
  });
});

describe("no marca lo legítimo", () => {
  it.each([
    ["  --accent: #378451;", CSS_V2],
    ["  color: var(--accent);", CSS_V2],
    ["  background: color-mix(in srgb, var(--accent) 12%, transparent);", CSS_V2],
    ["#fab { right: 12px }", CSS_V2],
    ['<a href="#add">Agregar</a>', V2],
    ["// color de marca #378451", V2],
    ["  font-family: var(--font-sora);", CSS_V2],
    ["  font-family: inherit;", CSS_V2],
    ['<p className="text-[var(--muted)]">PR #123</p>', V2],
  ])("%s", (linea, archivo) => {
    expect(r(linea, archivo)).toEqual([]);
  });
});

describe("cejas en mayúsculas", () => {
  it("avisa, no bloquea", () => {
    expect(r("  text-transform: uppercase;", CSS_V2)).toEqual(["AVISO:ceja-mayusculas"]);
  });
});

describe("alcance", () => {
  it("excluye los archivos que definen tokens o necesitan colores literales", () => {
    expect(alcanceTokens("src/styles/tokens.css")).toBe(false);
    expect(alcanceTokens("src/app/(mobile)/m/mockup-v2.css")).toBe(false);
    expect(alcanceTokens("src/app/opengraph-image.tsx")).toBe(false);
    expect(alcanceTokens("src/lib/email/plantilla.tsx")).toBe(false);
    expect(alcanceTokens("tests/unit/x.test.ts")).toBe(false);
    expect(alcanceTokens(V2)).toBe(true);
  });
  it("reconoce el código v2", () => {
    expect(esV2(V2)).toBe(true);
    expect(esV2("src/app/(mobile)/m/lib/flujo-gastos-v2.ts")).toBe(true);
    expect(esV2(LEGADO)).toBe(false);
  });
});
