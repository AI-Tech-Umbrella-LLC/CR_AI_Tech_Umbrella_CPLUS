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
    // Los pasos de un `@keyframes` (`from`, `to`, `40%`) no son selectores: no aplican a nada por
    // sí solos. Lo que hay que vigilar de una animación es quién la usa y cómo se llama (abajo).
    if (/^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/.test(cabecera)) continue;
    // Las comas de adentro de `:is(…)` no separan selectores.
    for (const s of cabecera.split(/,(?![^(]*\))/)) salida.push(s.trim());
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
    // Con la marca de «Reducir transparencia» del <html> delante, sigue siendo dentro del shell.
    for (const s of todos)
      expect(s, `«${s}» sale del móvil`).toMatch(/^(html:is\([^)]*\) )?\.m-shell\b/);
  });

  it("no redefine las variables de `mobile.css`", () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sinComentarios).not.toMatch(/(^|[\s;{])--[a-z0-9-]+\s*:/);
  });

  it("no define animaciones propias: el movimiento de las pantallas es el del mockup", () => {
    // Las animaciones de `/m` v2 son las siete de `mockup-v2.css` (generado desde los mockups
    // aprobados). Acá solo queda la píldora de la barra, que es una transición.
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sinComentarios).not.toMatch(/@keyframes/);
    expect(sinComentarios).not.toMatch(/animation:/);
  });

  it("la píldora, que es una transición, se apaga con `prefers-reduced-motion`", () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sinComentarios).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.m-shell \.ms2-barra::before \{\s*transition: none;/,
    );
  });

  it("la píldora del núcleo activo es una sola y se mueve con el índice", () => {
    expect(todos).toContain(".m-shell .ms2-barra::before");
    expect(css).toContain("translateX(calc(var(--ms2-activo, 0) * 100%))");
    expect(todos).toContain('.m-shell .ms2-barra[data-activo="no"]::before');
    const barra = readFileSync("src/app/(mobile)/m/components/barra-inferior-movil.tsx", "utf8");
    expect(barra).toContain('"--ms2-activo": Math.max(indiceActivo, 0)');
    expect(barra).toContain('data-activo={indiceActivo >= 0 ? "si" : "no"}');
  });

  it("cuando mueve el botón de crear, repite su `:active`", () => {
    // `transform` sustituye, no acumula: sin esta regla el botón salta al tocarlo.
    expect(todos).toContain(".m-shell:has(.ms2-barra) .m-fab:active");
  });
});
