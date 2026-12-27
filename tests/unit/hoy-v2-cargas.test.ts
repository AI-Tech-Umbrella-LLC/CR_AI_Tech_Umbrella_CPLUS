/**
 * Qué carga Hoy (`/m`) en cada camino. Se ejecuta la página de verdad con sus lectores simulados y
 * se anota a cuáles llama.
 *
 * El defecto que fija: con el shell v2 encendido, la página esperaba también lo de la pantalla
 * anterior (el panel completo, las 9 fichas, los movimientos recientes, la liquidez, los frascos y
 * la configuración) antes de pintar una que no usa nada de eso.
 */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  llamadas: [] as string[],
  libre: null as unknown,
  /** Los lectores que no contestan nunca: si la página los espera, no termina. */
  colgados: new Set<string>(),
}));

/** Un lector simulado: anota su nombre y contesta `valor()`. */
const lector = vi.hoisted(() => (nombre: string, valor: () => unknown) => () => {
  f.llamadas.push(nombre);
  return f.colgados.has(nombre) ? new Promise(() => {}) : Promise.resolve().then(valor);
});

const USUARIO = { id: "usuario-sintetico", email: "ana@ejemplo.test", user_metadata: {} };
const VISTA = {
  tree: [],
  composerTree: [],
  categories: [],
  suggestions: [],
  incomeTree: [],
  accounts: [],
  categoryNames: {},
  currency: "CRC",
};
const PLAN = { hero: { title: "Pagá la tarjeta", impact: { label: "₡1" }, kind: "deuda" } };
const PASOS = [{ id: "presupuesto" }];
const LECTURA = {
  proposals: [],
  sinMonto: [
    {
      id: "p1",
      merchant: "Comercio de prueba",
      occurredOn: "2026-12-18",
      hora: "3:37 p. m.",
      currency: "CRC",
    },
  ],
};
const HOY = "2026-12-18";

vi.mock("@/lib/auth/session", async (real) => ({
  ...(await real<object>()),
  getUser: async () => USUARIO,
}));
vi.mock("@/lib/time/user-time", async (real) => ({
  ...(await real<object>()),
  userToday: async () => HOY,
  userHour: async () => 9,
  userCurrentPeriod: async () => ({ year: 2026, month: 12 }),
}));
vi.mock("@/modules/dashboard", () => ({
  getDashboardData: lector("panel", () => ({
    name: "Ana",
    panel: { pillars: [] },
    insights: { nextBestAction: "" },
  })),
  getHomeCardsData: lector("fichas", () => null),
  getNombreDelPanel: lector("nombre", () => "Ana"),
}));
vi.mock("@/modules/financial-base", async (real) => ({
  ...(await real<object>()),
  listTransactions: lector("recientes", () => []),
  getLibreParaGastar: lector("libre", () => {
    if (f.libre instanceof Error) throw f.libre;
    return f.libre;
  }),
}));
vi.mock("@/modules/financial-base/services/base-view", () => ({
  loadBaseView: lector("vista del mes", () => VISTA),
}));
vi.mock("@/modules/financial-base/services/ingest-proposals-view", () => ({
  leerPagosPorRevisar: lector("pagos por revisar", () => LECTURA),
}));
vi.mock("@/modules/financial-base/services/liquidity-service", () => ({
  getLiquidityAfterByTxn: lector("liquidez", () => null),
}));
vi.mock("@/modules/financial-base/services/expense-jars-service", () => ({
  getExpenseJarsAsOf: lector("frascos", () => []),
}));
vi.mock("@/modules/setup", () => ({
  SetupHub: () => null,
  getSetupProgress: lector("configuración", () => PASOS),
}));
vi.mock("@/modules/actions", () => ({ getActionPlan: lector("acción", () => PLAN) }));
// `cuentaSinDatos` decide entre las dos pantallas v2: acá lo dice el dato de prueba.
vi.mock("@/app/(mobile)/m/lib/hoy-panel-v2", async (real) => ({
  ...(await real<object>()),
  cuentaSinDatos: (l: { vacia?: boolean }) => Boolean(l.vacia),
}));

