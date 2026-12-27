/**
 * «Tu ruta» (H-11) va detrás de `NEXT_PUBLIC_RUTA`. Apagada, la página no pinta la sección ni
 * importa su código. Encendida, los datos salen de los servicios de siempre, y si el plan no se
 * puede calcular la sección no aparece.
 */
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cargarEntrada: vi.fn(),
  getActionPlan: vi.fn(),
  listHoldings: vi.fn(),
  getPortfolioReport: vi.fn(),
  warn: vi.fn(),
}));
vi.mock("server-only", () => ({}));

vi.mock("@/app/(mobile)/m/components/v2/ruta-entrada-v2", () => {
  h.cargarEntrada();
  return { entradaDeLaRuta: () => "SECCION-DE-LA-RUTA" };
});
vi.mock("@/app/(mobile)/m/lib/hoy-progreso-datos", () => ({ getHoyProgresoV2: async () => ({}) }));
vi.mock("@/app/(mobile)/m/lib/inicial-v2", () => ({ inicialDeLaCuenta: async () => "A" }));
vi.mock("@/app/(mobile)/m/components/v2/hoy-progreso-v2", () => ({
  HoyProgresoV2: ({ ruta }: { ruta?: unknown }) => `progreso:${String(ruta)}`,
}));
vi.mock("@/app/(mobile)/m/components/home-add-launcher", () => ({ HomeAddLauncher: () => null }));
vi.mock("@/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: () => null }));
vi.mock("@/app/(mobile)/m/components/v2/accion-v2", () => ({ AccionV2: () => null }));
vi.mock("@/app/(mobile)/m/components/v2/hoy-acciones-v2", () => ({ HoyAccionesV2: () => null }));
vi.mock("@/app/(mobile)/m/(app)/mis-acciones/acciones-manager", () => ({
  AccionesManager: () => null,
}));
vi.mock("@/modules/actions", () => ({}));
vi.mock("@/modules/wealth", () => ({ SurplusDecision: () => null }));
vi.mock("@/lib/auth/session", () => ({ getUser: async () => ({ id: "u1" }) }));

vi.mock("@/lib/logger", () => ({ logger: { warn: h.warn, error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/auth/crecimiento", () => ({ tieneCrecimiento: async () => true }));
vi.mock("@/modules/wealth/services/portfolio-service", () => ({
  getPortfolioReport: h.getPortfolioReport,
}));
vi.mock("@/modules/actions/services/actions-service", () => ({ getActionPlan: h.getActionPlan }));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getDisplayCurrency: async () => "CRC",
  getBaseSummary: async () => ({
    indicators: { freeCashflow: 200_000, incomeMonthly: 1_000_000 },
    indicadoresDe: { periodo: { year: 2026, month: 12 }, estado: "actual", etiqueta: null },
  }),
}));
vi.mock("@/modules/wealth/services/fund-sizing-service", () => ({
  getDefenseFundsReport: async () => ({
    activeFund: "done",
    emergency: { gap: 0 },
    peace: { gap: 0 },
    currency: "CRC",
  }),
}));
vi.mock("@/modules/wealth/services/holdings-service", () => ({ listHoldings: h.listHoldings }));

import MisAcciones from "@/app/(mobile)/m/(app)/mis-acciones/page";
import { RutaV2 } from "@/app/(mobile)/m/components/v2/ruta-v2";
import { getRutaV2 } from "@/app/(mobile)/m/lib/ruta-datos";

const M = "src/app/(mobile)/m";
const leer = (ruta: string) => readFileSync(ruta, "utf8");
const progreso = async () =>
  renderToStaticMarkup(
    (await MisAcciones({ searchParams: Promise.resolve({ tab: "progreso" }) })) as ReactElement,
  );
const planEn = (level: number, blockers: string[] = []) => ({
  stage: { level, label: "Etapa de prueba", blockers },
  currency: "CRC",
  inputs: { surplus: 200_000, expensiveDebt: null, fundsCovered: true },
});

const portafolio = (...valores: number[]) => ({
  analytics: {
    totalPortfolioValue: valores.reduce((s, v) => s + v, 0),
    holdingsWithPerformance: valores.map((currentValue, i) => ({ symbol: `P${i}`, currentValue })),
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
  h.getPortfolioReport.mockResolvedValue(portafolio(400, 300, 300));
  h.listHoldings.mockResolvedValue([]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("la bandera", () => {
  // Va primero: comprueba que el módulo de la sección ni siquiera se importó.
  it.each(["", "0", "true", " 1"])("con «%s» no enciende nada", async (valor) => {
    vi.stubEnv("NEXT_PUBLIC_RUTA", valor);
    expect(await progreso()).toContain("progreso:undefined");
    expect(h.cargarEntrada).not.toHaveBeenCalled();
    expect(h.getActionPlan).not.toHaveBeenCalled();
  });

  it("la página compara la variable literal y no importa la sección de entrada", () => {
    const pagina = leer(`${M}/(app)/mis-acciones/page.tsx`);
    expect(pagina).toContain('process.env.NEXT_PUBLIC_RUTA === "1"');
    expect(pagina).not.toMatch(/^import .*\/ruta-/m);
    expect(leer(`${M}/components/v2/hoy-progreso-v2.tsx`)).not.toMatch(/^import .*\/ruta-/m);
  });

  it("encendida, la página pide la sección", async () => {
    vi.stubEnv("NEXT_PUBLIC_RUTA", "1");
    expect(await progreso()).toContain("progreso:SECCION-DE-LA-RUTA");
  });
});

describe("los datos", () => {
  it("confirma la etapa 4 con las posiciones, y la 5 con el portafolio; cada una solo cuando toca", async () => {
    h.getActionPlan.mockResolvedValue(planEn(4, ["Falta: un aporte"]));
    expect((await getRutaV2())?.avance).toBe("Etapa 4 de 5");
    expect(h.getPortfolioReport).not.toHaveBeenCalled();

    h.listHoldings.mockResolvedValue([{ isRecurring: true, monthlyContribution: 50_000 }]);
    expect(await getRutaV2()).toBeNull();

    h.listHoldings.mockClear();
    h.getActionPlan.mockResolvedValue(planEn(5));
    expect((await getRutaV2())?.avance).toBe("Las cinco cumplidas");
    expect(h.listHoldings).not.toHaveBeenCalled();

    // El aviso de concentración se descartó en la campana: el plan ya no lo trae.
    h.getPortfolioReport.mockResolvedValue(portafolio(800, 200));
    expect(await getRutaV2()).toBeNull();
  });

  it("si el plan o su confirmación fallan, no hay sección ni error", async () => {
    h.getActionPlan.mockRejectedValueOnce(new Error("sin plan"));
    expect(await getRutaV2()).toBeNull();
    h.getActionPlan.mockResolvedValue(planEn(5));
    h.getPortfolioReport.mockRejectedValueOnce(new Error("sin precios"));
    expect(await getRutaV2()).toBeNull();
    expect(h.warn).toHaveBeenCalledTimes(2);
  });

  it("si el plan no llega a tiempo, no hay sección", async () => {
    vi.useFakeTimers();
    h.getActionPlan.mockReturnValue(new Promise(() => {}));
    const pedida = getRutaV2();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await pedida).toBeNull();
  });

  it("solo lectura y con la sesión de la persona", () => {
    const datos = leer(`${M}/lib/ruta-datos.ts`);
    expect(datos).toContain('import "server-only"');
    expect(datos).not.toMatch(/service-role|createServiceRole|\.insert\(|\.update\(|\.upsert\(/);
  });
});

describe("la sección", () => {
  it("dice la etapa y qué falta, y lleva un solo enlace", async () => {
    h.getActionPlan.mockResolvedValue(planEn(4, ["Falta: un aporte"]));
    const html = renderToStaticMarkup(<RutaV2 vm={(await getRutaV2())!} />);
    expect(html).toContain("Tu ruta");
    expect(html).toContain("Etapa 4 de 5");
    expect(html).toContain("₡200.000");
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/m/inversiones?administrar=1"');
  });

  it("solo usa clases del kit v2", () => {
    const src = leer(`${M}/components/v2/ruta-v2.tsx`);
    expect(src).not.toMatch(/className="(?!mkv?-)/);
    expect(src).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
});
