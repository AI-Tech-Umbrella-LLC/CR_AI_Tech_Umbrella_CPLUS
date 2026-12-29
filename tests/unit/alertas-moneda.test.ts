/**
 * El objetivo de una alerta de precio se pide en la moneda de la inversión y el proveedor cotiza en
 * dólares: se comparan en la misma moneda, al crear y en el barrido. Montos y tasa sintéticos
 * (₡500 por dólar).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const h = vi.hoisted(() => ({
  precio: 100,
  moneda: "USD",
  velas: [] as { openTime: number; high: number; low: number; close: number }[],
  creadas: [] as Record<string, unknown>[],
  avisos: [] as Record<string, unknown>[],
  alertas: [] as Record<string, unknown>[],
  tasasPedidas: 0,
}));
vi.mock("@/lib/market-data", () => ({
  getMarketPrice: async () => ({ price: h.precio, currency: h.moneda, cached: false }),
}));
vi.mock("@/lib/market-data/fx-rates", () => ({
  getFxRates: async () => {
    h.tasasPedidas++;
    return { USD: 1, CRC: 500, EUR: 0.8 };
  },
}));
vi.mock("@/lib/market-data/providers", () => ({ binanceVelas1m: async () => h.velas }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "h1",
  householdMemberIds: async () => ["u1"],
  householdWriteScope: async () => ["u1"],
}));
vi.mock("@/lib/notifications/preferences", () => ({
  getNotificationPrefs: async () => ({ inApp: true, email: false }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      insert: (fila: Record<string, unknown>) => {
        h.creadas.push(fila);
        return {
          select: () => ({ maybeSingle: async () => ({ data: { id: "a1" }, error: null }) }),
        };
      },
    }),
  }),
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (tabla: string) => {
      const filas = tabla === "price_alerts" ? h.alertas : [];
      const q = {
        select: () => q,
        eq: () => q,
        in: async () => ({ data: filas, error: null }),
        insert: async (fila: Record<string, unknown>) => {
          h.avisos.push(fila);
          return { error: null };
        },
        update: () => ({ eq: async () => ({ error: null }) }),
      };
      return q;
    },
  }),
}));

import { GET } from "@/app/api/investments/price-alerts/route";
import { precioPorUnidad } from "@/modules/wealth/engine/precio-por-unidad";
import { createInvestmentAlert } from "@/modules/wealth/services/price-alerts-service";

beforeEach(() => {
  h.precio = 100;
  h.moneda = "USD";
  h.velas = [];
  h.creadas = [];
  h.avisos = [];
  h.alertas = [];
  h.tasasPedidas = 0;
});

describe("crear", () => {
  const crear = (targetPrice: number, currency: string, holdingId: string | null = "i1") =>
    createInvestmentAlert({
      kind: "price",
      holdingId,
      symbol: "AAA",
      assetType: "accion",
      targetPrice,
      currency,
    });

  // El precio es 100 USD = ₡50.000.
  it.each([
    [45_000, "below"],
    [55_000, "above"],
    [50_500.75, "above"],
  ])("en colones, objetivo ₡%s con el activo a ₡50.000 → %s", async (objetivo, direction) => {
    expect((await crear(objetivo, "CRC")).ok).toBe(true);
    // Se guarda lo que escribió la persona, en su moneda.
    expect(h.creadas[0]).toMatchObject({ direction, target_price: objetivo, currency: "CRC" });
  });

  it("en colones, un objetivo igual al precio actual se rechaza y lo dice en colones", async () => {
    const r = await crear(50_000, "CRC");
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/^Elegí un precio distinto al actual \(50\D?000\)\.$/);
    expect(h.creadas).toHaveLength(0);
  });

  it.each([
    [95, "below"],
    [105, "above"],
  ])("en dólares, objetivo $%s → %s, sin pedir tasas", async (objetivo, direction) => {
    expect((await crear(objetivo, "USD")).ok).toBe(true);
    expect(h.creadas[0]).toMatchObject({ direction, target_price: objetivo, currency: "USD" });
    expect(h.tasasPedidas).toBe(0);
  });

  it("la del Asesor, sin inversión, sigue leyéndose en la moneda del precio", async () => {
    expect((await crear(105, "CRC", null)).ok).toBe(true);
    expect(h.creadas[0]).toMatchObject({ direction: "above" });
    expect(h.tasasPedidas).toBe(0);
  });
});

describe("el barrido", () => {
  const alerta = (campos: Record<string, unknown>) => ({
    id: "a1",
    user_id: "u1",
    household_id: "h1",
    kind: "price",
    holding_id: "i1",
    symbol: "AAA",
    asset_type: "accion",
    target_price: 55_000,
    currency: "CRC",
    direction: "above",
    years_threshold: null,
    trigger_date: null,
    active: true,
    one_shot: true,
    triggered_at: null,
    updated_at: "2026-12-20T12:00:00Z",
    ...campos,
  });
  const barrer = async () => {
    const res = await GET(
      new Request("http://localhost/api/investments/price-alerts?kinds=price", {
        headers: { "x-cron-secret": "secreto-de-prueba" },
      }),
    );
    return res.json();
  };
  beforeEach(() => vi.stubEnv("CRON_SECRET", "secreto-de-prueba"));
  afterEach(() => vi.unstubAllEnvs());

  // ₡55.000 = 110 USD · ₡45.000 = 90 USD.
  it.each([
    ["sube a ₡55.000", 55_000, "above", 109, 0],
    ["sube a ₡55.000", 55_000, "above", 111, 1],
    ["baja a ₡45.000", 45_000, "below", 91, 0],
    ["baja a ₡45.000", 45_000, "below", 89, 1],
  ])(
    "%s (%s, %s) con el activo a %s USD: avisos %s",
    async (_t, target_price, direction, precio, triggered) => {
      h.alertas = [alerta({ target_price, direction })];
      h.precio = precio;
      expect(await barrer()).toMatchObject({ ok: true, triggered });
      expect(h.avisos).toHaveLength(triggered);
    },
  );

  it("el aviso muestra el objetivo como lo escribió la persona", async () => {
    h.alertas = [alerta({})];
    h.precio = 111;
    await barrer();
    expect(h.avisos[0]!.title).toBe(`AAA alcanzó ${precioPorUnidad(111, "USD")}`);
    expect(h.avisos[0]!.body).toContain(`(tu alerta: ≥ ${precioPorUnidad(55_000, "CRC")})`);
  });

  it("cripto: un toque que se devolvió también se compara en la misma moneda", async () => {
    h.alertas = [alerta({ asset_type: "cripto" })];
    h.velas = [{ openTime: Date.now() - 60_000, high: 112, low: 99, close: 100 }];
    expect(await barrer()).toMatchObject({ triggered: 1, tocadas: 1 });
    expect(h.avisos[0]!.title).toBe(`AAA tocó ${precioPorUnidad(112, "USD")}`);
  });

  it("dos alertas del mismo activo, una en colones y otra en dólares: cada una en lo suyo", async () => {
    h.alertas = [
      alerta({ id: "crc" }), // ₡55.000 = 110 USD
      alerta({ id: "usd", target_price: 104, currency: "USD" }),
    ];
    h.precio = 105;
    expect(await barrer()).toMatchObject({ alerts: 2, triggered: 1 });
    expect(h.avisos.map((a) => a.related_id)).toEqual(["usd"]);
  });

  it("todo en dólares: igual que siempre y sin pedir tasas", async () => {
    h.alertas = [alerta({ target_price: 105, currency: "USD" })];
    h.precio = 106;
    expect(await barrer()).toMatchObject({ triggered: 1 });
    expect(h.tasasPedidas).toBe(0);
  });

  it("la del Asesor, sin inversión, sigue comparándose en la moneda del precio", async () => {
    h.alertas = [alerta({ holding_id: null, target_price: 105 })];
    h.precio = 104;
    expect(await barrer()).toMatchObject({ triggered: 0 });
    h.precio = 106;
    expect(await barrer()).toMatchObject({ triggered: 1 });
    expect(h.tasasPedidas).toBe(0);
  });
});
