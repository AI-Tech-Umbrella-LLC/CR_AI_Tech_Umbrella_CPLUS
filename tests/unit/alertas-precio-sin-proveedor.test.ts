/**
 * Alertas de precio con los proveedores caídos. `getMarketPrice` devuelve entonces el último precio
 * guardado, marcado con `asOf`: ni decide para qué lado avisa una alerta nueva ni dispara una que
 * ya existe. Precios sintéticos.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

type Precio = { price: number; currency: string; cached: boolean; asOf?: string } | null;
const h = vi.hoisted(() => ({
  precio: null as Precio,
  creadas: [] as Record<string, unknown>[],
  avisos: [] as Record<string, unknown>[],
  disparadas: 0,
  alertas: [] as Record<string, unknown>[],
}));
vi.mock("@/lib/market-data", () => ({ getMarketPrice: async () => h.precio }));
vi.mock("@/lib/market-data/providers", () => ({ binanceVelas1m: async () => [] }));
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
      const q = {
        select: () => q,
        eq: () => q,
        in: async () => ({ data: h.alertas, error: null }),
        insert: async (fila: Record<string, unknown>) => {
          h.avisos.push(fila);
          return { error: null };
        },
        update: () => {
          if (tabla === "price_alerts") h.disparadas++;
          return { eq: async () => ({ error: null }) };
        },
      };
      return q;
    },
  }),
}));

import { GET } from "@/app/api/investments/price-alerts/route";
import { createInvestmentAlert } from "@/modules/wealth/services/price-alerts-service";

const enVivo = (price: number): Precio => ({ price, currency: "USD", cached: false });
const guardado = (price: number): Precio => ({
  price,
  currency: "USD",
  cached: true,
  asOf: "2026-12-18T21:17:00Z",
});

beforeEach(() => {
  h.creadas = [];
  h.avisos = [];
  h.disparadas = 0;
  h.alertas = [];
});

describe("crear una alerta de precio", () => {
  const crear = (assetType: string) =>
    createInvestmentAlert({
      kind: "price",
      symbol: "AAA",
      assetType,
      targetPrice: 105,
      currency: "USD",
    });

  // El real está en 110 y el guardado en 100: con el guardado, 105 quedaba «sube a», y al volver el
  // proveedor (110 ≥ 105) se disparaba sola.
  it.each(["accion", "etf", "cripto"])(
    "%s con solo el precio guardado: no se crea",
    async (tipo) => {
      h.precio = guardado(100);
      const r = await crear(tipo);
      expect(r).toEqual({
        ok: false,
        message: "No pudimos leer el precio ahora. Probá de nuevo en un momento.",
      });
      expect(h.creadas).toHaveLength(0);
    },
  );

  it("con el precio en vivo queda para el lado correcto", async () => {
    h.precio = enVivo(110);
    expect(await crear("accion")).toEqual({ ok: true, id: "a1" });
    expect(h.creadas[0]).toMatchObject({ direction: "below", target_price: 105 });
  });

  it("un precio en vivo servido desde el caché también vale: no lleva asOf", async () => {
    h.precio = { price: 100, currency: "USD", cached: true };
    expect((await crear("accion")).ok).toBe(true);
    expect(h.creadas[0]).toMatchObject({ direction: "above" });
  });
});

describe("el barrido", () => {
  const alerta = (asset_type: string) => ({
    id: "a1",
    user_id: "u1",
    household_id: "h1",
    kind: "price",
    holding_id: null,
    symbol: "AAA",
    asset_type,
    target_price: 105,
    currency: "USD",
    direction: "above",
    years_threshold: null,
    trigger_date: null,
    active: true,
    one_shot: true,
    triggered_at: null,
    updated_at: "2026-12-20T12:00:00Z",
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

  it.each(["accion", "etf", "cripto"])(
    "%s: un precio guardado que cruza el objetivo no dispara ni gasta la alerta",
    async (tipo) => {
      h.alertas = [alerta(tipo)];
      h.precio = guardado(110);
      expect(await barrer()).toMatchObject({ ok: true, alerts: 1, symbols: 0, triggered: 0 });
      expect(h.avisos).toHaveLength(0);
      expect(h.disparadas).toBe(0);
    },
  );

  it("con el precio en vivo dispara como siempre", async () => {
    h.alertas = [alerta("accion")];
    h.precio = enVivo(110);
    expect(await barrer()).toMatchObject({ ok: true, symbols: 1, triggered: 1 });
    expect(h.avisos).toHaveLength(1);
    expect(h.disparadas).toBe(1);
  });
});
