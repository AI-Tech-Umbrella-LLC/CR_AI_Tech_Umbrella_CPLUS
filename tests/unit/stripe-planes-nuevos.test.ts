/**
 * M2 · El cumplimiento de Stripe (stripe-fulfillment.ts) con los precios de los planes nuevos,
 * resueltos por el `planDeSuscripcion` REAL (por lookup_key): alta, alta con código de
 * referido, y los cruces con un plan anterior (bajar se programa, subir entra ya). Un precio
 * desconocido sigue sin tocar la cuenta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type Stripe from "stripe";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));
vi.mock("stripe", () => ({ default: class {} }));

const sus = vi.hoisted(() => ({ aplicarPlan: vi.fn(async () => ({ ok: true, huerfanos: 0 })) }));
vi.mock("@/modules/account/services/subscription-service", () => sus);

type Perfil = Record<string, unknown> & { id: string };
let perfiles: Perfil[] = [];

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({
        eq: (col: string, val: unknown) => ({
          maybeSingle: async () => ({
            data: perfiles.find((p) => p[col] === val) ?? null,
            error: null,
          }),
        }),
      }),
      update: (patch: Record<string, unknown>) => ({
        eq: (col: string, val: unknown) => {
          for (const p of perfiles) if (p[col] === val) Object.assign(p, patch);
          return Promise.resolve({ error: null });
        },
      }),
    }),
  }),
}));

import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

const USER = "11111111-2222-4333-8444-555555555555";
const FIN = 1_790_000_000;

function sub(lookupKey: string, intervalo: "month" | "year" = "month"): Stripe.Subscription {
  return {
    id: "sub_nuevo",
    status: "trialing",
    metadata: { userId: USER },
    customer: "cus_1",
    cancel_at_period_end: false,
    trial_end: FIN,
    items: {
      data: [
        {
          current_period_end: FIN,
          price: { lookup_key: lookupKey, recurring: { interval: intervalo }, metadata: {} },
        },
      ],
    },
  } as unknown as Stripe.Subscription;
}

function cuenta(plan: string) {
  perfiles = [{ id: USER, plan, store_subscription_active: false }];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("manejarSuscripcion · planes nuevos", () => {
  it.each([
    ["carteraplus_ess_mensual", "ess"],
    ["carteraplus_essplus_anual", "essplus"],
    ["carteraplus_progrupo_anual", "progrupo"],
    ["carteraplus_wealth_mensual", "wealth"],
  ])("alta con %s → plan %s", async (key, plan) => {
    cuenta("ninguno");
    await manejarSuscripcion(sub(key, key.endsWith("_anual") ? "year" : "month"));
    expect(sus.aplicarPlan).toHaveBeenCalledWith(USER, plan, expect.anything());
  });

  it("alta con código de referido (`_ref`) → el mismo plan", async () => {
    cuenta("ninguno");
    await manejarSuscripcion(sub("carteraplus_essplus_anual_ref", "year"));
    expect(sus.aplicarPlan).toHaveBeenCalledWith(USER, "essplus", expect.anything());
  });

  it("de Pro+ (anterior) a Essential+: bajada programada, no se aplica hoy", async () => {
    cuenta("pro");
    await manejarSuscripcion(sub("carteraplus_essplus_mensual"));
    expect(sus.aplicarPlan).not.toHaveBeenCalled();
    expect(perfiles[0]).toMatchObject({ plan_pending: "essplus" });
  });

  it("de Max+ (anterior) al Pro nuevo: subida, entra ya", async () => {
    cuenta("max");
    await manejarSuscripcion(sub("carteraplus_progrupo_mensual"));
    expect(sus.aplicarPlan).toHaveBeenCalledWith(USER, "progrupo", expect.anything());
  });

  it("quien paga un plan anterior y renueva: sigue igual", async () => {
    cuenta("pro");
    await manejarSuscripcion(sub("carteraplus_pro_mensual"));
    expect(sus.aplicarPlan).toHaveBeenCalledWith(USER, "pro", expect.anything());
  });

  it("un precio desconocido no toca el plan", async () => {
    cuenta("pro");
    await manejarSuscripcion(sub("carteraplus_otro_mensual"));
    expect(sus.aplicarPlan).not.toHaveBeenCalled();
    expect(perfiles[0]!.plan_pending).toBeUndefined();
  });
});
