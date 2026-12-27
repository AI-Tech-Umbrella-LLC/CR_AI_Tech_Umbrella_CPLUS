/** Horario del mercado de Nueva York, incluidos los dos cambios de hora de 2027. */
import { describe, it, expect } from "vitest";
import {
  enVentanaDeCierre,
  mercadoAbierto,
  MINUTOS_DE_MERCADO,
  MINUTOS_VENTANA_CIERRE,
} from "@/lib/market-data/horario-mercado";

const abierto = (iso: string) => mercadoAbierto(Date.parse(iso));

describe("mercadoAbierto", () => {
  it.each([
    // Invierno (UTC-5): 14:30 a 21:00 UTC.
    ["2027-01-05T14:29:59Z", false],
    ["2027-01-05T14:30:00Z", true],
    ["2027-01-05T20:59:59Z", true],
    ["2027-01-05T21:00:00Z", false],
    // Verano (UTC-4): 13:30 a 20:00 UTC.
    ["2027-07-06T13:29:00Z", false],
    ["2027-07-06T13:30:00Z", true],
    ["2027-07-06T20:00:00Z", false],
  ])("%s → %s", (iso, esperado) => {
    expect(abierto(iso)).toBe(esperado);
  });

  it("cambio de hora de marzo: la apertura pasa de 14:30 a 13:30 UTC", () => {
    expect(abierto("2027-03-12T13:30:00Z")).toBe(false); // viernes, todavía invierno
    expect(abierto("2027-03-15T13:30:00Z")).toBe(true); // lunes, ya verano (cambió el domingo 14)
  });

  it("cambio de hora de noviembre: la apertura vuelve a 14:30 UTC", () => {
    expect(abierto("2027-11-05T13:30:00Z")).toBe(true); // viernes, todavía verano
    expect(abierto("2027-11-08T13:30:00Z")).toBe(false); // lunes, ya invierno (cambió el domingo 7)
  });

  it("sábado y domingo cerrado, también cuando en UTC ya es lunes", () => {
    expect(abierto("2027-01-09T16:00:00Z")).toBe(false);
    expect(abierto("2027-01-10T16:00:00Z")).toBe(false);
    expect(abierto("2027-01-11T01:00:00Z")).toBe(false);
  });

  it("un día hábil tiene 390 minutos de mercado", () => {
    expect(MINUTOS_DE_MERCADO).toBe(390);
  });
});

describe("enVentanaDeCierre: los 20 minutos después del cierre", () => {
  it.each([
    ["15:59", "2027-01-05T20:59:59Z", false],
    ["16:00", "2027-01-05T21:00:00Z", true],
    ["16:19", "2027-01-05T21:19:59Z", true],
    ["16:20", "2027-01-05T21:20:00Z", false],
    ["antes de abrir", "2027-01-05T14:15:00Z", false],
    ["recién abierto", "2027-01-05T14:30:00Z", false],
    ["sábado a las 16:10", "2027-01-09T21:10:00Z", false],
    ["verano, 15:59", "2027-07-06T19:59:59Z", false],
    ["verano, 16:00", "2027-07-06T20:00:00Z", true],
    ["verano, 16:19", "2027-07-06T20:19:59Z", true],
    ["verano, 16:20", "2027-07-06T20:20:00Z", false],
  ])("%s → %s: %s", (_nombre, iso, esperado) => {
    expect(enVentanaDeCierre(Date.parse(iso))).toBe(esperado);
  });

  it("dura 20 minutos y el mercado ya figura cerrado", () => {
    expect(MINUTOS_VENTANA_CIERRE).toBe(20);
    expect(abierto("2027-01-05T21:10:00Z")).toBe(false);
  });
});
