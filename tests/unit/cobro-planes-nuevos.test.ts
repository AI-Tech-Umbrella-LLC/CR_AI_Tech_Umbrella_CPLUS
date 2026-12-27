/**
 * M2 · Cobro de los planes nuevos (Essential, Essential+, Pro y Max, que por dentro es `wealth`):
 *
 *  1. Tiendas: cada producto nuevo de Play (`cartera_ess:anual`) y de Apple (`cartera_ess_anual`)
 *     da su plan y su período; los entitlements de RevenueCat también. Los de antes no cambian.
 *  2. Cruces entre planes anteriores y nuevos: subir entra ya, bajar espera a la renovación.
 *  3. Stripe: todas las lookup_keys, de lista y con código (`_ref`), dan plan y período.
 *  4. Checkout: solo abre el pago de un plan que hoy está a la venta, y /empezar/pagar
 *     preselecciona el plan recomendado según la bandera.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const list = vi.hoisted(() =>
  vi.fn(async (_p: { lookup_keys: string[] }) => ({ data: [] as { id: string }[] })),
);
const sessionsCreate = vi.hoisted(() => vi.fn(async (_p: unknown) => ({ url: "https://pago" })));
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
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => {
      const q = {
        select: () => q,
        update: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { stripe_customer_id: "cus_1" } }),
      };
      return q;
    },
  }),
}));
const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/auth/session", () => ({
  getUser: async () => ({ id: "u1", email: "vos@correo.com" }),
}));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));
vi.mock("@/modules/account/services/subscription-service", () => ({
  getEstadoSuscripcion: async () => ({ plan: "ninguno", origen: null, finDePrueba: null }),
}));

import {
  cambioDiferido,
  planDeEntitlements,
  planDeProducto,
  productoDeTienda,
} from "@/lib/billing/store-products";
import {
  LOOKUP_KEY,
  LOOKUP_KEY_REFERIDO,
  periodoDeSuscripcion,
  planDeSuscripcion,
} from "@/lib/billing/stripe";
import { crearCheckout } from "@/modules/account/services/checkout-service";
import PagarPage from "@/app/empezar/pagar/page";

const NUEVOS = ["ess", "essplus", "progrupo", "wealth"] as const;

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "");
  list.mockReset();
  list.mockImplementation(async ({ lookup_keys }) => ({
    data: lookup_keys.map((k) => ({ id: `price_${k}` })),
  }));
  sessionsCreate.mockClear();
  redirect.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("tiendas · productos nuevos", () => {
  it.each(NUEVOS)("Play %s: el período sale del base plan", (plan) => {
    expect(productoDeTienda(`cartera_${plan}:mensual`)).toEqual({ plan, periodo: "mensual" });
    expect(productoDeTienda(`cartera_${plan}:anual`)).toEqual({ plan, periodo: "anual" });
  });

  it.each(NUEVOS)("Apple %s: un producto por período", (plan) => {
    expect(productoDeTienda(`cartera_${plan}_mensual`)).toEqual({ plan, periodo: "mensual" });
    expect(productoDeTienda(`cartera_${plan}_anual`)).toEqual({ plan, periodo: "anual" });
  });

  it("el caso del plan: cartera_ess:anual → ess anual; cartera_ess:mensual → ess mensual", () => {
    expect(productoDeTienda("cartera_ess:anual")).toEqual({ plan: "ess", periodo: "anual" });
    expect(productoDeTienda("cartera_ess:mensual")).toEqual({ plan: "ess", periodo: "mensual" });
  });

  it("los entitlements de RevenueCat se llaman como el plan", () => {
    for (const plan of NUEVOS) expect(planDeEntitlements([plan])).toBe(plan);
    expect(planDeEntitlements(["pro"])).toBe("pro");
    expect(planDeEntitlements(["vip"])).toBeNull();
  });

  it("los productos de antes siguen dando su plan", () => {
    expect(planDeProducto("cartera_proplus_mensual:anual")).toBe("pro");
    expect(planDeProducto("cartera_esencial_anual")).toBe("esencial");
    expect(planDeProducto("cartera_maxplus_mensual")).toBe("max");
  });

  it("un id parecido pero no nuestro → null", () => {
    expect(productoDeTienda("cartera_essential:mensual")).toBeNull();
    expect(productoDeTienda("cartera_wealthplus_mensual")).toBeNull();
  });
});

describe("tiendas · cruces entre planes anteriores y nuevos (PLAN_RANK)", () => {
  it("de Pro+ (anterior) a Essential+ es bajar: diferido", () => {
    expect(cambioDiferido("cartera_proplus_mensual:mensual", "cartera_essplus:mensual")).toBe(true);
    expect(cambioDiferido("cartera_proplus_anual", "cartera_essplus_mensual")).toBe(true);
  });

  it("de Esencial+ (anterior) a Essential es bajar: diferido", () => {
    expect(cambioDiferido("cartera_esencial_mensual", "cartera_ess_mensual")).toBe(true);
  });

  it("de Max+ (anterior) al Pro nuevo es subir: entra ya", () => {
    expect(cambioDiferido("cartera_maxplus_mensual:mensual", "cartera_progrupo:mensual")).toBe(
      false,
    );
  });

  it("entre nuevos: Essential → Essential+ sube; Pro → Max sube; Max → Pro baja", () => {
    expect(cambioDiferido("cartera_ess:mensual", "cartera_essplus:mensual")).toBe(false);
    expect(cambioDiferido("cartera_progrupo_mensual", "cartera_wealth_mensual")).toBe(false);
    expect(cambioDiferido("cartera_wealth:mensual", "cartera_progrupo:mensual")).toBe(true);
  });

  it("mismo plan nuevo, otro período: diferido", () => {
    expect(cambioDiferido("cartera_essplus:mensual", "cartera_essplus:anual")).toBe(true);
    expect(cambioDiferido("cartera_progrupo_anual", "cartera_progrupo_mensual")).toBe(true);
  });
});

function sub(price: Record<string, unknown>) {
  return { items: { data: [{ price }] } } as never;
}

describe("stripe · lookup_keys de los planes nuevos", () => {
  it.each(NUEVOS)("%s: mensual y anual de lista", (plan) => {
    expect(planDeSuscripcion(sub({ lookup_key: LOOKUP_KEY[plan].mensual }))).toBe(plan);
    expect(planDeSuscripcion(sub({ lookup_key: LOOKUP_KEY[plan].anual }))).toBe(plan);
    expect(periodoDeSuscripcion(sub({ lookup_key: LOOKUP_KEY[plan].anual }))).toBe("anual");
  });

  it.each(NUEVOS)("%s: con código de referido (`_ref`)", (plan) => {
    expect(LOOKUP_KEY_REFERIDO[plan].anual).toBe(`carteraplus_${plan}_anual_ref`);
    expect(planDeSuscripcion(sub({ lookup_key: LOOKUP_KEY_REFERIDO[plan].mensual }))).toBe(plan);
    expect(planDeSuscripcion(sub({ lookup_key: LOOKUP_KEY_REFERIDO[plan].anual }))).toBe(plan);
    expect(periodoDeSuscripcion(sub({ lookup_key: LOOKUP_KEY_REFERIDO[plan].mensual }))).toBe(
      "mensual",
    );
  });

  it("las keys de los planes anteriores no cambian", () => {
    expect(planDeSuscripcion(sub({ lookup_key: "carteraplus_pro_anual" }))).toBe("pro");
    expect(planDeSuscripcion(sub({ lookup_key: "carteraplus_pro_anual_ref" }))).toBeNull();
  });
});

const BASE = {
  userId: "u1",
  email: "vos@correo.com",
  yaUsoPrueba: false,
  baseUrl: "https://app.test",
};

describe("checkout · solo lo que está a la venta", () => {
  it("con la bandera apagada, un plan nuevo no abre el pago", async () => {
    const r = await crearCheckout({ ...BASE, plan: "essplus", periodo: "anual" });
    expect(r.ok).toBe(false);
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });

  it("con la bandera encendida: Essential+ anual cobra su key, con los 14 días de prueba", async () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
    const r = await crearCheckout({ ...BASE, plan: "essplus", periodo: "anual" });
    expect(r).toMatchObject({ ok: true, url: "https://pago" });
    expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual(["carteraplus_essplus_anual"]);
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [{ price: "price_carteraplus_essplus_anual", quantity: 1 }],
        subscription_data: expect.objectContaining({
          trial_period_days: 14,
          metadata: expect.objectContaining({ plan: "essplus", periodo: "anual" }),
        }),
      }),
      { idempotencyKey: expect.any(String) },
    );
  });

  it("con la bandera encendida, un plan anterior ya no abre el pago", async () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
    const r = await crearCheckout({ ...BASE, plan: "pro", periodo: "mensual" });
    expect(r.ok).toBe(false);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("Max: con la bandera apagada no abre el pago", async () => {
    expect((await crearCheckout({ ...BASE, plan: "wealth" })).ok).toBe(false);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it.each(["mensual", "anual"] as const)(
    "Max %s: con la bandera encendida cobra su key",
    async (periodo) => {
      vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
      const r = await crearCheckout({ ...BASE, plan: "wealth", periodo });
      expect(r).toMatchObject({ ok: true, url: "https://pago" });
      expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual([
        `carteraplus_wealth_${periodo}`,
      ]);
    },
  );

  it("si Stripe todavía no tiene el precio de Max, no abre el pago ni cobra otro", async () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
    list.mockImplementation(async () => ({ data: [] }));
    expect((await crearCheckout({ ...BASE, plan: "wealth", periodo: "anual" })).ok).toBe(false);
    expect(list).toHaveBeenCalledTimes(1);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });
});

describe("/empezar/pagar · plan por defecto", () => {
  async function pagar(searchParams: { plan?: string; periodo?: string; oferta?: string }) {
    try {
      await PagarPage({ searchParams: Promise.resolve(searchParams) });
    } catch {
      // redirect lanza
    }
    return redirect.mock.calls.at(-1)?.[0];
  }

  it("bandera apagada y sin plan: Pro+ de hoy", async () => {
    expect(await pagar({})).toBe("https://pago");
    expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual(["carteraplus_pro_mensual"]);
  });

  it("bandera encendida y sin plan (o con uno viejo): Essential+, el recomendado", async () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
    expect(await pagar({ plan: "max", oferta: "vista" })).toBe("https://pago");
    expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual([
      "carteraplus_essplus_mensual",
    ]);
  });
});
