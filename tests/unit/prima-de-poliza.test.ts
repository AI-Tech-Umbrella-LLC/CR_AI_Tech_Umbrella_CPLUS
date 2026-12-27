/**
 * Patrimonio · Protección de `/m` v2: anotar la prima de una póliza desde la ficha de su riesgo
 * (`lib/prima-de-poliza`). La misma regla del formulario de siempre, en la moneda de la póliza.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { nombreDePoliza } from "../../src/app/(mobile)/m/lib/etiqueta-de-poliza";
import { riesgoDelTipo } from "../../src/app/(mobile)/m/lib/patrimonio-proteccion-v2";
import { cargaDeLaPrima, primaInicial } from "../../src/app/(mobile)/m/lib/prima-de-poliza";

const HOY = "2026-12-24";
const P = { id: "p1", nombre: "Gastos médicos mayores · INS", moneda: "USD", prima: 85.5 };

describe("la prima de una póliza", () => {
  it("precarga la prima guardada, con coma decimal", () => {
    expect(primaInicial(P)).toBe("85,5");
    expect(primaInicial({ ...P, prima: 0 })).toBe("");
  });

  it("va en la moneda de la póliza, con su nombre para la transacción vinculada", () => {
    expect(cargaDeLaPrima(P, "90", "2026-12-20", HOY)).toEqual({
      ok: true,
      carga: {
        policyId: "p1",
        amount: 90,
        currency: "USD",
        paymentDate: "2026-12-20",
        policyName: "Gastos médicos mayores · INS",
      },
    });
  });

  it("no guarda montos vacíos ni fechas futuras", () => {
    expect(cargaDeLaPrima(P, "", HOY, HOY)).toEqual({
      ok: false,
      error: "Escribí el monto de la prima.",
    });
    expect(cargaDeLaPrima(P, "10", "2026-12-25", HOY)).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
  });
});

describe("qué riesgo cubre cada póliza, y cómo se llama", () => {
  it("los tipos van al riesgo del mockup; los que no son de ninguno, a ninguno", () => {
    expect(riesgoDelTipo("vida")).toBe("vida");
    expect(riesgoDelTipo("gastos_mayores")).toBe("salud");
    expect(riesgoDelTipo("incapacidad")).toBe("ingresos");
    expect(riesgoDelTipo("empresarial")).toBeNull();
  });
  it("el nombre es el de la pantalla anterior, con la aseguradora si la hay", () => {
    expect(nombreDePoliza("vida", "INS")).toBe("Protección de vida · INS");
    expect(nombreDePoliza("raro", null)).toBe("Cobertura");
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/ficha-con-polizas-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/patrimonio-proteccion-v2.tsx");
  const anterior = leer("src/app/(mobile)/m/(app)/proteccion/proteccion-manager.tsx");

  it("registra con la acción de siempre; la etiqueta es una sola para las dos pantallas", () => {
    expect(hoja).toContain("sinRepetir(payPolicyPremiumAction, r.carga)");
    expect(marco).toContain("<FichaConPolizasV2");
    expect(anterior).toContain('import { POLICY_LABEL } from "../../lib/etiqueta-de-poliza";');
    expect(anterior).not.toContain("const POLICY_LABEL");
  });

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
