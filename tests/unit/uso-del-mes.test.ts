/** El uso del mes se dice en porcentaje, con las consultas del plan en el «?». Nunca en tokens. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { ayudaDelUso, fraccionUsada, porcentajeUsado } from "@/lib/planes/uso-del-mes";

describe("porcentajeUsado", () => {
  it.each([
    [0, 2_000_000, "0 %"],
    [1_500, 2_000_000, "Menos de 1 %"],
    [740_000, 2_000_000, "37 %"],
    [1_999_999, 2_000_000, "99 %"],
    [2_000_000, 2_000_000, "100 %"],
    [3_000_000, 2_000_000, "100 %"],
    [0, 0, "0 %"],
  ])("%d de %d → %s", (usado, tope, dice) => {
    expect(porcentajeUsado(usado, tope)).toBe(dice);
  });

  it("la barra va de 0 a 1", () => {
    expect(fraccionUsada(5, 0)).toBe(0);
    expect(fraccionUsada(5, 4)).toBe(1);
  });
});

describe("ayudaDelUso", () => {
  it("dice las consultas del plan; sin plan no dice nada", () => {
    expect(ayudaDelUso("essplus")).toContain("unas 120 consultas al mes");
    expect(ayudaDelUso("ninguno")).toBeNull();
  });
});

it("las pantallas de la cuenta no muestran tokens", () => {
  for (const f of [
    "src/app/(mobile)/m/(app)/perfil/page.tsx",
    "src/app/(dashboard)/configuracion/page.tsx",
  ])
    expect(readFileSync(f, "utf8")).not.toMatch(/\} tokens|Uso de IA este mes/);
});
