/**
 * Patrimonio · Libertad de `/m` v2: definir el estilo de vida deseado desde su hoja
 * (`lib/estilo-de-vida`), con la misma regla y la misma acción de la pantalla anterior.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  MONEDAS_DEL_ESTILO,
  estiloInicial,
  montoDelEstilo,
} from "../../src/app/(mobile)/m/lib/estilo-de-vida";

describe("el estilo de vida deseado", () => {
  it("precarga el definido con su moneda; sin él, la principal", () => {
    expect(
      estiloInicial({ actual: { amount: 1500.4, currency: "USD" }, monedaPrincipal: "CRC" }),
    ).toEqual({
      monto: "1500",
      moneda: "USD",
    });
    expect(estiloInicial({ actual: null, monedaPrincipal: "CRC" })).toEqual({
      monto: "",
      moneda: "CRC",
    });
  });
  it("entero y mayor a cero, con la regla de Costa Rica", () => {
    expect(montoDelEstilo("1.250.000")).toEqual({ ok: true, monto: 1_250_000 });
    expect(montoDelEstilo("2,6")).toEqual({ ok: true, monto: 3 });
    expect(montoDelEstilo("0")).toEqual({
      ok: false,
      error: "Escribí un monto mensual mayor a 0.",
    });
  });
  it("las monedas son de las que la app acepta", () => {
    const fx = readFileSync("src/lib/fx.ts", "utf8");
    for (const m of MONEDAS_DEL_ESTILO) expect(fx).toContain(`"${m}"`);
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/estilo-de-vida-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/patrimonio-libertad-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/libertad/page.tsx");
  it("guarda con la acción de siempre y la página le pasa el definido", () => {
    expect(hoja).toContain("setDesiredLifestyleAction(r.monto, valores.moneda)");
    expect(marco).toContain("<EstiloDeVidaV2 estilo={estilo} />");
    expect(pagina).toContain("estilo={{ actual, monedaPrincipal }}");
    // La pantalla sigue detrás del bloqueo de Crecimiento.
    expect(pagina.indexOf("tieneCrecimiento()")).toBeLessThan(
      pagina.indexOf("<PatrimonioLibertadV2"),
    );
  });
  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
