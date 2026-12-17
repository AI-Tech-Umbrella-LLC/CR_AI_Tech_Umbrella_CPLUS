import { describe, expect, it } from "vitest";
import {
  sobrePreviewText,
  sobreTrasGasto,
  type SobreRemaining,
} from "@/modules/financial-base/engine/sobre-remaining-copy";

const fmt = (n: number, c: string) => `${c} ${n.toFixed(0)}`;
const base: SobreRemaining = {
  path: "Hogar › Súper",
  currency: "CRC",
  budget: 100000,
  spent: 60000,
  remaining: 40000,
  hasBudget: true,
};

describe("vista previa del sobre antes de guardar", () => {
  it("descuenta el gasto y dice cuánto quedaría", () => {
    const s = sobreTrasGasto(base, 15000);
    expect(s.spent).toBe(75000);
    expect(s.remaining).toBe(25000);
    expect(sobrePreviewText(s, fmt)).toBe(
      "Hogar › Súper · te quedarían CRC 25000 de CRC 100000 este mes",
    );
  });

  it("si el gasto se pasa del sobre, lo dice en condicional", () => {
    const s = sobreTrasGasto(base, 52000);
    expect(s.remaining).toBe(-12000);
    expect(sobrePreviewText(s, fmt)).toBe(
      "Hogar › Súper · con este gasto te pasarías por CRC 12000",
    );
  });

  it("un gasto en otra moneda agrega la nota de conversión", () => {
    const s = sobreTrasGasto(base, 5100, "USD");
    expect(s.convertidasDesde).toEqual(["USD"]);
    expect(sobrePreviewText(s, fmt)).toContain("(incluye gasto convertido desde USD)");
  });

  it("en la misma moneda no agrega nota ni repite monedas ya listadas", () => {
    expect(sobreTrasGasto(base, 100, "CRC").convertidasDesde).toBeUndefined();
    const ya = { ...base, convertidasDesde: ["USD"] };
    expect(sobreTrasGasto(ya, 100, "USD").convertidasDesde).toEqual(["USD"]);
  });

  it("sobre sin presupuesto: lo dice sin cifras", () => {
    const s = sobreTrasGasto({ ...base, hasBudget: false, budget: 0 }, 1000);
    expect(sobrePreviewText(s, fmt)).toBe("Hogar › Súper · sin presupuesto asignado este mes");
  });

  it("un monto inválido no cambia el sobre, y sin sobre no hay línea", () => {
    expect(sobreTrasGasto(base, Number.NaN).remaining).toBe(40000);
    expect(sobreTrasGasto(base, -5).remaining).toBe(40000);
    expect(sobrePreviewText(null, fmt)).toBeNull();
  });
});
