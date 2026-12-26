/**
 * Los estados interactivos de /m v2 (M5 · PR 2, doc 19): foco, presionado, deshabilitado y
 * cargando. La hoja se escribe a mano, así que esta prueba fija sus reglas de la casa:
 * todo dentro del shell, todo con tokens (ningún color escrito) y con salida para quien pidió
 * menos movimiento.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const RUTA = "src/app/(mobile)/m/estados-v2.css";
const css = readFileSync(RUTA, "utf8");
const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = readFileSync("src/app/(mobile)/m/tokens-semanticos-v2.css", "utf8");

const selectores = [...sinComentarios.matchAll(/(^|[}{])([^{}@]+)\{/g)]
  .map((m) => m[2]!.trim())
  .filter((s) => s && !/^(from|to|\d+%)$/.test(s));

describe("estados de /m v2", () => {
  it("todo vive dentro del shell: ninguna regla toca la web ni la landing", () => {
    expect(selectores.length).toBeGreaterThan(5);
    for (const lista of selectores) {
      // Lo de adentro de :is(…) no cuenta: se mira cada selector de la lista, sin sus paréntesis.
      let plano = lista.replace(/\s+/g, " ");
      while (/\([^()]*\)/.test(plano)) plano = plano.replace(/\([^()]*\)/g, "");
      for (const sel of plano.split(",").map((x) => x.trim()))
        expect(sel, `fuera del shell: «${sel}»`).toMatch(/^\.m-shell /);
    }
  });

  it("no escribe colores: todo sale de los tokens o del texto", () => {
    expect(sinComentarios).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(sinComentarios).not.toMatch(/rgba?\(|hsla?\(/i);
  });

  it("el foco es visible solo con teclado, con el anillo de los tokens", () => {
    expect(sinComentarios).toMatch(
      /:focus-visible\s*\{\s*outline: var\(--foco-ancho, 2px\) solid var\(--foco-color, var\(--accent\)\)/,
    );
    for (const t of ["--foco-color", "--foco-ancho", "--foco-separacion"])
      expect(tokens).toContain(`${t}:`);
  });

  it("presionado, deshabilitado y cargando usan sus tokens", () => {
    expect(sinComentarios).toContain("var(--presionado-escala, 0.97)");
    expect(sinComentarios).toContain("var(--deshabilitado-opacidad, 0.45)");
    expect(sinComentarios).toMatch(/\[aria-busy="true"\]::before/);
    for (const t of ["--presionado-escala", "--deshabilitado-opacidad", "--radio-pildora"])
      expect(tokens).toContain(`${t}:`);
  });

  it("con menos movimiento no escala ni gira", () => {
    const bloque = sinComentarios.slice(
      sinComentarios.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(bloque).toMatch(/transform: none/);
    expect(bloque).toMatch(/animation: none/);
  });

  it("cada pantalla v2 que carga los estilos carga también los estados", () => {
    for (const f of ["acceso-v2", "accion-v2", "flujo-sobre-v2", "pantalla-v2", "registrar-v2"]) {
      const fuente = readFileSync(`src/app/(mobile)/m/components/v2/${f}.tsx`, "utf8");
      expect(fuente, f).toContain('import "../../estados-v2.css";');
    }
  });
});
