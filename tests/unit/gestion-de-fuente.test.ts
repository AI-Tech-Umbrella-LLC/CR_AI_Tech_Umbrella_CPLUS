/**
 * Flujo · Ingresos de `/m` v2: anotar lo recibido de una fuente y corregirla desde su renglón
 * (`lib/gestion-de-fuente`). Lo que hay que demostrar: que todo va en la moneda de la fuente y que
 * corregirla viaja con la fuente entera (no le mueve el calendario).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  cambiosIniciales,
  cargaDeLaFuente,
  cargaDeLoRecibido,
  fuenteCambio,
  recibidoSugerido,
} from "../../src/app/(mobile)/m/lib/gestion-de-fuente";

const HOY = "2026-12-24";
const SALARIO = {
  id: "b1",
  name: "Salario",
  amount: 950_000,
  currency: "CRC",
  periodYear: 2026,
  periodMonth: 12,
  incomeType: "activo" as const,
  recurrent: true,
  frequency: "quincenal",
  nextDate: "2027-01-15",
  categoryId: "cat",
  recibido: 475_000,
};

describe("lo recibido", () => {
  it("sugiere lo que falta de lo esperado", () => {
    expect(recibidoSugerido(SALARIO)).toBe("475000");
    expect(recibidoSugerido({ ...SALARIO, recibido: 1_000_000 })).toBe("");
  });
  it("va a la línea de la fuente, con su fecha", () => {
    expect(cargaDeLoRecibido(SALARIO, "475.000", "2026-12-15", HOY)).toEqual({
      ok: true,
      carga: { budgetItemId: "b1", amount: 475_000, date: "2026-12-15" },
    });
  });
  it("no acepta cero ni fechas futuras", () => {
    expect(cargaDeLoRecibido(SALARIO, "0", HOY, HOY).ok).toBe(false);
    expect(cargaDeLoRecibido(SALARIO, "10", "2026-12-31", HOY)).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
  });
});

describe("corregir la fuente", () => {
  it("viaja con la fuente entera: tipo, recurrencia, frecuencia, ancla y subcategoría", () => {
    expect(cargaDeLaFuente(SALARIO, { nombre: "Salario BN", esperado: "1.000.000" })).toEqual({
      ok: true,
      carga: {
        name: "Salario BN",
        amount: 1_000_000,
        currency: "CRC",
        occurredOn: "2026-12-01",
        incomeType: "activo",
        recurrent: true,
        frequency: "quincenal",
        nextDate: "2027-01-15",
        categoryId: "cat",
      },
    });
  });
  it("pide nombre y un monto legible", () => {
    expect(cargaDeLaFuente(SALARIO, { nombre: " ", esperado: "1" }).ok).toBe(false);
    expect(cargaDeLaFuente(SALARIO, { nombre: "x", esperado: "abc" }).ok).toBe(false);
  });
  it("sin cambios no hay nada que guardar", () => {
    const base = cambiosIniciales(SALARIO);
    expect(fuenteCambio(SALARIO, base)).toBe(false);
    expect(fuenteCambio(SALARIO, { ...base, esperado: "950.000" })).toBe(false);
    expect(fuenteCambio(SALARIO, { ...base, esperado: "960000" })).toBe(true);
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/fuente-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/flujo-ingresos-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/ingresos/page.tsx");

  it("usa las acciones de siempre; solo el mes en curso y una línea por fuente", () => {
    expect(hoja).toContain("sinRepetir(receivePartialIncomeAction, r.carga)");
    expect(hoja).toContain("updateIncomeSourceAction(fuente.id, r.carga)");
    expect(pagina).toContain("editables={enCurso ? fuentesEditables(view) : undefined}");
    expect(pagina).toContain("if (lineas.length !== 1) continue;");
    expect(pagina).toContain("claveDeFuente(b)");
    expect(marco).toContain("<FuenteV2 key={f.clave} fuente={editable} hoyISO={hoyISO}>");
  });
  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
