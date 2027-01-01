/**
 * Planes · Metas de `/m` v2: aportar, retirar y corregir una meta desde su hoja
 * (`lib/gestion-de-meta`). Lo que hay que demostrar: que todo va en la moneda de la meta, que
 * corregir el nombre no borra lo demás de la fila y que no se guardan fechas futuras ni retiros
 * de más.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  cambiosIniciales,
  cargaDeLaEdicionDeMeta,
  cargaDelAporte,
  cargaDelRetiro,
  metaCambio,
  type MetaGestionable,
} from "../../src/app/(mobile)/m/lib/gestion-de-meta";

const HOY = "2026-12-24";
const META: MetaGestionable = {
  id: "g1",
  name: "Fondo de viaje",
  goalType: "viaje",
  kind: "meta",
  targetAmount: 250_000,
  currentAmount: 120_000,
  monthlyContribution: 20_000,
  currency: "USD",
  targetDate: "2027-06-30",
  priority: "alta",
  recurrence: "ninguna",
  periodAmount: null,
  defaultCategoryId: "cat",
  policyId: null,
  isEssential: false,
  storedIn: "Cuenta de ahorro",
};

describe("aportar", () => {
  it("va en la moneda de la meta, con la fecha elegida", () => {
    expect(cargaDelAporte(META, "1.500,50", "2026-12-20", HOY)).toEqual({
      ok: true,
      carga: { goalId: "g1", amount: 1500.5, contributionDate: "2026-12-20", currency: "USD" },
    });
  });
  it("no acepta cero, texto ni una fecha futura", () => {
    expect(cargaDelAporte(META, "0", HOY, HOY)).toEqual({
      ok: false,
      error: "Escribí cuánto aportás.",
    });
    expect(cargaDelAporte(META, "abc", HOY, HOY).ok).toBe(false);
    expect(cargaDelAporte(META, "100", "2026-12-25", HOY)).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
    expect(cargaDelAporte(META, "100", "2026-02-30", HOY)).toEqual({
      ok: false,
      error: "Elegí una fecha válida.",
    });
  });
});

describe("retirar", () => {
  it("lleva la nota solo si hay una", () => {
    expect(cargaDelRetiro(META, "10000", HOY, "  ", HOY)).toEqual({
      ok: true,
      carga: { goalId: "g1", amount: 10_000, withdrawalDate: HOY },
    });
    const r = cargaDelRetiro(META, "10000", HOY, " pasajes ", HOY);
    expect(r.ok && r.carga.note).toBe("pasajes");
  });
  it("no deja retirar más de lo ahorrado", () => {
    expect(cargaDelRetiro(META, "120.001", HOY, "", HOY)).toEqual({
      ok: false,
      error: "No podés retirar más de lo que tiene ahorrado.",
    });
  });
});

describe("corregir", () => {
  it("manda la fila entera: lo ahorrado, la categoría y el resto viajan tal cual", () => {
    const r = cargaDeLaEdicionDeMeta(META, { ...cambiosIniciales(META), nombre: "Viaje a Japón" });
    expect(r).toEqual({
      ok: true,
      carga: {
        name: "Viaje a Japón",
        goalType: "viaje",
        kind: "meta",
        targetAmount: 250_000,
        currentAmount: 120_000,
        monthlyContribution: 20_000,
        currency: "USD",
        targetDate: "2027-06-30",
        priority: "alta",
        recurrence: "ninguna",
        defaultCategoryId: "cat",
        policyId: null,
        isEssential: false,
        storedIn: "Cuenta de ahorro",
      },
    });
  });
  it("un sobre de ahorro no tiene monto de meta", () => {
    const sobre = { ...META, kind: "sobre" as const, targetAmount: 0 };
    expect(cambiosIniciales(sobre).objetivo).toBe("");
    const r = cargaDeLaEdicionDeMeta(sobre, { ...cambiosIniciales(sobre), aporte: "5000" });
    expect(r.ok && r.carga.targetAmount).toBeNull();
  });
  it("pide nombre y montos legibles", () => {
    const base = cambiosIniciales(META);
    expect(cargaDeLaEdicionDeMeta(META, { ...base, nombre: " " })).toEqual({
      ok: false,
      error: "Ponele un nombre.",
    });
    expect(cargaDeLaEdicionDeMeta(META, { ...base, objetivo: "x" })).toEqual({
      ok: false,
      error: "Escribí el monto de la meta.",
    });
    expect(cargaDeLaEdicionDeMeta(META, { ...base, aporte: "" }).ok).toBe(true);
  });
  it("sin cambios no hay nada que guardar", () => {
    const base = cambiosIniciales(META);
    expect(metaCambio(META, base)).toBe(false);
    expect(metaCambio(META, { ...base, objetivo: "250.000" })).toBe(false);
    expect(metaCambio(META, { ...base, aporte: "25000" })).toBe(true);
    expect(metaCambio(META, { ...base, fecha: "" })).toBe(true);
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/meta-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/planes-metas-v2.tsx");
  const datos = leer("src/app/(mobile)/m/lib/planes-metas-datos.ts");

  it("usa las acciones de siempre", () => {
    expect(hoja).toContain("sinRepetir(addGoalContributionAction, r.carga)");
    expect(hoja).toContain("withdrawGoalAction(r.carga)");
    expect(hoja).toContain("editGoalAction(meta.id, r.carga)");
    expect(hoja).toContain('getPagoContextAction("meta", meta.id)');
  });
  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
  it("la tarjeta del mockup se toca; las metas guardadas viajan en su moneda", () => {
    expect(marco).toContain("<MetaV2 key={m.id} tarjeta={m} meta={gestionables[m.id]!}");
    expect(marco).toContain("<AgregarMetaV2 />");
    expect(hoja).toContain("removeGoalAction(meta.id)");
    expect(datos).toContain("currency: g.currency");
    expect(datos).toContain("currentAmount: g.currentAmount");
  });
});
