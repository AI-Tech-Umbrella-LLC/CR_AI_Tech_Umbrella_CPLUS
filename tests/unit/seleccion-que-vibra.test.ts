/**
 * Qué cuenta como «elegir una opción» para el tic de selección (doc 21, M5 · paso 15). El oyente de
 * `SeleccionQueVibra` lo decide con `esEleccionNueva` y el selector `ELECCION`. Que el selector
 * elija lo que debe en un navegador de verdad lo prueba la vitrina (`vitrina-movimiento.spec.ts`).
 */
import { describe, expect, it } from "vitest";

import { ELECCION, esEleccionNueva } from "../../src/app/(mobile)/m/components/seleccion-que-vibra";

/** Un nodo de mentira: `closest` devuelve lo que se le diga para cada selector. */
function nodo(respuestas: Record<string, unknown>) {
  return { closest: (s: string) => (respuestas[s] ?? null) as never };
}

describe("elegir una píldora o una vista", () => {
  it("el selector es la píldora sin elegir y habilitada, o una vista que no es la actual", () => {
    expect(ELECCION).toContain('.mk-pl[aria-pressed="false"]:not(:disabled)');
    expect(ELECCION).toContain('.mk-seg a:not([aria-current="page"])');
    // Ni el interruptor ni los botones comunes.
    expect(ELECCION).not.toMatch(/mk-sw|mk-btn|mk-ib/);
  });

  it("vibra solo dentro de /m", () => {
    const dentro = nodo({ [ELECCION]: nodo({ ".m-shell": {} }) });
    const fuera = nodo({ [ELECCION]: nodo({}) });
    expect(esEleccionNueva(dentro)).toBe(true);
    expect(esEleccionNueva(fuera)).toBe(false);
    expect(esEleccionNueva(nodo({}))).toBe(false);
    expect(esEleccionNueva(null)).toBe(false);
    expect(esEleccionNueva({})).toBe(false);
  });
});
