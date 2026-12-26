/**
 * Movimiento firma en los estados de interacción (Experience 2.0, M5 · paso 15 · PR 2, doc 21).
 *
 * Qué se vigila:
 * - las hojas escritas a mano de `/m` v2 no animan propiedades que recalculan el diseño (`width`,
 *   `height`, `top`, `left`…): solo transform, opacity, filter, color y recortes;
 * - el movimiento nuevo usa SOLO tokens `--mov-*` (con «Reducir movimiento» valen 0);
 * - el pasar del mouse existe solo con un puntero que pasa por encima de verdad;
 * - las barras y el interruptor terminan donde terminaban (la captura no cambia);
 * - el popover se va con su salida y el contenido que se expande dice si está abierto.
 */
import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ExpandibleV2 } from "@/app/(mobile)/m/components/sistema/expandible-v2";
import { PopoverV2, TOPE_DE_SALIDA_MS } from "@/app/(mobile)/m/components/sistema/popover-v2";

const M = "src/app/(mobile)/m/";
const leer = (f: string) => readFileSync(M + f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const movimiento = leer("movimiento-v2.css");
const sistema = leer("sistema-v2.css");

/** Todas las declaraciones `prop: valor;` de una hoja, también las de varias líneas. */
function declaraciones(css: string, prop: RegExp): string[] {
  return [...css.matchAll(new RegExp(`(?:^|[;{\\s])(${prop.source})\\s*:([^;{}]+);`, "g"))].map(
    (m) => m[2]!.replace(/\s+/g, " ").trim(),
  );
}

const DE_DISENO = /\b(width|height|top|left|right|bottom|margin[\w-]*|padding[\w-]*|inset)\b/;

describe("las hojas a mano de /m v2 no animan el diseño", () => {
  const HOJAS = [
    "movimiento-v2.css",
    "estados-v2.css",
    "sistema-v2.css",
    "mockup-v2-vivo.css",
    "shell-v2-movil.css",
    "escritorio-v2.css",
    "nav-v2-movil.css",
  ];
  it.each(HOJAS)("%s: ninguna transición de width, height, top, left…", (hoja) => {
    for (const t of declaraciones(leer(hoja), /transition(?:-property)?/))
      for (const tramo of t.split(","))
        expect(tramo.trim().split(" ")[0], `«${t}» en ${hoja}`).not.toMatch(DE_DISENO);
  });
  it.each(HOJAS)("%s: ningún @keyframes mueve width, height, top, left…", (hoja) => {
    for (const k of leer(hoja).matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\n\}/g))
      for (const d of k[2]!.matchAll(/([\w-]+)\s*:/g))
        expect(d[1], `@keyframes ${k[1]} en ${hoja}`).not.toMatch(DE_DISENO);
  });
});

