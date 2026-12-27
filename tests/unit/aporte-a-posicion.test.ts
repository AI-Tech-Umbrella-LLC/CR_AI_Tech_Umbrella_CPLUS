/**
 * Patrimonio · Inversiones de `/m` v2: aportarle a una posición desde su renglón
 * (`lib/aporte-a-posicion`). La misma regla del formulario de siempre, en la moneda de la posición.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  aporteInicial,
  cargaDelAporteAPosicion,
} from "../../src/app/(mobile)/m/lib/aporte-a-posicion";

const HOY = "2026-12-24";
const ETF = { id: "h1", nombre: "VOO", moneda: "USD", cotizada: true, costoPromedio: 512.25 };
const CDP = { id: "h2", nombre: "CDP BN", moneda: "CRC", cotizada: false, costoPromedio: 0 };

describe("aportar a una posición", () => {
  it("una cotizada precarga su costo promedio como precio", () => {
    expect(aporteInicial(ETF, HOY)).toEqual({ monto: "", precio: "512,25", fecha: HOY });
    expect(aporteInicial(CDP, HOY).precio).toBe("");
  });

  it("una cotizada lleva el precio por unidad, en la moneda de la posición", () => {
    expect(
      cargaDelAporteAPosicion(ETF, { monto: "1.000", precio: "520,5", fecha: HOY }, HOY),
    ).toEqual({
      ok: true,
      carga: { holdingId: "h1", amount: 1000, unitPrice: 520.5, currency: "USD", occurredOn: HOY },
    });
  });

  it("una cripto conserva los decimales del precio", () => {
    const r = cargaDelAporteAPosicion(ETF, { monto: "50", precio: "0,000123", fecha: HOY }, HOY);
    expect(r.ok && r.carga.unitPrice).toBe(0.000123);
  });

  it("una no cotizada va sin precio", () => {
    expect(cargaDelAporteAPosicion(CDP, { monto: "250000", precio: "9", fecha: HOY }, HOY)).toEqual(
      {
        ok: true,
        carga: { holdingId: "h2", amount: 250000, currency: "CRC", occurredOn: HOY },
      },
    );
  });

  it("pide importe, precio en una cotizada, y no acepta fechas futuras", () => {
    expect(cargaDelAporteAPosicion(ETF, { monto: "", precio: "1", fecha: HOY }, HOY)).toEqual({
      ok: false,
      error: "Escribí el importe aportado.",
    });
    expect(cargaDelAporteAPosicion(ETF, { monto: "10", precio: "", fecha: HOY }, HOY)).toEqual({
      ok: false,
      error: "Escribí el precio por unidad.",
    });
    expect(
      cargaDelAporteAPosicion(CDP, { monto: "10", precio: "", fecha: "2027-01-01" }, HOY),
    ).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/posicion-tocable-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/patrimonio-inversiones-v2.tsx");
  const datos = leer("src/app/(mobile)/m/lib/patrimonio-inversiones-datos.ts");

  it("aporta con la acción de siempre; las monedas salen de las filas guardadas", () => {
    expect(hoja).toContain("sinRepetir(contributeToHoldingAction, r.carga)");
    expect(datos).toContain("reporte.holdings.map(");
    expect(datos).toContain("moneda: h.currency");
    expect(datos).toContain("cotizada: isQuotedType(h.assetType)");
    expect(marco).toContain("<PosicionTocableV2");
    expect(marco).toContain("Administrar inversiones");
  });

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
