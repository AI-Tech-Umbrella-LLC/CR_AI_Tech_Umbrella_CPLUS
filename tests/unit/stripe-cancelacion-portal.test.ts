/**
 * Cancelar y reactivar desde el portal de Stripe, de punta a punta sobre la fila de la cuenta: el
 * webhook con el `subscription-service` REAL, y lo que después lee `/suscripcion`.
 *
 * El portal guarda la baja distinto según el modo de cobro: flexible → `cancel_at` con
 * `cancel_at_period_end` en false; clásico → `cancel_at_period_end` en true.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: (f: unknown) => f,
}));

const stripe = vi.hoisted(() => ({ retrieve: vi.fn(), portal: vi.fn() }));
vi.mock("stripe", () => ({
  default: class {
    subscriptions = { retrieve: stripe.retrieve };
    billingPortal = { sessions: { create: stripe.portal } };
  },
}));

let perfil: Record<string, unknown> = {};
const cliente = {
  from: (tabla: string) => ({
    select: () => {
      const q = {
        eq: () => q,
        neq: () => q,
        in: () => q,
        maybeSingle: async () => ({ data: tabla === "profiles" ? { ...perfil } : null }),
        then: (r: (v: unknown) => unknown) => Promise.resolve({ data: [] }).then(r),
      };
      return q;
    },
    update: (patch: Record<string, unknown>) => ({
      eq: async () => {
        Object.assign(perfil, patch);
        return { error: null };
      },
    }),
  }),
};
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => cliente }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => cliente }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
}));

import { bajaProgramada } from "@/lib/billing/baja-programada";
import { lineaDeRenovacion } from "@/lib/billing/subscription-detail-rules";
import { crearPortal } from "@/modules/account/services/checkout-service";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";
import { getDetalleSuscripcion } from "@/modules/account/services/subscription-detail";
import { getEstadoSuscripcion } from "@/modules/account/services/subscription-service";

const iso = (s: string) => new Date(s).toISOString();
const epoch = (s: string) => Date.parse(s) / 1000;
/** El fin de la prueba, y del período. */
const FIN = "2027-01-08T18:00:00Z";
/** Una fecha distinta del fin del período, para ver de cuál sale lo que se guarda y se muestra. */
const OTRA = "2027-02-20T18:00:00Z";

function sub(extra: Partial<Stripe.Subscription> = {}, key = "carteraplus_essplus_mensual") {
  return {
    id: "sub_1",
    status: "trialing",
    metadata: { userId: "u1" },
    customer: "cus_1",
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: epoch(FIN),
    items: {
      data: [
        {
          current_period_end: epoch(FIN),
          price: { lookup_key: key, recurring: { interval: "month" }, metadata: {} },
        },
      ],
    },
    ...extra,
  } as unknown as Stripe.Subscription;
}
const FLEXIBLE = { cancel_at: epoch(FIN), cancel_at_period_end: false };
const CLASICO = { cancel_at: null, cancel_at_period_end: true };

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  stripe.retrieve.mockReset();
  stripe.portal.mockReset();
  perfil = {
    id: "u1",
    plan: "essplus",
    plan_pending: null,
    plan_effective_at: null,
    store_subscription_active: false,
    stripe_customer_id: "cus_1",
    stripe_subscription_id: "sub_1",
  };
});

describe("bajaProgramada", () => {
  it.each([
    ["flexible: cancel_at, con cancel_at_period_end en false", FLEXIBLE, { cuando: iso(FIN) }],
    ["clásico: el fin del período", CLASICO, { cuando: iso(FIN) }],
    [
      "si vienen los dos, manda cancel_at",
      { cancel_at: epoch(OTRA), cancel_at_period_end: true },
      { cuando: iso(OTRA) },
    ],
    [
      "cancelada sin fin de período: hay baja, sin fecha",
      { ...CLASICO, items: { data: [] } as unknown as Stripe.Subscription["items"] },
      { cuando: null },
    ],
    ["sin baja", {}, null],
  ])("%s", (_n, extra, espera) => {
    expect(bajaProgramada(sub(extra))).toEqual(espera);
  });
});

