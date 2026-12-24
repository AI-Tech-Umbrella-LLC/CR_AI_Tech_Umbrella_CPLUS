/**
 * Patrimonio · Resumen de `/m` v2: actualizar el valor de un activo anotado a mano desde «De qué
 * está hecho» (`lib/valor-de-activo`). Lo que hay que demostrar: que viaja la fila entera (cambiar
 * el valor no cambia nada más) y en la moneda propia del activo.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { cargaDelValor, valorInicial } from "../../src/app/(mobile)/m/lib/valor-de-activo";

const CARRO = {
  id: "a1",
  name: "Volvo XC60",
  assetClass: "uso_personal" as const,
  value: 7_500_000.5,
  currency: "CRC",
  generatesIncome: false,
  liquidity: "baja" as const,
};

describe("el valor de un activo", () => {
  it("arranca con el valor guardado, con coma decimal", () => {
    expect(valorInicial(CARRO)).toBe("7500000,5");
  });

  it("manda la fila entera con el valor nuevo", () => {
    expect(cargaDelValor(CARRO, "7.200.000")).toEqual({
      ok: true,
      carga: {
        name: "Volvo XC60",
        assetClass: "uso_personal",
        value: 7_200_000,
        currency: "CRC",
        generatesIncome: false,
        liquidity: "baja",
      },
    });
  });

  it("cero vale (un activo que ya no vale nada); ilegible o igual, no", () => {
    expect(cargaDelValor(CARRO, "0").ok).toBe(true);
    expect(cargaDelValor(CARRO, "abc")).toEqual({ ok: false, error: "Escribí el valor de hoy." });
    expect(cargaDelValor(CARRO, "7500000,5")).toEqual({
      ok: false,
      error: "Es el mismo valor de ahora.",
    });
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/clase-de-activos-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/patrimonio-resumen-v2.tsx");
  const datos = leer("src/app/(mobile)/m/lib/patrimonio-resumen-datos.ts");

  it("guarda con la acción de siempre; los activos son los anotados, en su moneda", () => {
    expect(hoja).toContain("editAssetAction(activo.id, r.carga)");
    expect(datos).toContain("for (const a of resumen.assets)");
    expect(datos).toContain("ASSET_LABEL[a.assetClass]");
    expect(marco).toContain("<ClaseDeActivosV2");
    expect(marco).toContain("Administrar patrimonio");
  });

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
