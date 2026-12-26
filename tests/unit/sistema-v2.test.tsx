/**
 * Los componentes nuevos del sistema de diseño 2.0 (M5 · PR 3, doc 19). Se prueban por lo que
 * entregan: el marcado accesible, la lectura de montos y el formato de las cifras. Ninguno
 * calcula: solo muestran lo que reciben.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EsqueletoV2 } from "@/app/(mobile)/m/components/sistema/esqueleto-v2";
import { EstadoV2 } from "@/app/(mobile)/m/components/sistema/estado-v2";
import { FechaV2 } from "@/app/(mobile)/m/components/sistema/fecha-v2";
import { MenuV2, siguienteIndice } from "@/app/(mobile)/m/components/sistema/menu-v2";
import { MontoV2 } from "@/app/(mobile)/m/components/sistema/monto-v2";
import { SelectorV2 } from "@/app/(mobile)/m/components/sistema/selector-v2";
import {
  TablaFinancieraV2,
  textoDeCelda,
} from "@/app/(mobile)/m/components/sistema/tabla-financiera-v2";

const nada = () => {};

describe("MontoV2", () => {
  it("abre el teclado numérico, lleva etiqueta y dice cómo entendió el monto", () => {
    const html = renderToStaticMarkup(<MontoV2 etiqueta="Monto" valorInicial="2 mil" />);
    expect(html).toContain('inputMode="decimal"');
    expect(html).toMatch(/<label class="mk-fld"[^>]*>Monto/);
    expect(html).toContain("Se guarda como ₡2.000");
  });

  it("una palabra que no entiende es un error anunciado, no otro número", () => {
    const html = renderToStaticMarkup(<MontoV2 etiqueta="Monto" valorInicial="dos mil" />);
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("Se guarda como");
  });
});

describe("FechaV2 y SelectorV2", () => {
  it("la fecha es un input de fecha nativo con su etiqueta", () => {
    const html = renderToStaticMarkup(
      <FechaV2 etiqueta="Fecha" valor="2026-12-18" alCambiar={nada} />,
    );
    expect(html).toContain('type="date"');
    expect(html).toContain('value="2026-12-18"');
  });

  it("el selector es un select de verdad con sus opciones", () => {
    const html = renderToStaticMarkup(
      <SelectorV2
        etiqueta="Sobre"
        valor="comida"
        alCambiar={nada}
        opciones={[
          { valor: "comida", texto: "Comida" },
          { valor: "ocio", texto: "Ocio" },
        ]}
      />,
    );
    expect(html).toContain("<select");
    expect(html).toContain('<option value="ocio">Ocio</option>');
  });
});

describe("MenuV2", () => {
  it("las flechas recorren en círculo; Inicio y Fin van a los extremos", () => {
    expect(siguienteIndice(0, "ArrowDown", 3)).toBe(1);
    expect(siguienteIndice(2, "ArrowDown", 3)).toBe(0);
    expect(siguienteIndice(0, "ArrowUp", 3)).toBe(2);
    expect(siguienteIndice(1, "Home", 3)).toBe(0);
    expect(siguienteIndice(1, "End", 3)).toBe(2);
    expect(siguienteIndice(1, "a", 3)).toBe(1);
  });

  it("el disparador anuncia un menú y su estado", () => {
    const html = renderToStaticMarkup(
      <MenuV2 etiqueta="Más acciones" acciones={[{ texto: "Editar", alElegir: nada }]} />,
    );
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Más acciones"');
  });
});

describe("TablaFinancieraV2", () => {
  const columnas = [
    { clave: "c", titulo: "Concepto" },
    { clave: "m", titulo: "Monto", tipo: "monto" as const, moneda: "CRC" },
    { clave: "p", titulo: "Del total", tipo: "porcentaje" as const },
  ];

  it("los montos salen del formateador de la casa, con el signo «−» real", () => {
    expect(textoDeCelda(columnas[1]!, -4_490_000)).toBe("−₡4.490.000");
    expect(textoDeCelda(columnas[1]!, 8_475_000)).toBe("₡8.475.000");
    expect(textoDeCelda(columnas[2]!, 0.36)).toMatch(/^36,0\s%$/u);
  });

  it("título, encabezados con scope, negativos marcados y el total que llega hecho", () => {
    const html = renderToStaticMarkup(
      <TablaFinancieraV2
        titulo="De qué está hecho"
        columnas={columnas}
        filas={[
          { c: "Ahorro", m: 8_475_000, p: 0.36 },
          { c: "Deudas", m: -4_490_000, p: -0.19 },
        ]}
        total={{ c: "Patrimonio neto", m: 19_145_000 }}
      />,
    );
    expect(html).toContain("<caption>De qué está hecho</caption>");
    expect(html).toContain('scope="col"');
    expect(html).toMatch(/data-negativo=""[^>]*>−₡4\.490\.000/);
    expect(html).toContain("<tfoot>");
    expect(html).toContain('data-etiqueta="Monto"');
  });
});

describe("EsqueletoV2 y EstadoV2", () => {
  it("el esqueleto es un solo «Cargando…» para el lector, con los bloques ocultos", () => {
    const html = renderToStaticMarkup(<EsqueletoV2 />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Cargando…");
    expect(html.match(/aria-hidden="true"/g)?.length).toBe(5);
  });

  it("el error se anuncia de inmediato y los demás estados con cortesía", () => {
    expect(renderToStaticMarkup(<EstadoV2 tipo="error" titulo="No cargó" />)).toContain(
      'role="alert"',
    );
    for (const tipo of ["vacio", "confirmacion"] as const)
      expect(renderToStaticMarkup(<EstadoV2 tipo={tipo} titulo="x" />)).toContain('role="status"');
  });
});

describe("sistema-v2.css", () => {
  const css = readFileSync("src/app/(mobile)/m/sistema-v2.css", "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  it("no escribe colores y respeta menos movimiento y menos transparencia", () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/rgba?\(|hsla?\(/i);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
  });

  it("todo vive dentro del shell", () => {
    for (const m of css.matchAll(/(^|[}{])([^{}@]+)\{/g)) {
      const s = m[2]!.trim().replace(/\s+/g, " ");
      if (!s || /^(from|to|\d+%)$/.test(s)) continue;
      let plano = s;
      while (/\([^()]*\)/.test(plano)) plano = plano.replace(/\([^()]*\)/g, "");
      for (const sel of plano.split(",").map((x) => x.trim()))
        // Una marca del <html> delante (la dirección C) sigue siendo dentro del shell.
        // y también la marca de «Reducir transparencia» de la app (`html:is(…)`, sin paréntesis acá).
        expect(sel, `fuera del shell: «${sel}»`).toMatch(
          /^(\[data-[a-z-]+="[^"]*"\] |html:is )?\.m-shell /,
        );
    }
  });
});
