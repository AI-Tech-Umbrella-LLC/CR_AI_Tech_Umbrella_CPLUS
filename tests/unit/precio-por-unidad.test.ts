import { describe, expect, it } from "vitest";

import { precioPorUnidad } from "@/modules/wealth/engine/precio-por-unidad";

/** El precio de UNA unidad: con centavos, y con más decimales cuando vale menos de uno. */
describe("precioPorUnidad", () => {
  it.each([
    [28.1, "$28,10"],
    [36, "$36,00"],
    [1, "$1,00"],
    [64_376.5, "$64.376,50"],
    // Por debajo de 1: al menos tres cifras significativas, sin ceros de relleno.
    [0.15, "$0,15"],
    [0.5, "$0,50"],
    [0.1495, "$0,1495"],
    [0.0462, "$0,0462"],
    [0.0169, "$0,0169"],
    [0.001234, "$0,001234"],
    [0.00002, "$0,00002"],
    [0.0000123, "$0,0000123"],
    // El redondeo no deja «0,9999…» ni «1,0000».
    [0.99999, "$1,00"],
    // Tope de 8 decimales, los mismos que guarda la tabla de precios.
    [0.0000000123, "$0,00000001"],
    [0, "$0,00"],
  ])("%s se lee %s", (precio, texto) => {
    expect(precioPorUnidad(precio, "USD")).toBe(texto);
  });

  it("respeta la moneda", () => {
    expect(precioPorUnidad(12_500, "CRC")).toBe("₡12.500,00");
    expect(precioPorUnidad(0.0169, "EUR")).toBe("€0,0169");
  });
});
