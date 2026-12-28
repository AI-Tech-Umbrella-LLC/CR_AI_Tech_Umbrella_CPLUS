/**
 * Las acciones y las metas con dos monedas. La regla: la misma situación dice los mismos números
 * esté la meta (o la deuda) guardada en la moneda de la pantalla o en la otra. Corre la cadena real
 * (filas → `getControlSummary` → diagnóstico → acciones) sobre una base simulada, a ₡500 por dólar.
 * Todo inventado.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Moneda = "CRC" | "USD";
const h = vi.hoisted(() => ({
  pantalla: "CRC" as "CRC" | "USD",
  tasas: { USD: 1, CRC: 500 } as Record<string, number>,
  tablas: {} as Record<string, unknown[]>,
  /** Cambia la recomendación del motor: hoy ninguna regla emite «reducir». */
  recomendar: null as string | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => "2026-12-27" }));
vi.mock("@/lib/insights", () => ({ getActiveInsights: async () => [] }));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => h.tasas }));
vi.mock("@/lib/household/active", async (orig) => ({
  ...(await orig<typeof import("@/lib/household/active")>()),
  householdMemberIds: async () => ["u1"],
}));
vi.mock("@/lib/auth/auth-context", () => ({
  resolveAuth: async () => ({
    userId: "u1",
    db: {
      from: (tabla: string) => {
        const q = {
          select: () => q,
          in: () => q,
          eq: () => q,
          order: () => q,
          maybeSingle: async () => ({ data: null, error: null }),
          then: (r: (v: unknown) => unknown) => r({ data: h.tablas[tabla] ?? [], error: null }),
        };
        return q;
      },
    },
  }),
}));
const base = vi.hoisted(() => ({
  getBaseSummary: async () => ({ indicators: { freeCashflow: 100 } }),
  getDisplayCurrency: async () => h.pantalla,
  getPrimaryCurrency: async () => h.pantalla,
}));
vi.mock("@/modules/financial-base", () => base);
vi.mock("@/modules/financial-base/services/base-service", () => base);
vi.mock("@/modules/personal-profile", () => ({ getDraft: async () => ({}) }));
vi.mock("@/modules/control/services/index-rates", async (orig) => ({
  ...(await orig<typeof import("@/modules/control/services/index-rates")>()),
  getIndexRates: async () => ({}),
}));
vi.mock("@/modules/control/engine/priority-engine", async (orig) => {
  const real = await orig<typeof import("@/modules/control/engine/priority-engine")>();
  return {
    ...real,
    buildControlDiagnosis: (...a: Parameters<typeof real.buildControlDiagnosis>) => {
      const d = real.buildControlDiagnosis(...a);
      return h.recomendar
        ? { ...d, goalRecs: d.goalRecs.map((r) => ({ ...r, action: h.recomendar })) }
        : d;
    },
  };
});
// Sin el barrel: re-exporta componentes con gráficos.
vi.mock("@/modules/control", async () => ({
  ...(await vi.importActual<object>("@/modules/control/services/control-service")),
  ...(await vi.importActual<object>("@/modules/control/services/debts-service")),
  ...(await vi.importActual<object>("@/modules/control/engine/amortization")),
  ...(await vi.importActual<object>("@/modules/control/engine/debt-strategy")),
}));
vi.mock("@/modules/wealth", () => ({
  getSurplusDecision: async () => null,
  getDefenseFundsReport: async () => null,
  listHoldings: async () => [],
  DEBT_INVEST_THRESHOLD: 0.12,
}));

import { getPlanesMetasV2 } from "@/app/(mobile)/m/lib/planes-metas-datos";
import { getActionPlan, getActionProgress } from "@/modules/actions/services/actions-service";
import { formatMoney } from "@/lib/format";

const POR_DOLAR = 500;
/** Un monto pensado en dólares, escrito en la moneda que se pida. */
const en = (moneda: Moneda, usd: number) => (moneda === "USD" ? usd : usd * POR_DOLAR);
const otra = (m: Moneda): Moneda => (m === "CRC" ? "USD" : "CRC");

/** Meta de US$2.400 a doce meses con US$300 al mes: para llegar pide US$200. */
const meta = (moneda: Moneda, aporteUsd = 300) => ({
  id: "g1",
  name: "Viaje",
  goal_type: null,
  kind: "meta",
  target_amount: en(moneda, 2_400),
  current_amount: 0,
  monthly_contribution: en(moneda, aporteUsd),
  currency: moneda,
  target_date: "2027-12-15",
  priority: "baja",
  status: "revisar",
  recurrence: "ninguna",
  period_amount: null,
});
/** Deuda de US$4.000 al 45 %. */
const deuda = (moneda: Moneda) => ({
  id: "d1",
  name: "Tarjeta",
  created_at: "2026-01-01T00:00:00Z",
  balance: en(moneda, 4_000),
  min_payment: en(moneda, 200),
  current_payment: en(moneda, 200),
  apr: 45,
  currency: moneda,
  is_current: true,
  delinquency: "no",
  original_amount: null,
  insurance: null,
  rate_spread: null,
  extra_monthly: null,
  intro_apr: null,
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-27T18:00:00Z"), toFake: ["Date"] });
  h.tablas = {};
  h.recomendar = null;
  h.tasas = { USD: 1, CRC: POR_DOLAR };
});
afterEach(() => vi.useRealTimers());

