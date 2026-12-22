/**
 * Las cuatro pantallas de Crecimiento del móvil preguntan por el plan ANTES de cargar datos. Test
 * estático: si alguien quita la llamada, o pone una carga delante, falla acá y no en producción.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const leer = (ruta: string) =>
  readFileSync(path.join(process.cwd(), "src/app/(mobile)/m/(app)", ruta, "page.tsx"), "utf8");

/** El cuerpo de la página, desde `export default`. */
const cuerpo = (ruta: string) => {
  const codigo = leer(ruta);
  return codigo.slice(codigo.indexOf("export default async function"));
};

describe.each([
  ["inversiones", "inversiones"],
  ["proteccion", "defensa"],
  ["patrimonio", "patrimonio"],
  ["libertad", "patrimonio"],
])("/m/%s", (ruta, panel) => {
  it("llama a tieneCrecimiento() y, si no, muestra el panel bloqueado", () => {
    expect(cuerpo(ruta)).toMatch(/if \(!\(await tieneCrecimiento\(\)\)\) \{\s*return/);
    expect(cuerpo(ruta)).toMatch(new RegExp(`<MPantallaBloqueada\\s+panel="${panel}"`));
  });

  it("es lo primero: ningún await ni bandera antes", () => {
    const antes = cuerpo(ruta).split("await tieneCrecimiento()")[0]!;
    expect(antes).not.toContain("await ");
    expect(antes).not.toContain("mShellV2Enabled()");
  });
});

it.each(["fondos", "indicadores"])("/m/%s queda abierta", (ruta) => {
  expect(leer(ruta)).not.toContain("tieneCrecimiento");
});
