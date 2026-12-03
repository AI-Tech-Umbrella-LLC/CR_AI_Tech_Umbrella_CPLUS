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

  it("las animaciones son propias: nombres `ms2-`, y solo se usan las que este archivo define", () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const definidas = [...sinComentarios.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]!);
    expect(definidas.length).toBeGreaterThan(0);
    // Los nombres de `@keyframes` son GLOBALES: sin prefijo pisarían (o serían pisados por) los de
    // `mobile.css`, que es justo el archivo que este no puede alterar.
    for (const n of definidas) expect(n, `«${n}» no lleva el prefijo`).toMatch(/^ms2-/);
    const usadas = [...sinComentarios.matchAll(/animation:\s*([\w-]+)/g)].map((m) => m[1]!);
    expect(usadas.length).toBeGreaterThan(0);
    for (const n of usadas) expect(definidas, `se usa «${n}» y no está definida acá`).toContain(n);
    for (const n of definidas) expect(usadas, `«${n}» está definida y nadie la usa`).toContain(n);
  });

  it("todo movimiento que se inicia solo queda fuera con `prefers-reduced-motion`", () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    // Cada `animation:` vive dentro de un bloque `no-preference`…
    const dentro = sinComentarios.match(
      /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g,
    );
    const enNoPreference = (dentro ?? []).join("\n").match(/animation:/g)?.length ?? 0;
    expect(enNoPreference).toBe(sinComentarios.match(/animation:/g)?.length ?? -1);
    // …y la píldora, que es una transición, se apaga en `reduce`.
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
