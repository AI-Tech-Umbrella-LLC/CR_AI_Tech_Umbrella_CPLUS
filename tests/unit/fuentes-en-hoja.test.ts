/**
 * Ola 2 del doc 24 (aprobada por Memo el 1-ene): las fuentes de ingreso se agregan y se borran en
 * hojas de la v2, con las acciones de siempre; la moneda, la fecha y el activo de una renta van
 * tras «Más datos».
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const leer = (r: string) => readFileSync(r, "utf8");
const hoja = leer("src/app/(mobile)/m/components/v2/fuente-v2.tsx");
const agregar = leer("src/app/(mobile)/m/components/v2/agregar-fuente-v2.tsx");
const form = leer("src/app/(mobile)/m/(app)/ingresos/income-form.tsx");

describe("las fuentes en hoja", () => {
  it("agregar y borrar usan las acciones de siempre", () => {
    expect(agregar).toContain("action={registerIncomeSourceAction}");
    expect(agregar).toContain("allowPassiveStub");
    expect(hoja).toContain("deleteIncomeSourceAction(fuente.id)");
  });

  it("borrar se confirma en la misma hoja y dice que lo recibido queda", () => {
    expect(hoja).toContain("Los movimientos ya recibidos no se borran.");
    expect(hoja).toContain('className="mk-btn mkv-borrar"');
  });

  it("en la hoja, la moneda y la fecha van una sola vez: a la vista sin hoja, tras «Más datos» con ella", () => {
    expect(form.match(/name="currency"/g)).toHaveLength(2);
    expect(form).toContain("{!compacto ? (");
    expect(form).toContain("{compacto && mas ? (");
    expect(form).toContain('className="mkv-mas-datos"');
  });

  it("toda clase de la hoja es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    for (const f of [hoja, agregar]) {
      expect(f).not.toMatch(/className="(?!mkv?-)/);
      expect(f).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
    }
  });
});
