/**
 * Una inversión que cotiza se guarda con su símbolo y con el precio de compra o la cantidad. Sin
 * eso quedaba como 1 unidad al costo total ($2.000 pasaban a valer una acción) o tomaba el nombre
 * como símbolo («Meta» valía lo que META). Todo inventado.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const escrito = vi.hoisted(() => vi.fn());
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => null,
  householdMemberIds: async () => ["u1"],
  householdWriteScope: async () => ["u1"],
}));

import type { AuthContext } from "@/lib/auth/auth-context";
import { CATEGORY_META } from "@/modules/wealth/constants";
import {
  buildHoldingPayload,
  DIVIDENDO_VACIO,
  faltaParaCotizar,
  type HoldingFormValues,
} from "@/modules/wealth/engine/holding-payload";
import { holdingInputSchema } from "@/modules/wealth/schemas";
import { createHolding } from "@/modules/wealth/services/holdings-service";
import { INVESTMENT_CATEGORIES, type InvestmentCategory } from "@/modules/wealth/types";

const COTIZADAS = INVESTMENT_CATEGORIES.filter((c) => CATEGORY_META[c].quoted);
const MANUALES = INVESTMENT_CATEGORIES.filter((c) => !CATEGORY_META[c].quoted);

function form(category: InvestmentCategory, v: Partial<HoldingFormValues>): HoldingFormValues {
  const rc = {
    purchasePrice: "",
    closingCosts: "",
    vacancyPct: "",
    mgmtPct: "",
    maintenance: "",
    hoa: "",
    propertyTax: "",
    insurance: "",
    services: "",
  };
  return {
    ...DIVIDENDO_VACIO,
    category,
    name: "Meta",
    invested: "2000",
    cur: "USD",
    symbol: "",
    quantity: "",
    unitPrice: "",
    livePrice: null,
    livePriceCurrency: "USD",
    currentValue: "",
    income: "",
    frequency: "mensual",
    incomeMonth: "",
    annualRatePct: "",
    maturityDate: "",
    termYears: "",
    startDate: "2026-01-15",
    subtype: "alquiler",
    rc,
    debtId: "",
    region: "global",
    aportoCadaMes: false,
    aporteMensual: "",
    registerExpense: false,
    ...v,
  };
}
const servidor = (v: HoldingFormValues) => holdingInputSchema.safeParse(buildHoldingPayload(v));

describe.each(COTIZADAS)("%s", (c) => {
  it("sin símbolo: lo pide el formulario y lo rechaza el servidor", () => {
    const v = form(c, { unitPrice: "100" });
    expect(faltaParaCotizar(v)).toContain("Escribí el símbolo");
    const r = servidor(v);
    expect(r.error?.issues.map((i) => i.path)).toEqual([["symbol"]]);
  });

  it("sin precio ni cantidad: tampoco, en vez de guardarla como 1 unidad", () => {
    const v = form(c, { symbol: "ABC" });
    expect(faltaParaCotizar(v)).toBe("Escribí el precio de compra o la cantidad de unidades.");
    expect(servidor(v).error?.issues.map((i) => i.path)).toEqual([["quantity"]]);
  });

  it("con símbolo y cualquiera de los dos, se guarda lo que la persona compró", () => {
    const conPrecio = form(c, { symbol: "abc", unitPrice: "500" });
    expect(faltaParaCotizar(conPrecio)).toBeNull();
    expect(servidor(conPrecio).data).toMatchObject({
      symbol: "ABC",
      quantity: 4,
      averageCost: 500,
    });
    const conCantidad = form(c, { symbol: "ABC", quantity: "0,125" });
    expect(faltaParaCotizar(conCantidad)).toBeNull();
    expect(servidor(conCantidad).data).toMatchObject({ quantity: 0.125, averageCost: 16_000 });
  });
});

describe("las que no cotizan siguen igual", () => {
  it.each(MANUALES)("%s: solo nombre y monto", (c) => {
    expect(faltaParaCotizar(form(c, {}))).toBeNull();
    expect(servidor(form(c, {})).data).toMatchObject({ quantity: 1, averageCost: 2000 });
  });
});

it("el servicio nunca usa el nombre de una cotizada como símbolo", async () => {
  const ctx = { db: { from: escrito }, userId: "u1" } as unknown as AuthContext;
  const sinSimbolo = {
    assetType: "accion" as const,
    label: "Meta",
    quantity: 1,
    averageCost: 1000,
    currency: "USD",
  };
  await expect(createHolding(sinSimbolo, ctx)).rejects.toThrow("sin símbolo");
  expect(escrito).not.toHaveBeenCalled();
});
