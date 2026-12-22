/**
 * El bloqueo de Crecimiento en la web: las tres páginas preguntan por el plan ANTES de cargar
 * datos, la pantalla de bloqueo dice lo de `bloqueo-crecimiento.ts`, y los fondos salen en Ahorro.
 *
 * La parte de las páginas es estática (lee el fuente): son componentes de servidor con media
 * docena de consultas, y lo que importa es el ORDEN, que un mock no vería.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";

import { CandadoPlan } from "@/components/layout/candado-plan";
import { PanelBloqueado } from "@/components/shared/panel-bloqueado";
import { PLAN_LABEL, precioPara } from "@/lib/plan";
import { BLOQUEO_CRECIMIENTO, type PanelCrecimiento } from "@/lib/planes/bloqueo-crecimiento";

const leer = (ruta: string) => readFileSync(`src/app/(dashboard)/${ruta}`, "utf8");

const PAGINAS: [string, PanelCrecimiento][] = [
  ["patrimonio/page.tsx", "inversiones"],
  ["patrimonio/proteccion/page.tsx", "defensa"],
  ["mi-rich-life/page.tsx", "patrimonio"],
];

describe("las páginas de Crecimiento", () => {
  it.each(PAGINAS)("%s: lo primero es tieneCrecimiento()", (ruta, panel) => {
    const cuerpo = leer(ruta).split("export default async function Page() {")[1] ?? "";
    const sinComentarios = cuerpo.replace(/^\s*\/\/.*$/gm, "").trim();
    expect(
      sinComentarios.startsWith(
        `if (!(await tieneCrecimiento())) return <PanelBloqueado panel="${panel}" />;`,
      ),
    ).toBe(true);
  });

  it("Indicadores no se bloquea", () => {
    expect(leer("patrimonio/indicadores/page.tsx")).not.toContain("tieneCrecimiento");
  });

  it("Ahorro muestra los fondos solo sin Crecimiento, en #fondos", () => {
    const ahorro = leer("control-financiero/page.tsx");
    expect(ahorro).toContain("!(await tieneCrecimiento())");
    expect(ahorro).toContain('id="fondos"');
    expect(ahorro).toContain("<DefenseFunds");
  });
});

describe("PanelBloqueado", () => {
  it.each(PAGINAS)("%s: nombre, para qué sirve, beneficios y el botón al Pro", (_ruta, panel) => {
    const html = renderToStaticMarkup(<PanelBloqueado panel={panel} />);
    const b = BLOQUEO_CRECIMIENTO[panel];
    for (const texto of [b.nombre, b.para, ...b.beneficios]) expect(html).toContain(texto);
    expect(html).toContain('href="/suscripcion?plan=progrupo"');
    expect(html).toContain(`Pasar a Pro · $${precioPara("progrupo", "mensual", false)}/mes`);
  });
});

it("el candado nombra al plan como lo nombra PLAN_LABEL", () => {
  expect(renderToStaticMarkup(<CandadoPlan />)).toContain(
    `aria-label="Incluido en el plan ${PLAN_LABEL.progrupo}"`,
  );
});
