/**
 * La tableta en el shell v2 (doc 22, M6 · paso 16 · PR 4, decisión 3): entre 600 y 899 px la app
 * es la del teléfono en una columna de 600 px centrada, con la barra y el «+» alineados a ella.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const M = "src/app/(mobile)/m/";
const leer = (ruta: string) => readFileSync(ruta, "utf8");

describe("tableta", () => {
  const css = leer(M + "shell-v2-movil.css");
  const tableta = css.slice(css.indexOf("@media (min-width: 600px) and (max-width: 899px)"));

  it("entre 600 y 899 px, el contenido va en una columna de 600 px centrada", () => {
    expect(tableta).toContain("max-width: 600px;");
    expect(tableta).toContain("margin-inline: auto;");
  });

  it("la barra y el «+» se alinean con esa columna", () => {
    expect(tableta).toContain("calc(50% - 288px)");
    expect(tableta).toContain("calc(50% - 218px)");
  });
});
