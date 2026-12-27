/**
 * Día de pago: de dónde sale cada dato (`m/lib/dia-de-pago-datos`) y la bandera apagada en
 * `/m/ingresos`. Servicios de mentira, datos sintéticos, sin base.
 */
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({
  listTransactions: vi.fn(),
  listGoals: vi.fn(),
  getExpenseJarsAsOf: vi.fn(),
  loadBaseView: vi.fn(),
  /** La respuesta de la base a la lectura de aportes, y los filtros con que se pidió. */
  aportes: { data: [] as unknown[] | null, error: null as { message: string } | null },
  filtros: [] as unknown[][],
}));
vi.mock("@/lib/supabase/server", () => {
  const consulta: Record<string, unknown> = {};
  for (const m of ["select", "in", "eq", "gte", "lte"])
    consulta[m] = (...args: unknown[]) => (s.filtros.push([m, ...args]), consulta);
  consulta.then = (ok: (r: unknown) => unknown) => Promise.resolve(s.aportes).then(ok);
  return { createSupabaseServerClient: async () => ({ from: () => consulta }) };
});
vi.mock("@/lib/household/active", () => ({ householdMemberIds: async () => ["u1"] }));
vi.mock("@/lib/time/user-time", () => ({
  userToday: async () => "2026-12-15",
  userCurrentPeriod: async () => ({
    year: 2026,
    month: 12,
    from: "2026-12-01",
    to: "2026-12-31",
    label: "Diciembre 2026",
  }),
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({ USD: 1, CRC: 500 }) }));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "u1" }),
  getUser: async () => ({ id: "u1" }),
  isSupabaseConfigured: () => true,
}));
vi.mock("@/modules/control/services/control-service", () => ({ listGoals: s.listGoals }));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getDisplayCurrency: async () => "CRC",
}));
vi.mock("@/modules/financial-base/services/categories-service", () => ({
  listCategoryTree: async () => [],
}));
vi.mock("@/modules/financial-base/services/expense-jars-service", () => ({
  getExpenseJarsAsOf: s.getExpenseJarsAsOf,
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  listTransactions: s.listTransactions,
}));
// Lo que la página carga y acá no se mira.
vi.mock("@/modules/financial-base/services/base-view", () => ({ loadBaseView: s.loadBaseView }));
vi.mock("@/modules/financial-base/services/ingresos-inteligencia-service", () => ({
  claveDeFuente: () => "x",
}));
vi.mock("../../src/app/(mobile)/m/(app)/ingresos/income-manager-aparte", () => ({
  IncomeManager: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/home-add-launcher", () => ({
  HomeAddLauncher: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: () => null }));
vi.mock("../../src/app/(mobile)/m/components/content-kit", () => ({}));
vi.mock("../../src/app/(mobile)/m/components/v2/flujo-ingresos-v2", () => ({
  FlujoIngresosV2: () => null,
}));
vi.mock("../../src/app/(mobile)/m/lib/flujo-ingresos-datos", () => ({
  getFlujoIngresosV2: async () => ({ vm: {}, selector: {}, moneda: "CRC" }),
}));

import MobileIngresos from "../../src/app/(mobile)/m/(app)/ingresos/page";
import {
  getAportesDelMesAction,
  getDatosDelRepartoAction,
} from "../../src/app/(mobile)/m/lib/dia-de-pago-acciones";
import {
  getDatosDelReparto,
  getIngresosParaRepartir,
} from "../../src/app/(mobile)/m/lib/dia-de-pago-datos";

