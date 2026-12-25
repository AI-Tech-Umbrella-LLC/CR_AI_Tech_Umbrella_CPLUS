/**
 * La fecha de un recibo se lee como en Costa Rica: día/mes/año. Lo que hay que demostrar es que el
 * orden lo decide el texto impreso y no la conversión del modelo, que con «05/12/2026» puede
 * devolver el 12 de mayo sin que nada lo delate.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { fechaDeRecibo, fechaImpresa, hoyParaRecibo } from "@/lib/ai/receipt-date";

const HOY = "2026-12-25";

describe("fechaImpresa", () => {
  it.each([
    ["05/12/2026", "2026-12-05"],
    ["21/12/2026", "2026-12-21"],
    ["5-12-26", "2026-12-05"],
    ["05.12.2026", "2026-12-05"],
    ["03/04/2026 14:22:10", "2026-04-03"],
    ["Fecha: 11/10/2026 Caja 4", "2026-10-11"],
    ["2026-12-05", "2026-12-05"],
    ["2026/12/05 09:00", "2026-12-05"],
  ])("«%s» es %s", (texto, iso) => {
    expect(fechaImpresa(texto, HOY)).toBe(iso);
  });

  it("si día/mes no puede ser, es un recibo de Estados Unidos: mes/día", () => {
    expect(fechaImpresa("12/21/2026", HOY)).toBe("2026-12-21");
  });

  it("si día/mes todavía no llegó y mes/día sí, es mes/día: un recibo no es del futuro", () => {
    expect(fechaImpresa("01/02/2027", "2027-01-15")).toBe("2027-01-02");
  });

  it("si los dos órdenes son futuros se respeta día/mes, y la tarjeta avisa", () => {
    expect(fechaImpresa("05/06/2030", HOY)).toBe("2030-06-05");
  });

  it("sin una fecha en números no inventa nada", () => {
    for (const t of ["", null, undefined, "5 dic 2026", "Factura 0012345", "45/45/2026"])
      expect(fechaImpresa(t, HOY)).toBeNull();
  });
});

describe("fechaDeRecibo", () => {
  it("manda la impresa aunque el modelo la haya dado vuelta", () => {
    expect(fechaDeRecibo({ date: "2026-05-12", dateText: "05/12/2026" }, HOY)).toBe("2026-12-05");
  });

  it("con el mes en letras, o sin texto, vale la que convirtió el modelo", () => {
    expect(fechaDeRecibo({ date: "2026-12-05", dateText: "5 dic 2026" }, HOY)).toBe("2026-12-05");
    expect(fechaDeRecibo({ date: "2026-12-05" }, HOY)).toBe("2026-12-05");
    expect(fechaDeRecibo({ date: null, dateText: null }, HOY)).toBeNull();
  });

  it("hoy es el de Costa Rica, no el de UTC", () => {
    expect(hoyParaRecibo(new Date("2026-12-26T03:00:00Z"))).toBe("2026-12-25");
  });

  it("los dos lectores de recibos piden el texto impreso y lo usan", () => {
    for (const p of [
      "src/lib/ai/orchestrator.ts",
      "src/modules/financial-base/services/receipt-service.ts",
    ]) {
      const fuente = readFileSync(p, "utf8");
      expect(fuente).toContain('"dateText": string|null');
      expect(fuente).toContain("INSTRUCCION_FECHA_RECIBO}");
      expect(fuente).toMatch(/fechaDeRecibo\(\w+, hoyParaRecibo\(\)\)/);
    }
  });
});