const { default: Hoy } = await import("@/app/(mobile)/m/(app)/page");
const { HoyPanelV2 } = await import("@/app/(mobile)/m/components/v2/hoy-panel-v2");
const { HoyArranqueV2 } = await import("@/app/(mobile)/m/components/v2/hoy-arranque-v2");
const { MHomeCarousel } = await import("@/app/(mobile)/m/components/home-carousel");
const { pagosDeLaPantalla } = await import("@/app/(mobile)/m/lib/pagos-por-revisar-datos");

/** Las propiedades con las que la página monta un componente; `null` si no lo monta. */
function propsDe(nodo: ReactNode, tipo: unknown): Record<string, unknown> | null {
  if (Array.isArray(nodo)) {
    for (const n of nodo) {
      const p = propsDe(n as ReactNode, tipo);
      if (p) return p;
    }
    return null;
  }
  if (!isValidElement(nodo)) return null;
  const el = nodo as ReactElement<{ children?: ReactNode }>;
  return el.type === tipo
    ? (el.props as Record<string, unknown>)
    : propsDe(el.props.children, tipo);
}

const abrir = async (shell: "0" | "1") => {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", shell);
  return Hoy();
};

const DE_V2 = ["acción", "libre", "nombre", "pagos por revisar", "vista del mes"];
const DE_LA_ANTERIOR = [
  "acción",
  "configuración",
  "fichas",
  "frascos",
  "liquidez",
  "panel",
  "recientes",
  "vista del mes",
];
const llamadas = () => [...f.llamadas].sort();
const porRevisar = () => pagosDeLaPantalla(LECTURA as never, VISTA as never, HOY);

beforeEach(() => {
  f.llamadas.length = 0;
  f.colgados.clear();
  vi.stubEnv("MOBILE_DEMO_PREVIEW", "");
});

describe("Hoy con el shell v2", () => {
  it("el panel llama solo lo que usa, y recibe los mismos datos", async () => {
    f.libre = { monto: 1 };
    const p = propsDe(await abrir("1"), HoyPanelV2);
    expect(llamadas()).toEqual(DE_V2);
    expect(p).toEqual({
      libre: f.libre,
      hoyISO: HOY,
      inicial: "A",
      porRevisar: porRevisar(),
      accion: { titulo: "Pagá la tarjeta" },
    });
    expect(porRevisar().pagos).toHaveLength(1);
  });

  it("una cuenta sin datos suma solo la configuración, que es lo que muestra", async () => {
    f.libre = { vacia: true };
    const p = propsDe(await abrir("1"), HoyArranqueV2);
    expect(llamadas()).toEqual([...DE_V2, "configuración"].sort());
    expect(p).toEqual({
      progreso: PASOS,
      hoyISO: HOY,
      inicial: "A",
      porRevisar: porRevisar(),
    });
  });

  it("aunque lo de la pantalla anterior no conteste nunca, el panel sale", async () => {
    f.libre = { monto: 1 };
    for (const l of ["panel", "fichas", "recientes", "liquidez", "frascos", "configuración"])
      f.colgados.add(l);
    expect(propsDe(await abrir("1"), HoyPanelV2)).not.toBeNull();
  });

  it.each([
    ["contesta vacío", null],
    ["falla", new Error("sin base")],
  ])("si «libre para gastar» %s, la pantalla anterior carga lo de siempre", async (_n, libre) => {
    f.libre = libre;
    const salida = await abrir("1");
    expect(propsDe(salida, MHomeCarousel)).not.toBeNull();
    // Cada lector UNA vez: lo que las dos pantallas comparten no se vuelve a pedir.
    expect(llamadas()).toEqual([...new Set([...DE_V2, ...DE_LA_ANTERIOR])].sort());
    // Y lo de la anterior recién después de saber que hace falta.
    expect(f.llamadas.indexOf("panel")).toBeGreaterThan(f.llamadas.indexOf("libre"));
  });
});

describe("Hoy con el shell v2 apagado", () => {
  it("carga lo de siempre, y nada de v2", async () => {
    f.libre = { monto: 1 };
    const salida = await abrir("0");
    expect(propsDe(salida, MHomeCarousel)).not.toBeNull();
    expect(propsDe(salida, HoyPanelV2)).toBeNull();
    expect(llamadas()).toEqual(DE_LA_ANTERIOR);
  });
});
