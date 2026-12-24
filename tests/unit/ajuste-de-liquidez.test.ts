/**
 * Flujo · Resumen de `/m` v2: fijar o ajustar la liquidez desde su hoja (`lib/ajuste-de-liquidez`),
 * con las mismas acciones y reglas de la pantalla anterior.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  MONEDAS_DEL_SALDO,
  montoDelSaldo,
  saldoInicialDeLaHoja,
} from "../../src/app/(mobile)/m/lib/ajuste-de-liquidez";

describe("el saldo de la liquidez", () => {
  it("con saldo inicial precarga el de hoy; sin él, nada", () => {
    expect(saldoInicialDeLaHoja({ saldo: 1240500.5, moneda: "CRC", conSaldoInicial: true })).toBe(
      "1240500,5",
    );
    expect(saldoInicialDeLaHoja({ saldo: 0, moneda: "CRC", conSaldoInicial: false })).toBe("");
  });
  it("lee el monto con la regla de Costa Rica; cero vale, negativo no", () => {
    expect(montoDelSaldo("1.240.500")).toEqual({ ok: true, monto: 1240500 });
    expect(montoDelSaldo("0")).toEqual({ ok: true, monto: 0 });
    expect(montoDelSaldo("-5")).toEqual({ ok: false, error: "El saldo no puede ser negativo." });
    expect(montoDelSaldo("")).toEqual({ ok: false, error: "Escribí cuánto tenés hoy." });
  });
  it("las monedas del saldo inicial son de las que la app acepta", () => {
    const fx = readFileSync("src/lib/fx.ts", "utf8");
    for (const m of MONEDAS_DEL_SALDO) expect(fx).toContain(`"${m}"`);
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/ajustar-liquidez-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/flujo-resumen-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/mi-base-financiera/page.tsx");
  it("fija con setOpeningBalanceAction (con moneda) y ajusta con reconcileBalanceAction", () => {
    expect(hoja).toContain("setOpeningBalanceAction(r.monto, moneda)");
    expect(hoja).toContain("reconcileBalanceAction(r.monto)");
    expect(marco).toContain("<AjustarLiquidezV2 liquidez={liquidez} />");
    expect(pagina).toContain("conSaldoInicial: view.liquidity.hasOpening");
  });
  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
