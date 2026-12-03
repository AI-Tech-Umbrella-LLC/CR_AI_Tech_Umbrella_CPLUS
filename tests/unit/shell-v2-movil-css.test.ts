/**
 * `shell-v2-movil.css` se carga SIEMPRE en `/m`, también con la bandera apagada. Lo que garantiza
 * que apagada no cambie ni un píxel es que cada regla dependa de `.ms2-barra`, que solo existe en
 * el DOM bajo la bandera. Esa garantía es de texto, así que se comprueba sobre el texto.
 *
 * Importa más de lo que parece: `/m` de producción es lo que muestra el binario de iOS.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

const css = readFileSync("src/app/(mobile)/m/shell-v2-movil.css", "utf8");

/** Los selectores de cada regla, sin comentarios ni las cabeceras de `@media` / `@supports`. */
function selectores(texto: string): string[] {
  const sinComentarios = texto.replace(/\/\*[\s\S]*?\*\//g, "");
  const salida: string[] = [];
  for (const m of sinComentarios.matchAll(/([^{}]+)\{/g)) {
    const cabecera = (m[1] ?? "").trim();
    if (!cabecera || cabecera.startsWith("@")) continue;
    for (const s of cabecera.split(",")) salida.push(s.trim());
  }
  return salida;
}

describe("shell-v2-movil.css", () => {
  const todos = selectores(css);

  it("tiene reglas que revisar", () => {
    expect(todos.length).toBeGreaterThan(8);
  });

  it("toda regla depende de `.ms2-barra`", () => {
    for (const s of todos) expect(s, `«${s}» aplica sin la barra`).toMatch(/\.ms2-barra\b/);
  });

  it("toda regla vive dentro de `.m-shell`", () => {
    for (const s of todos) expect(s, `«${s}» sale del móvil`).toMatch(/^\.m-shell\b/);
  });

  it("no redefine las variables de `mobile.css`", () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sinComentarios).not.toMatch(/(^|[\s;{])--[a-z0-9-]+\s*:/);
  });

  it("cuando mueve el botón de crear, repite su `:active`", () => {
    // `transform` sustituye, no acumula: sin esta regla el botón salta al tocarlo.
    expect(todos).toContain(".m-shell:has(.ms2-barra) .m-fab:active");
  });
});
