/**
 * Los fondos se guardan y se calculan en la moneda principal; la pantalla puede verse en otra. Cada
 * monto lleva el símbolo de SU moneda: con una sola nada cambia, y con dos ningún fondo se rotula
 * con la de visualización. Todo inventado.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fondos: vi.fn(),
  avisos: vi.fn(),
  principal: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/actions/api/actions", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => "2026-12-27" }));
vi.mock("@/lib/insights", () => ({ getActiveInsights: h.avisos }));
vi.mock("@/modules/financial-base", () => ({ getPrimaryCurrency: h.principal }));
vi.mock("@/modules/personal-profile", () => ({ getDraft: async () => ({}) }));
vi.mock("@/modules/control", () => ({
  getControlSummary: async () => ({
    currency: "USD",
    goals: [],
    debts: [],
    fxRates: {},
    freeCashflow: 300,
    diagnosis: { goalRecs: [] },
  }),
  getCurrentDebtBalances: async () => [],
  compareExtra: vi.fn(),
  orderDebts: vi.fn(),
}));
vi.mock("@/modules/wealth", () => ({
  getSurplusDecision: async () => null,
  getDefenseFundsReport: h.fondos,
  listHoldings: async () => [],
  DEBT_INVEST_THRESHOLD: 0.12,
}));
vi.mock("@/lib/auth/auth-context", () => ({
  resolveAuth: async () => {
    throw new Error("sin base");
  },
}));

import { AccionesManager } from "@/app/(mobile)/m/(app)/mis-acciones/acciones-manager";
import {
  buildActionPlan,
  buildNote,
  type ActionEngineInput,
} from "@/modules/actions/engine/action-engine";
import { getActionPlan } from "@/modules/actions/services/actions-service";
import type { ActionPlan } from "@/modules/actions/types";

const completo = { target: 0, current: 0, gap: 0, progressPct: 1, covered: true };
const FONDOS = {
  emergency: {
    target: 1_000_000,
    current: 600_000,
    gap: 400_000,
    progressPct: 0.6,
    covered: false,
    recommendedMonthly: 33_333,
  },
  peace: { ...completo, recommendedMonthly: 0, months: 3, blockedByEmergency: true },
  activeFund: "emergency" as const,
  horizonMonths: 12,
  emergencyRegistered: true,
  peaceRegistered: false,
  emergencyCandidate: null,
};
const aviso = (kind: string, metric: number) => ({
  id: kind,
  kind,
  severity: "accionar",
  title: "Aviso de prueba",
  body: "Cuerpo de prueba.",
  metric,
  relatedId: kind,
});

/** Los fondos en colones; la pantalla, en la moneda que se pida. */
function entrada(
  moneda: "CRC" | "USD",
  o: { sinExcedente?: boolean; goalRecs?: object[]; insights?: object[] } = {},
): ActionEngineInput {
  return {
    diagnosis: { goalRecs: o.goalRecs ?? [] },
    goals: [{ id: "g1", name: "Marchamo", monthlyContribution: 25_000, currency: "CRC" }],
    debts: [],
    expensiveDebts: [],
    surplus: { monthlySurplus: 300, fundsCovered: o.sinExcedente ?? false, pay: null },
    insights: o.insights ?? [],
    funds: { ...FONDOS, currency: "CRC" },
    freeCashflow: 300,
    recurringHoldings: 0,
    priorities: [],
    states: [],
    currency: moneda,
    today: "2026-12-27",
  } as unknown as ActionEngineInput;
}

const acciones = (p: ActionPlan) => [...(p.hero ? [p.hero] : []), ...p.now, ...p.later];
/** Todo lo que el plan dice de los fondos y de los aportes. */
function dicho(e: ActionEngineInput) {
  const plan = buildActionPlan(e, "proteger");
  return {
    etapa: plan.stage.blockers,
    notas: [buildNote(e, "proteger"), buildNote(e, "crecer")],
    acciones: acciones(plan).map(({ why, impact }) => ({ why, impact })),
  };
}

const VARIANTES = {
  "el fondo por completar": {},
  "el aviso del fondo de emergencia": {
    sinExcedente: true,
    insights: [aviso("fondo_emergencia", 400_000)],
  },
  "un fondo anual que podría invertirse": {
    goalRecs: [{ goalId: "g1", goalName: "Marchamo", action: "convertir", reason: "Es largo." }],
  },
};

describe("el plan de acciones", () => {
  it("con una sola moneda dice lo de siempre", () => {
    const { etapa, notas, acciones: lista } = dicho(entrada("CRC"));
    expect(etapa).toEqual(["Falta: fondo de emergencia · ₡400.000 por cerrar"]);
    expect(notas[0]).toContain("te faltan ₡400.000 para completar el fondo de emergencia");
    expect(notas[1]).toContain("te faltan ₡400.000 de fondo de defensa");
    expect(lista).toEqual([
      {
        why: "Llevás ₡600.000 de ₡1.000.000. Apartando ₡33.333/mes lo cerrás en 12 meses.",
        impact: { kind: "brecha", value: 400_000, currency: "CRC", label: "Brecha de ₡400.000" },
      },
    ]);
  });

  it.each(Object.entries(VARIANTES))(
    "con la pantalla en dólares, los colones siguen siendo colones: %s",
    (_, variante) => {
      const enDolares = dicho(entrada("USD", variante));
      // Ni un símbolo ni un número distinto de los que salen viendo todo en colones.
      const enColones = dicho(entrada("CRC", variante));
      expect(enDolares.acciones).toEqual(enColones.acciones);
      expect(enDolares.etapa).toEqual(enColones.etapa);
      expect(enDolares.acciones.length).toBeGreaterThan(0);
      expect(JSON.stringify(enDolares.acciones)).not.toContain("$");
    },
  );

  it("lo que sí está en la moneda de la pantalla no cambia", () => {
    const sobre = aviso("sobre_sobregirado", 40);
    const e = entrada("USD", { sinExcedente: true, insights: [sobre] });
    expect(dicho(e).acciones[0]!.impact).toMatchObject({
      currency: "USD",
      label: "$40 por encima del sobre",
    });
    expect(buildNote(e, "crecer")).toContain("$300/mes");
  });
});

describe("la acción principal en `/m/mis-acciones` anterior", () => {
  it.each(["CRC", "USD"] as const)("con la pantalla en %s, el fondo va en colones", (moneda) => {
    const html = renderToStaticMarkup(
      <AccionesManager
        plan={buildActionPlan(entrada(moneda), "proteger")}
        progress={{ done: [], snoozed: [], dismissed: [] } as never}
        decisions={{ debts: [], pauses: [] } as never}
        comparador={null}
      />,
    );
    expect(html).toContain("₡400");
    expect(html).not.toContain("$400");
  });
});

describe("si el reporte de los fondos no llega", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.fondos.mockRejectedValue(new Error("sin fondos"));
    h.avisos.mockResolvedValue([aviso("fondo_emergencia", 400)]);
  });

  it("el aviso guardado se rotula con la moneda principal", async () => {
    h.principal.mockResolvedValue("EUR");
    const plan = await getActionPlan();
    expect(acciones(plan)[0]!.impact.label).toBe("Brecha de €400");
  });

  it("y si tampoco se pudo leer, el plan sale igual", async () => {
    h.principal.mockRejectedValue(new Error("sin moneda"));
    expect(acciones(await getActionPlan())).toHaveLength(1);
  });
});
