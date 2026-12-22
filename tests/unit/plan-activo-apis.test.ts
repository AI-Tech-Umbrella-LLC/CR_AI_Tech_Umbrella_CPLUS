/**
 * Las APIs que consultan proveedores de precios PAGOS exigen un plan activo del lado del
 * servidor (`assertPlanActivo`, plan EFECTIVO). Antes bastaba la sesión: una cuenta sin plan las
 * llamaba directo aunque ninguna pantalla se lo mostrara.
 *
 * Los caminos de cron (`/api/investments/snapshot` con su secreto, por GET o POST) no tienen
 * sesión y no pasan por el chequeo: tienen que seguir funcionando igual.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  plan: "ninguno" as string | null,
  precios: 0,
  barridos: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return { ...actual, cache: <T>(fn: T) => fn };
});
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
  requireUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}) }));
vi.mock("@/lib/auth/effective-plan", () => ({ readEffectivePlan: async () => h.plan }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ ok: true }),
  RATE_LIMITS: { marketData: {}, default: {} },
}));
vi.mock("@/lib/security/cors", () => ({
  corsHeaders: () => ({}),
  assertTrustedOrigin: () => true,
}));
vi.mock("@/lib/market-data", () => ({
  isValidSymbol: () => true,
  getMarketPrice: async () => {
    h.precios++;
    return { price: 1 };
  },
  searchSymbols: async () => {
    h.precios++;
    return [];
  },
}));
vi.mock("@/modules/wealth/services/portfolio-service", () => ({
  getPortfolioReport: async () => {
    h.precios++;
    return { analytics: { totalPortfolioValue: 1, totalCostBasis: 1 }, currency: "USD" };
  },
}));
vi.mock("@/modules/wealth/services/snapshot-service", () => ({
  getSnapshotHistory: async () => [],
  generateAndSaveSnapshot: async () => ({}),
  generatePortfolioSnapshotsForAllUsers: async () => {
    h.barridos++;
    return { usuarios: 1 };
  },
  generateSnapshotForUserCron: async () => ({}),
}));
vi.mock("@/modules/wealth/services/investment-insights", () => ({
  getInvestmentInsights: async () => [],
}));
vi.mock("@/modules/rich-life/services/rich-life-service", () => ({
  getRichLifeSummary: async () => ({ snapshot: { indicators: { netWorth: 1 } } }),
}));
vi.mock("@/lib/ai/investment-report", () => ({
  generateInvestmentReport: async () => {
    h.precios++;
    return {};
  },
  getLatestInvestmentReport: async () => null,
}));

import { GET as precio } from "@/app/api/market-price/route";
import { GET as buscar } from "@/app/api/market-price/search/route";
import { GET as portafolio } from "@/app/api/investments/portfolio/route";
import { GET as reporteVer, POST as reporteGenerar } from "@/app/api/investments/report/route";
import { GET as snapCron, POST as snapPost } from "@/app/api/investments/snapshot/route";

const u = (p: string) => `http://localhost${p}`;
const CON_SESION = [
  [
    "GET /api/market-price",
    () => precio(new Request(u("/api/market-price?symbol=AAPL&type=stock"))),
  ],
  ["GET /api/market-price/search", () => buscar(new Request(u("/api/market-price/search?q=AAPL")))],
  [
    "GET /api/investments/portfolio",
    () => portafolio(new Request(u("/api/investments/portfolio"))),
  ],
  [
    "POST /api/investments/report",
    () => reporteGenerar(new Request(u("/api/investments/report"), { method: "POST" })),
  ],
  ["GET /api/investments/report", () => reporteVer(new Request(u("/api/investments/report")))],
  [
    "POST /api/investments/snapshot (sesión)",
    () => snapPost(new Request(u("/api/investments/snapshot"), { method: "POST" })),
  ],
] as const;

beforeEach(() => {
  h.plan = "ninguno";
  h.precios = 0;
  h.barridos = 0;
  process.env.CRON_SECRET = "secreto";
});

describe("con sesión", () => {
  it.each(CON_SESION)("%s sin plan activo → 403 y no consulta precios", async (_n, llamar) => {
    const res = await llamar();
    expect(res.status).toBe(403);
    expect(h.precios).toBe(0);
  });

  it.each(CON_SESION)("%s heredero del hogar (plan efectivo max) → pasa", async (_n, llamar) => {
    h.plan = "max";
    expect((await llamar()).status).toBe(200);
  });

  it.each(CON_SESION)(
    "%s con Essential o Essential+ (sin Crecimiento) → 403",
    async (_n, llamar) => {
      for (const plan of ["ess", "essplus"]) {
        h.plan = plan;
        expect((await llamar()).status, plan).toBe(403);
      }
      expect(h.precios).toBe(0);
    },
  );

  it("con Esencial+ también: los precios son de todo plan con Crecimiento", async () => {
    h.plan = "esencial";
    expect((await precio(new Request(u("/api/market-price?symbol=AAPL&type=stock")))).status).toBe(
      200,
    );
  });

  it("si el plan no se puede saber, cierra (cae a «ninguno»)", async () => {
    h.plan = null;
    expect((await precio(new Request(u("/api/market-price?symbol=AAPL&type=stock")))).status).toBe(
      403,
    );
  });
});

describe("los crons, sin sesión, no pasan por el chequeo", () => {
  it("GET /api/investments/snapshot del cron de Vercel (Bearer) sigue barriendo", async () => {
    const res = await snapCron(
      new Request(u("/api/investments/snapshot"), { headers: { authorization: "Bearer secreto" } }),
    );
    expect(res.status).toBe(200);
    expect(h.barridos).toBe(1);
  });

  it("POST /api/investments/snapshot con X-Cron-Secret sigue barriendo", async () => {
    const res = await snapPost(
      new Request(u("/api/investments/snapshot"), {
        method: "POST",
        headers: { "x-cron-secret": "secreto" },
      }),
    );
    expect(res.status).toBe(200);
    expect(h.barridos).toBe(1);
  });
});