const accionDe = async (pantalla: Moneda, monedaMeta: Moneda, monedaDeuda: Moneda) => {
  h.pantalla = pantalla;
  h.tablas = { savings_goals: [meta(monedaMeta)], debts: [deuda(monedaDeuda)] };
  const plan = await getActionPlan();
  return [plan.hero, ...plan.now, ...plan.later].find((a) => a?.source === "control");
};

describe.each(["CRC", "USD"] as const)("con la pantalla en %s", (pantalla) => {
  const extranjera = otra(pantalla);

  describe("«Pausá…»", () => {
    it("la meta en la otra moneda evita el mismo interés", async () => {
      const igual = await accionDe(pantalla, pantalla, pantalla);
      const distinta = await accionDe(pantalla, extranjera, pantalla);
      expect(igual!.title).toBe('Pausá "Viaje" y mandá su aporte a Tarjeta');
      expect(igual!.impact.label).toBe(
        `${pantalla === "CRC" ? "₡1.342.960" : "$2.686"} de interés que no pagás`,
      );
      expect(distinta!.impact).toEqual(igual!.impact);
      // El aporte se dice en la moneda de la meta; los meses que adelanta son los mismos.
      expect(distinta!.why).toBe(
        igual!.why.replace(
          formatMoney(en(pantalla, 300), pantalla),
          formatMoney(en(extranjera, 300), extranjera),
        ),
      );
    });

    it("la deuda en la otra moneda evita el mismo interés", async () => {
      const igual = await accionDe(pantalla, pantalla, pantalla);
      const distinta = await accionDe(pantalla, pantalla, extranjera);
      expect(distinta).toEqual(igual);
    });
  });

  it("«Bajá el aporte de…»: la meta en la otra moneda libera lo mismo", async () => {
    h.recomendar = "reducir";
    const igual = await accionDe(pantalla, pantalla, pantalla);
    const distinta = await accionDe(pantalla, extranjera, pantalla);
    // Aporta US$300 y pide US$200: libera US$100, dicho en la moneda de la pantalla.
    expect(igual!.impact).toEqual({
      kind: "monto",
      value: en(pantalla, 100),
      currency: pantalla,
      label: `${formatMoney(en(pantalla, 100), pantalla)}/mes liberados`,
    });
    expect(distinta).toEqual(igual);
  });

  it("«Intereses evitados»: cada acción hecha suma en la moneda de la pantalla", async () => {
    h.pantalla = pantalla;
    const hecha = (id: string, currency?: Moneda) => ({
      id,
      action_key: id,
      status: "hecha",
      snooze_until: null,
      impact: {
        kind: "monto",
        value: en(currency ?? pantalla, 100),
        ...(currency ? { currency } : {}),
        label: "",
      },
      created_at: "2026-12-01",
      updated_at: "2026-12-01",
    });
    const sumar = async (...filas: ReturnType<typeof hecha>[]) => {
      h.tablas = { user_action_states: filas };
      return (await getActionProgress()).interestAvoided;
    };
    expect(await sumar(hecha("a", pantalla), hecha("b", pantalla))).toBe(en(pantalla, 200));
    expect(await sumar(hecha("a", pantalla), hecha("b", extranjera))).toBe(en(pantalla, 200));
    // Una fila vieja sin moneda cuenta como antes: en la de la pantalla.
    expect(await sumar(hecha("a"))).toBe(en(pantalla, 100));
  });

  it.each([
    ["va a tiempo", 300],
    ["va tarde", 150],
  ])("Planes · Metas: la meta en la otra moneda dice lo mismo si %s", async (_, aporte) => {
    h.pantalla = pantalla;
    const leer = async (moneda: Moneda) => {
      h.tablas = { savings_goals: [meta(moneda, aporte)] };
      const { vm } = await getPlanesMetasV2((m) => (n) => formatMoney(n, m, 0));
      return { veredicto: vm.veredicto, nota: vm.metas[0]!.nota };
    };
    const igual = await leer(pantalla);
    expect(igual.nota).toContain(
      aporte === 150
        ? `necesita ${formatMoney(en(pantalla, 200), pantalla, 0)} al mes`
        : "llega en",
    );
    expect(await leer(extranjera)).toEqual(igual);
  });
});

describe("Planes · Metas con el aporte justo y un cambio que no es redondo", () => {
  // El motor redondea hacia arriba lo que pide la meta. Ese redondeo va en la moneda de la meta: en
  // la de la pantalla, ₡100.000 (US$202,02) contra US$203 se leía como un atraso.
  it.each([
    ["USD", "CRC", 1_200_000, 100_000, 495],
    ["CRC", "USD", 2_400, 200, 495.137],
  ] as const)(
    "pantalla en %s, meta en %s: va a tiempo",
    async (pantalla, moneda, objetivo, aporte, cambio) => {
      h.pantalla = pantalla;
      h.tasas = { USD: 1, CRC: cambio };
      h.tablas = {
        savings_goals: [
          { ...meta(moneda), target_amount: objetivo, monthly_contribution: aporte },
          {
            ...meta(moneda),
            id: "g2",
            target_amount: objetivo,
            monthly_contribution: aporte * 0.99,
          },
        ],
      };
      const { vm } = await getPlanesMetasV2((m) => (n) => formatMoney(n, m, 0));
      expect(vm.metas[0]!.nota).toContain("al mes · llega en");
      // Con un 1 % menos sí le falta: la tolerancia no tapa un atraso de verdad.
      expect(vm.metas[1]!.nota).toContain("necesita");
      expect(vm.veredicto.texto).toBe("1 de 2 necesita más aporte");
    },
  );
});
