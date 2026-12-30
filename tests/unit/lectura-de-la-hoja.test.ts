/** Qué lee del servidor la hoja de una inversión, según lo que muestra. Datos sintéticos. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/crecimiento", () => ({ exigirCrecimiento: async () => {} }));
vi.mock("@/lib/auth/session", async (orig) => ({
  ...(await orig<typeof import("@/lib/auth/session")>()),
  isSupabaseConfigured: () => true,
}));
const leer = vi.hoisted(() => ({
  pagos: vi.fn(async () => [{ id: "p1", amount: 25, currency: "USD", paymentDate: "2026-11-15" }]),
  compras: vi.fn(async () => []),
  valuaciones: vi.fn(async () => []),
  alDia: vi.fn(async () => null),
  rentas: vi.fn(async () => []),
  alertas: vi.fn(async () => []),
}));
vi.mock("@/modules/wealth/services/dividend-service", () => ({ listDividends: leer.pagos }));
vi.mock("@/modules/wealth/services/holding-history-service", () => ({
  listHoldingPurchases: leer.compras,
  listHoldingValuations: leer.valuaciones,
}));
vi.mock("@/modules/wealth/services/contribution-service", () => ({
  getPlanPaidUntil: leer.alDia,
}));
vi.mock("@/modules/wealth/services/rental-service", () => ({ listRentalPayments: leer.rentas }));
vi.mock("@/modules/wealth/services/price-alerts-service", () => ({
  listInvestmentAlerts: leer.alertas,
}));

import { getHoldingDetailAction } from "@/modules/wealth/api/actions";

const NADA = { cotizada: false, nota: false, plan: false, renta: false };
const leidas = () =>
  Object.entries(leer)
    .filter(([, f]) => f.mock.calls.length > 0)
    .map(([nombre]) => nombre)
    .sort();

beforeEach(() => vi.clearAllMocks());

describe("getHoldingDetailAction", () => {
  it("una nota trae sus cupones cobrados, y nada más que eso y sus alertas", async () => {
    const hoja = await getHoldingDetailAction("h1", { ...NADA, nota: true });
    expect(hoja.dividendos).toMatchObject([{ id: "p1", amount: 25 }]);
    expect(leidas()).toEqual(["alertas", "pagos"]);
  });

  it.each([
    ["cotizada", ["alertas", "compras", "pagos"]],
    ["plan", ["alDia", "alertas", "pagos", "valuaciones"]],
    ["renta", ["alertas", "rentas"]],
  ])("%s lee lo de siempre", async (tipo, espera) => {
    await getHoldingDetailAction("h1", { ...NADA, [tipo]: true });
    expect(leidas()).toEqual(espera);
  });
});
