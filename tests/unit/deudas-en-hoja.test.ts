/**
 * Ola 2 del doc 24 (aprobada por Memo el 1-ene): las deudas se agregan, se editan y se borran en
 * hojas de la v2, con las acciones de siempre; la edición arrastra los campos que el teléfono no
 * edita, porque `debtColumns` borra lo que se omite.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { valoresDeDeuda } from "@/app/(mobile)/m/lib/deuda-editable";
import type { Debt } from "@/modules/control";

const leer = (r: string) => readFileSync(r, "utf8");
const hoja = leer("src/app/(mobile)/m/components/v2/deuda-v2.tsx");
const agregar = leer("src/app/(mobile)/m/components/v2/agregar-deuda-v2.tsx");
const form = leer("src/app/(mobile)/m/(app)/deudas/debt-form.tsx");
const manager = leer("src/app/(mobile)/m/(app)/deudas/debt-manager.tsx");

describe("las deudas en hoja", () => {
  it("agregar, editar y borrar usan las acciones de siempre", () => {
    expect(agregar).toContain("action={addDebtAction}");
    expect(hoja).toContain("editDebtAction(deuda.id, v)");
    expect(hoja).toContain("removeDebtAction(deuda.id)");
  });

  it("la hoja pide lo indispensable y el resto va tras «Más datos»", () => {
    expect(agregar).toContain("compacto");
    expect(form).toContain('className="mkv-mas-datos"');
    expect(form).toContain("aria-expanded={mas}");
  });

  it("borrar se confirma en la misma hoja", () => {
    expect(hoja).toContain('modo === "borrar"');
    expect(hoja).toContain('className="mk-btn mkv-borrar"');
  });

  it("la pantalla de siempre y la v2 precargan igual: una sola función", () => {
    expect(manager).toContain("initial={valoresDeDeuda(editing)}");
    expect(manager).not.toMatch(/function toValues\(/);
  });

  it("la edición arrastra los campos avanzados; null pasa a undefined", () => {
    const v = valoresDeDeuda({
      name: "Tarjeta",
      debtType: null,
      bank: "BAC",
      balance: 850_000,
      originalAmount: null,
      currentPayment: 95_000,
      minPayment: 40_000,
      apr: 24.9,
      termMonths: null,
      currency: "CRC",
      rateType: "variable",
      rateIndex: "tbp",
      rateSpread: 6,
      notes: "nota",
    } as unknown as Debt);
    expect(v).toMatchObject({
      name: "Tarjeta",
      bank: "BAC",
      rateIndex: "tbp",
      rateSpread: 6,
      notes: "nota",
    });
    expect(v.debtType).toBeUndefined();
    expect(v.termMonths).toBeUndefined();
  });
});
