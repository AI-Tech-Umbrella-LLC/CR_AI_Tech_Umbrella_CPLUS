/**
 * `loadBaseView` sin sesión no pone a trabajar a la app.
 *
 * Next renderiza el layout y la página a la vez: el redirect del layout de `/m` no frena a la
 * página. Una visita sin sesión lanzaba igual las 18 lecturas —entre ellas `getFxRates`, que sale a
 * proveedores externos— y el catch «best-effort» del sync anotaba el redirect como un error.
 *
 * `requireUser`, `redirect`, `notFound` y `unstable_rethrow` son los de verdad: lo único falso de la
 * sesión es el cliente de Supabase. Así la prueba ve la misma excepción de control que Next.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notFound, redirect } from "next/navigation";

import { monthPeriod } from "@/modules/financial-base/engine/period";

const ACTUAL = monthPeriod(2026, 9);

/** Todo lo que `loadBaseView` llamó, en orden. */
const llamadas: string[] = [];
const sesion = vi.hoisted(() => ({ usuario: null as { id: string } | null }));

function espia<T>(nombre: string, valor: T) {
  return vi.fn(async (..._args: unknown[]): Promise<T> => {
    llamadas.push(nombre);
    return valor;
  });
}

const arbol = [
  { id: "g1", name: "Grupo sintético", children: [{ id: "c1", name: "Sobre sintético" }] },
];
const s = {
  userCurrentPeriod: espia("userCurrentPeriod", ACTUAL),
  ensureRecurringIncome: espia("ensureRecurringIncome", undefined),
  syncDerivedBudget: espia("syncDerivedBudget", undefined),
  getBudgetTotals: espia("getBudgetTotals", {
    budgetIncome: 1000,
    budgetExpense: 400,
    expenseByKey: { c1: { label: "Sobre sintético", value: 400 } },
    nativeByKey: {},
    items: [],
  }),
  getRealTotals: espia("getRealTotals", {
    currency: "USD",
    realIncome: 900,
    realExpense: 300,
    expenseByKey: { c1: { label: "Sobre sintético", value: 300 } },
    incomeByKey: { i1: { label: "Ingreso sintético", value: 900 } },
    expenseTxns: [],
    topExpenseCategory: "Sobre sintético",
  }),
  getRealHistory: espia("getRealHistory", []),
  listTransactions: espia("listTransactions", []),
  listCategories: espia("listCategories", [{ id: "c1", name: "Sobre sintético" }]),
  listCategoryTree: espia("listCategoryTree", arbol),
  buildSuggestionIndex: espia("buildSuggestionIndex", {}),
  listTemplates: espia("listTemplates", []),
  listAccounts: espia("listAccounts", []),
  listRules: espia("listRules", []),
  listLinkableEntities: espia("listLinkableEntities", []),
  getBaseSummary: espia("getBaseSummary", { indicators: { financialPressure: "baja" } }),
  getFxRates: espia("getFxRates", { USD: 1 }),
  getLiquidityBalance: espia("getLiquidityBalance", { balance: 0 }),
  canPersonalizeCategories: espia("canPersonalizeCategories", true),
  getCategoryPersonalization: espia("getCategoryPersonalization", { hidden: [] }),
  getMonthFlow: espia("getMonthFlow", null),
  getExpenseJars: espia("getExpenseJars", []),
  tryGenerateMonthlySnapshot: espia("tryGenerateMonthlySnapshot", undefined),
};

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => {
        llamadas.push("sesión");
        return { data: { user: sesion.usuario } };
      },
    },
  }),
}));
vi.mock("@/lib/time/user-time", () => ({
  userCurrentPeriod: () => s.userCurrentPeriod(),
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: () => s.getFxRates() }));
vi.mock("@/modules/financial-base/services/budget-service", () => ({
  ensureRecurringIncome: (...a: unknown[]) => s.ensureRecurringIncome(...a),
  getBudgetTotals: (...a: unknown[]) => s.getBudgetTotals(...a),
}));
vi.mock("@/modules/financial-base/services/derived-budget-service", () => ({
  syncDerivedBudget: (...a: unknown[]) => s.syncDerivedBudget(...a),
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  getRealTotals: (...a: unknown[]) => s.getRealTotals(...a),
  getRealHistory: (...a: unknown[]) => s.getRealHistory(...a),
  getEarliestTransactionDate: async () => null,
  listTransactions: (...a: unknown[]) => s.listTransactions(...a),
}));
vi.mock("@/modules/financial-base/services/categories-service", () => ({
  listCategories: () => s.listCategories(),
  listCategoryTree: (...a: unknown[]) => s.listCategoryTree(...a),
  getCategoryPersonalization: () => s.getCategoryPersonalization(),
  canPersonalizeCategories: () => s.canPersonalizeCategories(),
}));
vi.mock("@/modules/financial-base/services/suggestion-service", () => ({
  buildSuggestionIndex: () => s.buildSuggestionIndex(),
}));
vi.mock("@/modules/financial-base/services/templates-service", () => ({
  listTemplates: () => s.listTemplates(),
}));
vi.mock("@/modules/financial-base/services/accounts-service", () => ({
  listAccounts: () => s.listAccounts(),
}));
vi.mock("@/modules/financial-base/services/rules-service", () => ({
  listRules: () => s.listRules(),
}));
vi.mock("@/modules/financial-base/services/linkable-entities-service", () => ({
  listLinkableEntities: () => s.listLinkableEntities(),
}));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getBaseSummary: () => s.getBaseSummary(),
}));
vi.mock("@/modules/financial-base/services/liquidity-service", () => ({
  getLiquidityBalance: () => s.getLiquidityBalance(),
}));
vi.mock("@/modules/financial-base/services/month-flow-service", () => ({
  getMonthFlow: (...a: unknown[]) => s.getMonthFlow(...a),
}));
vi.mock("@/modules/financial-base/services/expense-jars-service", () => ({
  getExpenseJars: (...a: unknown[]) => s.getExpenseJars(...a),
}));
vi.mock("@/modules/financial-base/services/snapshot-service", () => ({
  tryGenerateMonthlySnapshot: (...a: unknown[]) => s.tryGenerateMonthlySnapshot(...a),
}));

