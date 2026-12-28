/**
 * La fecha de compra la elige la persona y no cambia al aportar: de ahí salen los años invertidos y
 * su alerta. Todo inventado.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  fila: {} as Record<string, unknown>,
  cambios: [] as [string, Record<string, unknown>][],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => null,
  householdMemberIds: async () => ["u1"],
  householdWriteScope: async () => ["u1"],
}));
vi.mock("@/modules/financial-base", async (orig) => ({
  ...(await orig<typeof import("@/modules/financial-base")>()),
  getSystemCategoryId: async () => "cat",
  registerLinkedTransaction: async () => "txn-1",
}));

import type { AuthContext } from "@/lib/auth/auth-context";
import { fechaDeCompra } from "@/modules/wealth/engine/holding-contribution";
import { contributeToHolding } from "@/modules/wealth/services/holdings-service";

const db = {
  from: (tabla: string) => {
    const q: Record<string, unknown> = { error: null };
    for (const m of ["select", "eq", "in", "is"]) q[m] = () => q;
    q.maybeSingle = async () => ({ data: b.fila, error: null });
    q.insert = async () => ({ error: null });
    q.update = (c: Record<string, unknown>) => (b.cambios.push([tabla, c]), q);
    return q;
  },
};
const ctx = { db, userId: "u1" } as unknown as AuthContext;
const FILA = {
  id: "h1",
  investment_id: null,
  symbol: "VOO",
  asset_type: "etf",
  quantity: 10,
  average_cost: 400,
  purchase_date: "2022-05-10",
  broker: null,
  currency: "USD",
  label: "Fondo de prueba",
  current_value_manual: null as number | null,
  needs_detail: false,
};
const aportar = async () => {
  await contributeToHolding(
    { holdingId: "h1", amount: 600, unitPrice: 600, currency: "USD", occurredOn: "2026-01-20" },
    ctx,
  );
  return b.cambios.find(([t]) => t === "investment_holdings")![1];
};

describe("aportar no cambia la fecha de compra", () => {
  beforeEach(() => {
    b.cambios = [];
  });

  it("cotizada: suma la unidad y conserva la fecha", async () => {
    b.fila = { ...FILA };
    expect(await aportar()).toMatchObject({ quantity: 11, purchase_date: "2022-05-10" });
  });

  it("manual: también", async () => {
    b.fila = { ...FILA, asset_type: "fondo", quantity: 1, current_value_manual: 400 };
    expect(await aportar()).toMatchObject({
      current_value_manual: 1000,
      purchase_date: "2022-05-10",
    });
  });

  it("una vendida entera empieza de nuevo con la fecha del aporte", async () => {
    b.fila = { ...FILA, quantity: 0 };
    expect(await aportar()).toMatchObject({ quantity: 1, purchase_date: "2026-01-20" });
  });

  it("vale la primera fecha, y a la que no la tiene no se le inventa", () => {
    const con = (purchaseDate: string | null) => ({ quantity: 1, purchaseDate });
    expect(fechaDeCompra(con("2022-05-10"), "2020-01-01")).toBe("2020-01-01");
    expect(fechaDeCompra(con("2022-05-10"), undefined)).toBe("2022-05-10");
    expect(fechaDeCompra(con(null), "2026-01-20")).toBeNull();
  });
});

describe("el alta pide la fecha en todas las categorías", () => {
  it.each([
    "src/app/(mobile)/m/(app)/inversiones/inversiones-forms.tsx",
    "src/modules/wealth/components/add-holding-wizard.tsx",
  ])("%s: no viene la de hoy puesta, y sin elegirla no se guarda", (ruta) => {
    const src = readFileSync(ruta, "utf8");
    expect(src).toMatch(/"Fecha de compra"|>Fecha de compra</);
    expect(src).toContain('!== "plan_inversion"'); // ahí es la «Fecha de inicio»
    expect(src).not.toMatch(/purchaseDate \?\? today/);
    expect(src).toContain("!isEdit && !startDate ? FALTA_FECHA : null");
  });
});
