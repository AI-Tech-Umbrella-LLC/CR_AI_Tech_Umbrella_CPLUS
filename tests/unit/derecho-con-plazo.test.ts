/**
 * Derechos de plan con aviso y plazo (M6 · paso 16 · PR 6; doc 22, H-8). Memo decidió el 30-dic:
 * a quien hoy usa algo que su plan no incluye se le avisa y se le dan 30 días; después, el candado
 * con el plan que lo incluye. Nadie que lo tenga en su plan nota nada.
 */
import { describe, expect, it } from "vitest";

import { can, PLAN_FEATURES, type Plan } from "@/lib/plan";
import { FIN_DEL_PLAZO, accesoConPlazo, planQueLoIncluye } from "@/lib/planes/derecho-con-plazo";

const ANTES = "2027-01-15";
const DESPUES = "2027-02-01";

describe("accesoConPlazo", () => {
  it("con el derecho en el plan, nada cambia, antes y después del plazo", () => {
    for (const plan of Object.keys(PLAN_FEATURES) as Plan[]) {
      for (const f of ["receipt_scanner", "insurance_review"] as const) {
        if (!can(plan, f)) continue;
        expect(accesoConPlazo(plan, f, ANTES, true)).toEqual({ tipo: "incluido" });
        expect(accesoConPlazo(plan, f, DESPUES, true)).toEqual({ tipo: "incluido" });
      }
    }
  });

  it("sin el derecho: aviso con el plan que lo incluye hasta el fin del plazo", () => {
    const a = accesoConPlazo("ess", "insurance_review", ANTES, true);
    expect(a).toEqual({
      tipo: "plazo",
      aviso:
        "Leer tus pólizas con la cámara es parte del plan Pro. Lo podés seguir usando hasta el 1 de febrero.",
    });
  });

  it("desde el fin del plazo, el candado dice qué plan lo incluye", () => {
    expect(accesoConPlazo("ess", "insurance_review", FIN_DEL_PLAZO, true)).toEqual({
      tipo: "no",
      mensaje: "Leer tus pólizas con la cámara es parte del plan Pro.",
    });
    expect(accesoConPlazo("esencial", "receipt_scanner", DESPUES, false)).toEqual({
      tipo: "no",
      mensaje: "Escanear recibos es parte del plan Pro+.",
    });
  });

  it("sin plan no hay plazo: el muro ya reemplaza la app", () => {
    expect(accesoConPlazo("ninguno", "receipt_scanner", ANTES, true).tipo).toBe("no");
  });

  it("el plan que lo incluye es el más barato a la venta con ese derecho", () => {
    expect(planQueLoIncluye("receipt_scanner", true)).toBe("ess");
    expect(planQueLoIncluye("insurance_review", true)).toBe("progrupo");
    expect(planQueLoIncluye("receipt_scanner", false)).toBe("pro");
  });
});