/** El orden de siempre. Si cambia, cambió qué se carga o cuándo. */
const CARGA_COMPLETA = [
  "userCurrentPeriod",
  "ensureRecurringIncome",
  "syncDerivedBudget",
  "getBudgetTotals",
  "getRealTotals",
  "getRealHistory",
  "listTransactions",
  "listCategories",
  "listCategoryTree",
  "listCategoryTree",
  "buildSuggestionIndex",
  "listTemplates",
  "listAccounts",
  "listRules",
  "listLinkableEntities",
  "getBaseSummary",
  "getFxRates",
  "getLiquidityBalance",
  "canPersonalizeCategories",
  "getCategoryPersonalization",
  "getMonthFlow",
  "getExpenseJars",
  "tryGenerateMonthlySnapshot",
];

async function cargar() {
  const { loadBaseView } = await import("@/modules/financial-base/services/base-view");
  return loadBaseView();
}

/** La excepción con la que terminó la carga (o falla la prueba si no hubo). */
async function senal(): Promise<{ digest?: string }> {
  try {
    await cargar();
  } catch (err) {
    return err as { digest?: string };
  }
  throw new Error("se esperaba que la carga lanzara");
}

let consola: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  llamadas.length = 0;
  sesion.usuario = { id: "usuario-sintetico" };
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-sintetica");
  vi.stubEnv("MOBILE_DEMO_PREVIEW", "");
  consola = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  consola.mockRestore();
});

describe("loadBaseView · sin sesión", () => {
  it("redirige sin lanzar ninguna consulta ni pedir tasas de cambio", async () => {
    sesion.usuario = null;
    const err = await senal();
    expect(err.digest).toMatch(/^NEXT_REDIRECT;.*;\/login;/);
    expect(s.getFxRates).not.toHaveBeenCalled();
    expect(llamadas).toEqual(["sesión"]);
    expect(consola).not.toHaveBeenCalled();
  });

  it("el modo demo sigue cargando igual: ni siquiera mira la sesión", async () => {
    sesion.usuario = null;
    vi.stubEnv("MOBILE_DEMO_PREVIEW", "1");
    const view = await cargar();
    expect(view?.currency).toBe("USD");
    expect(llamadas).toEqual(CARGA_COMPLETA);
  });

  it("solo «1» enciende la demo, como en el layout de /m", async () => {
    sesion.usuario = null;
    vi.stubEnv("MOBILE_DEMO_PREVIEW", "true");
    expect((await senal()).digest).toMatch(/^NEXT_REDIRECT/);
    expect(llamadas).toEqual(["sesión"]);
  });
});

describe("loadBaseView · las señales de Next no son errores", () => {
  const casos = [
    ["redirect", () => redirect("/login"), /^NEXT_REDIRECT/],
    ["notFound", () => notFound(), /^NEXT_HTTP_ERROR_FALLBACK;404/],
  ] as const;

  for (const [nombre, lanzar, digest] of casos) {
    it(`un ${nombre} dentro de syncDerivedBudget sale hacia afuera y no se registra`, async () => {
      s.syncDerivedBudget.mockImplementationOnce(async () => lanzar());
      expect((await senal()).digest).toMatch(digest);
      expect(consola).not.toHaveBeenCalled();
      expect(llamadas).not.toContain("getFxRates");
    });

    it(`un ${nombre} dentro de ensureRecurringIncome también`, async () => {
      s.ensureRecurringIncome.mockImplementationOnce(async () => lanzar());
      expect((await senal()).digest).toMatch(digest);
      expect(llamadas).toEqual(["sesión", "userCurrentPeriod"]);
    });
  }

  it("una falla común del sync se registra y la vista carga igual", async () => {
    const falla = new Error("falla sintética");
    s.syncDerivedBudget.mockImplementationOnce(async () => {
      throw falla;
    });
    expect(await cargar()).not.toBeNull();
    expect(consola).toHaveBeenCalledWith("[loadBaseView] syncDerivedBudget falló:", falla);
  });

  it("una falla común de los ingresos recurrentes tampoco frena la vista", async () => {
    s.ensureRecurringIncome.mockImplementationOnce(async () => {
      throw new Error("falla sintética");
    });
    expect(await cargar()).not.toBeNull();
  });
});

describe("loadBaseView · con sesión", () => {
  it("carga lo mismo que siempre y en el mismo orden, con la sesión primero", async () => {
    await cargar();
    expect(llamadas).toEqual(["sesión", ...CARGA_COMPLETA]);
  });

  it("devuelve la misma vista", async () => {
    expect(await cargar()).toMatchSnapshot();
  });
});
