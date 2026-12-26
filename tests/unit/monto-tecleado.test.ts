/**
 * Casos dorados del monto tecleado (F-2). Un campo de la app nunca lee una palabra como otro
 * número: o la entiende («mil», «millones») o dice qué falta.
 */
import { describe, expect, it } from "vitest";

import { leerMontoTecleado, MENSAJES } from "@/lib/monto-tecleado";
import { parseMonto } from "@/lib/parse-monto";

describe("leerMontoTecleado", () => {
  it.each([
    ["2 mil", 2_000],
    ["2mil", 2_000],
    ["2 MIL", 2_000],
    ["1,5 millones", 1_500_000],
    ["1 millón", 1_000_000],
    ["1,1 millones", 1_100_000],
    ["₡1.250", 1_250],
    ["1.250.000", 1_250_000],
    ["₡ 38.000", 38_000],
    ["CRC 925000", 925_000],
    ["505000", 505_000],
    ["0", 0],
  ])("«%s» en colones es %d", (texto, esperado) => {
    expect(leerMontoTecleado(texto)).toEqual({ valor: esperado });
  });

  it.each([
    ["$19,99", 19.99],
    ["US$ 1.250,50", 1_250.5],
    ["USD 1,5 mil", 1_500],
  ])("«%s» en dólares es %d", (texto, esperado) => {
    expect(leerMontoTecleado(texto, { decimales: 2 })).toEqual({ valor: esperado });
  });

  it("el campo vacío no es cero: no devuelve valor ni error", () => {
    expect(leerMontoTecleado("")).toEqual({});
    expect(leerMontoTecleado("   ")).toEqual({});
  });

  it.each(["dos mil", "2 mil 500", "2 lucas", "abc", "mil", "2 k", "₡"])(
    "«%s» es un error con nombre, nunca un número a medias",
    (texto) => {
      expect(leerMontoTecleado(texto)).toEqual({ error: MENSAJES.palabras });
    },
  );

  it("F-2: lo que parseMonto leía como 2, acá es 2.000", () => {
    expect(parseMonto("2 mil")).toBe(2); // el lector compartido NO cambia (bancos y CSV)
    expect(leerMontoTecleado("2 mil").valor).toBe(2_000);
  });

  it("los colones no llevan céntimos y no se redondean en silencio", () => {
    expect(leerMontoTecleado("1.250,50")).toEqual({ error: MENSAJES.decimales(0) });
    expect(leerMontoTecleado("19,999", { decimales: 2 })).toEqual({ valor: 19_999 });
    expect(leerMontoTecleado("19,995", { decimales: 2 })).toEqual({ valor: 19_995 });
    expect(leerMontoTecleado("0,125", { decimales: 2 })).toEqual({ error: MENSAJES.decimales(2) });
  });

  it("negativos solo donde el campo los admite", () => {
    expect(leerMontoTecleado("-5.000")).toEqual({ error: MENSAJES.negativo });
    expect(leerMontoTecleado("-5.000", { permitirNegativo: true })).toEqual({ valor: -5_000 });
  });

  it("un monto fuera de escala es un error, no un saldo", () => {
    expect(leerMontoTecleado("9.999.999.999.999")).toEqual({ error: MENSAJES.maximo });
    expect(leerMontoTecleado("5 millones", { maximo: 1_000_000 })).toEqual({
      error: MENSAJES.maximo,
    });
  });
});
