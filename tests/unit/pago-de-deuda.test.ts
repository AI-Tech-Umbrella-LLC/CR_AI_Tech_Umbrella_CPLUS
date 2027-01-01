/**
 * Planes · Deudas de `/m` v2: anotarle un pago a una deuda desde su hoja (`lib/pago-de-deuda`).
 * Las mismas reglas del formulario de siempre, en la moneda propia de la deuda.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { cargaDelPago, pagoInicial } from "../../src/app/(mobile)/m/lib/pago-de-deuda";

const HOY = "2026-12-24";
const D = { id: "d1", nombre: "Tarjeta", moneda: "USD", cuota: 120.5 };

describe("el pago de una deuda", () => {
  it("arranca con la cuota sugerida, hoy, como cuota", () => {
    expect(pagoInicial(D, HOY)).toEqual({
      tipo: "ordinario",
      monto: "120,5",
      extra: "",
      modo: "tiempo",
      fecha: HOY,
    });
    expect(pagoInicial({ ...D, cuota: 0 }, HOY).monto).toBe("");
  });

  it("la cuota viaja en la moneda de la deuda, sin extra", () => {
    expect(cargaDelPago(D, pagoInicial(D, HOY), HOY)).toEqual({
      ok: true,
      carga: {
        debtId: "d1",
        paymentDate: HOY,
        amount: 120.5,
        extraAmount: 0,
        kind: "ordinario",
        currency: "USD",
      },
    });
  });

  it("con extra a capital lleva qué reduce", () => {
    const r = cargaDelPago(D, { ...pagoInicial(D, HOY), extra: "50", modo: "cuota" }, HOY);
    expect(r.ok && r.carga).toMatchObject({ extraAmount: 50, extraMode: "cuota" });
  });

  it("un abono a capital no lleva extra aunque se haya escrito", () => {
    const r = cargaDelPago(
      D,
      { ...pagoInicial(D, HOY), tipo: "extraordinario", monto: "1.000", extra: "50" },
      HOY,
    );
    expect(r.ok && r.carga).toEqual({
      debtId: "d1",
      paymentDate: HOY,
      amount: 1000,
      extraAmount: 0,
      kind: "extraordinario",
      currency: "USD",
    });
  });

  it("no guarda montos vacíos, extras ilegibles ni fechas futuras", () => {
    const p = pagoInicial(D, HOY);
    expect(cargaDelPago(D, { ...p, monto: "" }, HOY)).toEqual({
      ok: false,
      error: "Escribí el monto de la cuota.",
    });
    expect(cargaDelPago(D, { ...p, extra: "x" }, HOY).ok).toBe(false);
    expect(cargaDelPago(D, { ...p, fecha: "2026-12-25" }, HOY)).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/deuda-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/planes-deudas-v2.tsx");
  const datos = leer("src/app/(mobile)/m/lib/planes-deudas-datos.ts");

  it("registra con la acción de siempre; los montos salen de la fila guardada", () => {
    expect(hoja).toContain("sinRepetir(reportPaymentAction, r.carga)");
    expect(datos).toContain("resumen.raw.map(");
    expect(datos).toContain("cuota: cuotaPrecargada(d).amount");
    expect(marco).toMatch(/<DeudaV2\s+key=\{d\.id\}\s+fila=\{d\}\s+deuda=\{pagables\[d\.id\]!\}/);
    expect(marco).toContain("editable={editables?.[d.id]}");
    expect(marco).toContain("<AgregarDeudaV2 />");
  });

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