describe("el webhook", () => {
  it.each([
    ["flexible", FLEXIBLE],
    ["clásico", CLASICO],
  ])("cancelar (%s): conserva el plan y programa la baja para su fecha", async (_n, baja) => {
    await manejarSuscripcion(sub(baja));
    expect(perfil).toMatchObject({
      plan: "essplus",
      plan_pending: "ninguno",
      plan_effective_at: iso(FIN),
    });
    expect(await getEstadoSuscripcion("u1")).toMatchObject({
      planPendiente: "ninguno",
      cambiaEl: iso(FIN),
    });
  });

  it("la fecha guardada es la de la baja, no la del período", async () => {
    await manejarSuscripcion(sub({ cancel_at: epoch(OTRA) }));
    expect(perfil).toMatchObject({ plan_effective_at: iso(OTRA), period_end: iso(FIN) });
  });

  it.each([
    ["flexible", FLEXIBLE],
    ["clásico", CLASICO],
  ])("reactivar (%s): el pendiente «ninguno» se borra", async (_n, baja) => {
    await manejarSuscripcion(sub(baja));
    expect(perfil.plan_pending).toBe("ninguno");
    await manejarSuscripcion(sub());
    expect(perfil).toMatchObject({ plan: "essplus", plan_pending: null, plan_effective_at: null });
  });

  it("reactivar con una bajada pedida antes: vuelve la bajada, no se pierde", async () => {
    const aEss = "carteraplus_ess_mensual";
    await manejarSuscripcion(sub(FLEXIBLE, aEss));
    expect(perfil).toMatchObject({ plan: "essplus", plan_pending: "ninguno" });
    await manejarSuscripcion(sub({}, aEss));
    expect(perfil).toMatchObject({
      plan: "essplus",
      plan_pending: "ess",
      plan_effective_at: iso(FIN),
    });
  });

  it("un alta que llega ya cancelada da el plan y deja la baja programada", async () => {
    perfil.plan = "ninguno";
    await manejarSuscripcion(sub(FLEXIBLE));
    expect(perfil).toMatchObject({
      plan: "essplus",
      plan_pending: "ninguno",
      plan_effective_at: iso(FIN),
    });
  });

  it("si el plan lo da la tienda, cancelar en Stripe no programa nada", async () => {
    perfil.store_subscription_active = true;
    await manejarSuscripcion(sub(FLEXIBLE));
    expect(perfil).toMatchObject({ plan: "essplus", plan_pending: null, plan_effective_at: null });
  });

  it("sin baja, todo sigue igual", async () => {
    await manejarSuscripcion(sub());
    expect(perfil).toMatchObject({
      plan: "essplus",
      plan_pending: null,
      plan_effective_at: null,
      period_end: iso(FIN),
      trial_ends_at: iso(FIN),
    });
  });
});

describe("Cuenta", () => {
  const linea = async (extra: Partial<Stripe.Subscription>) => {
    stripe.retrieve.mockResolvedValue(sub(extra));
    const d = await getDetalleSuscripcion({ plan: "essplus", planEfectivo: "essplus" });
    return d && lineaDeRenovacion(d);
  };

  it("dice que canceló y hasta cuándo, con la fecha de la baja", async () => {
    const hasta8 = "Cancelaste tu plan: lo conservás hasta el 8 de enero de 2027";
    expect(await linea(FLEXIBLE)).toBe(hasta8);
    expect(await linea(CLASICO)).toBe(hasta8);
    expect(await linea({ cancel_at: epoch(OTRA) })).toContain("hasta el 20 de febrero de 2027");
  });

  it("sin baja, se renueva como siempre", async () => {
    expect(await linea({})).toBe("Se renueva el 8 de enero de 2027");
  });
});

describe("el portal", () => {
  it("se abre en español latinoamericano y vuelve a /suscripcion", async () => {
    stripe.portal.mockResolvedValue({ url: "https://portal" });
    const r = await crearPortal({ userId: "u1", baseUrl: "https://app.test" });
    expect(r).toEqual({ ok: true, url: "https://portal" });
    expect(stripe.portal).toHaveBeenCalledWith({
      customer: "cus_1",
      locale: "es-419",
      return_url: "https://app.test/suscripcion",
    });
  });
});
