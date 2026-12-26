/**
 * Un checkout abre una suscripción nueva: si la cuenta ya paga por la web sería un segundo
 * cobro, así que `crearCheckout` lo rechaza sin tocar Stripe.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const sessionsCreate = vi.hoisted(() => vi.fn(async () => ({ url: "https://pago" })));
const list = vi.hoisted(() =>
  vi.fn(async ({ lookup_keys }: { lookup_keys: string[] }) => ({
    data: lookup_keys.map((k) => ({ id: `price_${k}` })),
  })),
);
vi.mock("stripe", () => ({
  default: class {
    prices = { list };
    checkout = {
      sessions: {
        create: sessionsCreate,
        list: async () => ({ data: [], has_more: false }),
      },
    };
    customers = { create: async () => ({ id: "cus_nuevo" }) };
    subscriptions = { list: async () => ({ data: [], has_more: false }) };
  },
}));
let fila: Record<string, unknown> = {};
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => {
      const q = {
        select: () => q,
        update: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: fila }),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/referrals/service", () => ({
  attributeReferralFromCookie: async () => "sin_codigo",
}));
vi.mock("@/lib/referrals/aplicar", () => ({ referidoVigente: async () => false }));

import { crearCheckout, MENSAJE_YA_SUSCRITO } from "@/modules/account/services/checkout-service";

const BASE = {
  userId: "u1",
  email: "vos@correo.com",
  yaUsoPrueba: false,
  baseUrl: "https://app.test",
};

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  sessionsCreate.mockClear();
});

describe("crearCheckout con una suscripción web viva", () => {
  it("no abre otro pago", async () => {
    fila = { plan: "ess", stripe_subscription_id: "sub_1", stripe_customer_id: "cus_1" };
    const r = await crearCheckout({ ...BASE, plan: "progrupo" });
    expect(r).toEqual({ ok: false, motivo: "ya_suscrito", message: MENSAJE_YA_SUSCRITO });
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("con una suscripción vieja ya muerta (plan ninguno) sí abre el pago", async () => {
    fila = { plan: "ninguno", stripe_subscription_id: "sub_viejo", stripe_customer_id: "cus_1" };
    const r = await crearCheckout({ ...BASE, plan: "progrupo" });
    expect(r.ok).toBe(true);
    expect(sessionsCreate).toHaveBeenCalledTimes(1);
  });

  it("quien paga en la tienda no cuenta como suscripción web", async () => {
    fila = { plan: "ess", store_subscription_active: true, stripe_customer_id: "cus_1" };
    const r = await crearCheckout({ ...BASE, plan: "progrupo" });
    expect(r.ok).toBe(true);
  });
});
