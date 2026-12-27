/**
 * Hasta cuándo sirve un precio guardado para valorar (`vigencia.ts`). Diciembre de 2026: el viernes
 * 18 cierra a las 21:00 UTC (16:00 en Nueva York, horario de invierno).
 */
import { describe, it, expect } from "vitest";
import { precioGuardadoVigente, ultimoCierre } from "@/lib/market-data/vigencia";
import { claveCache, pickFreshCachePrice } from "@/modules/wealth/services/portfolio-service";

const t = (iso: string) => Date.parse(iso);
const cierre = (iso: string) => new Date(ultimoCierre(t(iso))).toISOString();
const vale = (tipo: "stock" | "etf" | "crypto", precio: string, ahora: string) =>
  precioGuardadoVigente(tipo, precio, t(ahora));

describe("ultimoCierre", () => {
  it.each([
    ["en plena sesión → el del día anterior", "2026-12-16T18:00:00Z", "2026-12-15T21:00:00.000Z"],
    ["justo al cierre → el de ese momento", "2026-12-16T21:00:00Z", "2026-12-16T21:00:00.000Z"],
    ["domingo → el del viernes", "2026-12-20T18:00:00Z", "2026-12-18T21:00:00.000Z"],
    ["lunes antes de cerrar → el del viernes", "2026-12-21T20:59:00Z", "2026-12-18T21:00:00.000Z"],
    ["horario de verano → 20:00 UTC", "2026-07-15T23:00:00Z", "2026-07-15T20:00:00.000Z"],
    // Ya es jueves en UTC, pero en Nueva York todavía es miércoles por la noche.
    [
      "medianoche UTC → el del día en Nueva York",
      "2026-12-17T02:00:00Z",
      "2026-12-16T21:00:00.000Z",
    ],
    ["lunes tras el cambio de hora", "2026-11-02T12:00:00Z", "2026-10-30T20:00:00.000Z"],
  ])("%s", (_nombre, ahora, esperado) => {
    expect(cierre(ahora)).toBe(esperado);
  });
});

describe("precioGuardadoVigente", () => {
  it.each(["stock", "etf"] as const)("%s: el cierre del viernes vale el domingo", (tipo) => {
    expect(vale(tipo, "2026-12-18T21:17:00Z", "2026-12-20T18:00:00Z")).toBe(true);
    expect(vale(tipo, "2026-12-18T21:17:00Z", "2026-12-21T20:00:00Z")).toBe(true);
  });

  it("deja de valer cuando cierra el lunes", () => {
    expect(vale("stock", "2026-12-18T21:17:00Z", "2026-12-21T21:01:00Z")).toBe(false);
  });

  it("un precio del viernes ANTES del cierre no es el cierre: el domingo no vale", () => {
    expect(vale("stock", "2026-12-18T16:00:00Z", "2026-12-20T18:00:00Z")).toBe(false);
  });

  it("un precio del martes no sirve el jueves", () => {
    expect(vale("stock", "2026-12-15T21:17:00Z", "2026-12-17T15:00:00Z")).toBe(false);
  });

  it("cripto sigue en 24 h, también el fin de semana", () => {
    expect(vale("crypto", "2026-12-19T19:00:00Z", "2026-12-20T18:00:00Z")).toBe(true);
    expect(vale("crypto", "2026-12-18T21:17:00Z", "2026-12-20T18:00:00Z")).toBe(false);
  });

  it("fecha ilegible → no vale", () => {
    expect(vale("etf", "ayer", "2026-12-20T18:00:00Z")).toBe(false);
  });
});

describe("respaldo de portafolio: la misma regla", () => {
  it("domingo: el viernes sirve para la acción y el ETF, no para la cripto; cada tipo, su fila", () => {
    const fila = (symbol: string, asset_type: string, price: number) => ({
      symbol,
      asset_type,
      price,
      currency: "USD",
      fetched_at: "2026-12-18T21:17:00Z",
    });
    const m = pickFreshCachePrice(
      [fila("AAA", "stock", 100), fila("AAA", "etf", 25), fila("AAA", "crypto", 3)],
      t("2026-12-20T18:00:00Z"),
      24 * 3600_000,
    );
    expect(m.get(claveCache("AAA", "stock"))?.price).toBe(100);
    expect(m.get(claveCache("AAA", "etf"))?.price).toBe(25);
    expect(m.has(claveCache("AAA", "crypto"))).toBe(false);
  });
});