describe("el movimiento nuevo usa solo tokens --mov-*", () => {
  it.each([
    ["movimiento-v2.css", movimiento],
    ["sistema-v2.css", sistema],
  ])("%s: ninguna duración escrita a mano", (_, css) => {
    for (const d of [...declaraciones(css, /transition/), ...declaraciones(css, /animation/)]) {
      expect(d, d).not.toMatch(/\b\d*\.?\d+m?s\b/);
      if (!/^none$/.test(d)) expect(d, d).toMatch(/var\(--mov-[a-z-]+\)/);
    }
  });

  it("todo vive dentro del shell", () => {
    for (const m of movimiento.matchAll(/(^|[}{])([^{}@]+)\{/g)) {
      const s = m[2]!.trim().replace(/\s+/g, " ");
      if (!s || /^(from|to|\d+%)$/.test(s)) continue;
      let plano = s;
      while (/\([^()]*\)/.test(plano)) plano = plano.replace(/\([^()]*\)/g, "");
      for (const sel of plano.split(",").map((x) => x.trim()))
        expect(sel, `fuera del shell: «${sel}»`).toMatch(/^(\[data-direccion="c"\] )?\.m-shell /);
    }
  });

  it("se importa en los cinco componentes v2, después de los estados", () => {
    for (const f of ["acceso", "accion", "flujo-sobre", "pantalla", "registrar"]) {
      const src = readFileSync(`${M}components/v2/${f}-v2.tsx`, "utf8");
      expect(src, f).toMatch(
        /import "\.\.\/\.\.\/estados-v2\.css";\nimport "\.\.\/\.\.\/movimiento-v2\.css";/,
      );
    }
  });
});

describe("cada interacción con su token", () => {
  it("pasar el mouse solo con un puntero fino que pasa por encima", () => {
    const i = movimiento.indexOf("@media (hover: hover) and (pointer: fine)");
    expect(i).toBeGreaterThan(0);
    const fuera = movimiento.slice(0, i) + movimiento.slice(movimiento.indexOf("/* ── Foco", i));
    expect(fuera).not.toMatch(/:hover/);
  });
  it("presionar: baja con --mov-presion-baja y sube con --mov-presion-sube", () => {
    expect(movimiento).toMatch(/:active \{\s+transition: transform var\(--mov-presion-baja\);/);
    expect(movimiento).toMatch(/transform var\(--mov-presion-sube\)/);
  });
  it("las entradas no dejan al elemento en su propia capa al terminar (`backwards`, no `both`)", () => {
    expect(movimiento).not.toMatch(/animation:[^;]*\bboth;/);
  });
  it("foco, validación, éxito, carga y progreso", () => {
    expect(movimiento).toMatch(/:focus-visible \{\s+animation: mkm-foco var\(--mov-foco\);/);
    expect(movimiento).toMatch(
      /\.mks-error \{\s+animation: mkm-aparece var\(--mov-validacion\) backwards;/,
    );
    expect(movimiento).not.toMatch(/shake|temblor\s*\{/);
    expect(movimiento).toMatch(
      /\[data-tipo="confirmacion"\] \.mks-icono \{\s+animation: pop var\(--mov-exito\) backwards;/,
    );
    expect(movimiento).toMatch(
      /\.mks-aparece \{\s+animation: mkm-funde var\(--mov-carga\) backwards;/,
    );
    expect(movimiento).toMatch(
      /\.mk-bar i \{\s+animation: mkm-llena-redonda var\(--mov-progreso\) backwards;/,
    );
  });
  it("menú, popover y su salida", () => {
    expect(sistema).toMatch(/\.mks-popover \{[^}]*animation: mks-asoma var\(--mov-popover\) both;/);
    expect(sistema).toMatch(
      /\.mks-popover\[role="menu"\] \{[^}]*animation: mks-abre var\(--mov-menu-abre\) both;/,
    );
    expect(sistema).toMatch(
      /\.mks-popover\[role="menu"\]\[data-saliendo\] \{\s+animation: mks-se-va var\(--mov-menu-cierra\) both;/,
    );
    expect(sistema).toMatch(/\.mks-popover\[data-saliendo\] \{\s+pointer-events: none;/);
    expect(sistema).toMatch(/animation: mks-late var\(--mov-carga-pulso\) infinite;/);
  });
});

describe("las barras y el interruptor terminan donde terminaban", () => {
  const mockup = leer("mockup-v2.css");
  it("la perilla apagada sigue a 3 px: 23 px menos 20 de traslado", () => {
    expect(mockup).toMatch(/\.mk-sw::after \{[^}]*left: 23px;/);
    expect(mockup).toMatch(/\.mk-sw\.mk-off::after \{\s+left: 3px;/);
    expect(movimiento).toMatch(
      /\.mk-sw\.mk-off::after \{\s+left: 23px;\s+transform: translateX\(-20px\);/,
    );
    expect(movimiento).toMatch(
      /\.mk-sw::after \{\s+transition: transform var\(--mov-interruptor\);/,
    );
  });
  it("la barra llena se recorta desde la derecha y termina sin recorte", () => {
    expect(movimiento).toMatch(
      /@keyframes mkm-llena-redonda \{\s+from \{\s+clip-path: inset\(0 100% 0 0 round 999px\);\s+\}\s+\}/,
    );
  });
});

describe("componentes", () => {
  it("el popover cerrado no se monta, y su salida tiene tope", () => {
    expect(
      renderToStaticMarkup(
        <PopoverV2 abierto={false} id="p">
          x
        </PopoverV2>,
      ),
    ).toBe("");
    const abierto = renderToStaticMarkup(
      <PopoverV2 abierto id="p" rol="menu" etiqueta="Más">
        x
      </PopoverV2>,
    );
    expect(abierto).toContain('role="menu"');
    expect(abierto).not.toContain("data-saliendo");
    expect(TOPE_DE_SALIDA_MS).toBeGreaterThanOrEqual(110);
    expect(TOPE_DE_SALIDA_MS).toBeLessThanOrEqual(300);
  });
  it("el expandible dice si está abierto y, cerrado, queda inerte", () => {
    const cerrado = renderToStaticMarkup(<ExpandibleV2 titulo="Detalle">hola</ExpandibleV2>);
    expect(cerrado).toContain('aria-expanded="false"');
    expect(cerrado).toMatch(/class="mks-expandible-cuerpo" inert=""/);
    const abierto = renderToStaticMarkup(
      <ExpandibleV2 titulo="Detalle" abiertoAlInicio>
        hola
      </ExpandibleV2>,
    );
    expect(abierto).toContain('aria-expanded="true"');
    expect(abierto).toContain("data-abierto");
    expect(abierto).not.toContain("inert");
  });
});