const mov = (o: Record<string, unknown>) => ({
  id: "t",
  kind: "ingreso",
  amount: 100_000,
  currency: "CRC",
  occurredOn: "2026-12-15",
  merchantOrSource: "Salario",
  description: null,
  linkedKind: "none",
  linkedId: null,
  countsInBudget: true,
  ...o,
});
const meta = (o: Record<string, unknown>) => ({
  id: "g",
  name: "Viaje",
  goalType: null,
  kind: "meta",
  targetAmount: 1_000_000,
  currentAmount: 0,
  monthlyContribution: 50_000,
  currency: "CRC",
  recurrence: "ninguna",
  periodAmount: null,
  ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
  s.aportes.data = [];
  s.aportes.error = null;
  s.filtros.length = 0;
  s.listTransactions.mockResolvedValue([]);
  s.listGoals.mockResolvedValue([]);
  s.getExpenseJarsAsOf.mockResolvedValue([]);
  s.loadBaseView.mockResolvedValue({
    period: { year: 2026, month: 12 },
    budget: { items: [] },
    real: { incomeReceivedBySourceNative: {} },
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("los ingresos del mes", () => {
  it("no ofrece el capital que vuelve ni una cripto, y respeta la moneda de cada uno", async () => {
    s.listTransactions.mockResolvedValue([
      mov({ id: "salario" }),
      mov({ id: "usd", currency: "USD", amount: 300, merchantOrSource: null }),
      mov({ id: "retiro", linkedKind: "goal" }),
      mov({ id: "venta", linkedKind: "holding" }),
      mov({ id: "btc", currency: "BTC" }),
    ]);
    const r = await getIngresosParaRepartir();
    expect(r.map((i) => [i.id, i.nombre, i.monto, i.moneda])).toEqual([
      ["salario", "Salario", 100_000, "CRC"],
      ["usd", "Ingreso", 300, "USD"],
    ]);
    expect(s.listTransactions).toHaveBeenCalledWith(expect.anything(), {
      kind: "ingreso",
      status: "confirmed",
    });
  });
});

describe("lo que falta de cada destino", () => {
  it("los sobres con límite, en SU moneda y no en la de la cuenta", async () => {
    const sobre = { id: "s1", name: "Comida", currency: "USD", budget: 100_000, spent: 25_000 };
    s.getExpenseJarsAsOf.mockResolvedValue([
      {
        kind: "normal",
        envelopes: [
          { ...sobre, nativeBudget: 200, nativeSpent: 50 },
          { ...sobre, id: "sin-limite", nativeBudget: 0, nativeSpent: 10 },
        ],
      },
      { kind: "linked", items: [] },
    ]);
    const { destinos } = await getDatosDelReparto();
    expect(destinos).toEqual([
      {
        id: "s1",
        tipo: "sobre",
        nombre: "Comida",
        moneda: "USD",
        plan: 200,
        falta: 150,
        aportes: [],
      },
    ]);
  });

  it("descuenta lo ya aportado este mes, y gastar de la meta no cuenta como aporte", async () => {
    s.listGoals.mockResolvedValue([meta({})]);
    const fila = { currency: "CRC", linked_id: "g", counts_in_budget: true };
    s.aportes.data = [
      { ...fila, id: "a1", amount: 20_000 },
      { ...fila, id: "gasto", amount: 9_000, counts_in_budget: false },
      // Un movimiento viejo conciliado en otra moneda no se suma como si fuera de la meta.
      { ...fila, id: "otra-moneda", amount: 40, currency: "USD" },
    ];
    const { destinos } = await getDatosDelReparto();
    expect(destinos).toEqual([
      expect.objectContaining({
        id: "g",
        falta: 30_000,
        aportes: [{ id: "a1", monto: 20_000, moneda: "CRC" }],
      }),
    ]);
  });

  it("separa fondos de metas, y una meta que ya llegó no sale", async () => {
    s.listGoals.mockResolvedValue([
      meta({ id: "emergencia", goalType: "defensa:fondo_emergencia" }),
      meta({ id: "marchamo", recurrence: "anual", periodAmount: 120_000 }),
      meta({ id: "viaje" }),
      meta({ id: "lista", currentAmount: 1_000_000 }),
      meta({ id: "acumula", kind: "sobre", targetAmount: 0, currentAmount: 5_000_000 }),
    ]);
    const { destinos } = await getDatosDelReparto();
    expect(destinos.map((d) => [d.id, d.tipo])).toEqual([
      ["emergencia", "fondo"],
      ["marchamo", "fondo"],
      ["viaje", "meta"],
      ["acumula", "meta"],
    ]);
  });
});

describe("leer los aportes para reintentar", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_DIA_DE_PAGO", "1"));

  it("si la base falla dice que no pudo, y no «no hay aportes»", async () => {
    s.aportes.data = null;
    s.aportes.error = { message: "canceling statement due to statement timeout" };
    expect(await getAportesDelMesAction("2026-12-15")).toBeNull();
    // Tampoco al abrir: con los aportes sin leer propondría de nuevo lo ya aportado.
    expect(await getDatosDelRepartoAction()).toBeNull();
  });

  it("mira el mes de la fecha que llevaban los aportes, no el de ahora", async () => {
    expect(await getAportesDelMesAction("2026-11-30")).toEqual([]);
    expect(s.filtros).toContainEqual(["gte", "occurred_on", "2026-11-01"]);
    expect(s.filtros).toContainEqual(["lte", "occurred_on", "2026-11-30"]);
    expect(await getAportesDelMesAction("cualquier cosa")).toBeNull();
  });
});

describe("la bandera en /m/ingresos", () => {
  /** El `repartir` que la página le pasa a la pantalla. */
  const repartir = async (params: { mes?: string } = {}) => {
    vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
    const salida = (await MobileIngresos({
      searchParams: Promise.resolve(params),
    })) as ReactElement<{
      children: ReactElement<{ repartir?: unknown }>[];
    }>;
    return salida.props.children[0]!.props.repartir;
  };

  it("apagada: ni un elemento ni una consulta, tampoco si alguien llama a las lecturas", async () => {
    expect(await repartir()).toBeUndefined();
    expect(await getDatosDelRepartoAction()).toBeNull();
    expect(await getAportesDelMesAction("2026-12-15")).toBeNull();
    expect(s.filtros).toEqual([]);
    for (const f of [s.listTransactions, s.listGoals, s.getExpenseJarsAsOf])
      expect(f).not.toHaveBeenCalled();
  });

  it("encendida: una sola consulta más, y solo en el mes en curso", async () => {
    vi.stubEnv("NEXT_PUBLIC_DIA_DE_PAGO", "1");
    expect(await repartir({ mes: "2026-11" })).toBeUndefined();
    expect(s.listTransactions).not.toHaveBeenCalled();
    expect(await repartir()).toBeTruthy();
    expect(s.listTransactions).toHaveBeenCalledTimes(1);
    expect(await getDatosDelRepartoAction()).toMatchObject({ hoyISO: "2026-12-15", destinos: [] });
  });
});
