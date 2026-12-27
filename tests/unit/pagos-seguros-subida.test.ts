/**
 * Subir de plan con una bajada programada, cuando el cobro no entra: todo tiene que volver a como
 * estaba. Un Stripe en memoria que recuerda la suscripción, el webhook (`manejarSuscripcion`) REAL
 * metido en cualquier punto del medio y una base en memoria.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { base, PERFIL_VACIO } from "../stubs/base-en-memoria";

vi.mock("server-only", () => ({}));
const log = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: base.from }),
}));
vi.mock("@/lib/referrals/service", () => ({ attributeReferralFromCookie: async () => "sin" }));
vi.mock("@/lib/referrals/aplicar", () => ({ referidoVigente: async () => false }));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));

const st = vi.hoisted(() => ({ retrieve: vi.fn(), update: vi.fn() }));
vi.mock("stripe", () => ({
  default: class {
    prices = {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
        data: lookup_keys.map((k) => ({ id: `price_${k}` })),
      }),
    };
    subscriptions = st;
  },
}));

import {
  cambiarPlanStripe,
  deshacerBajadaStripe,
} from "@/modules/account/services/cambio-plan-stripe";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

const FIN = Math.floor(Date.now() / 1000) + 20 * 86_400;
const FIN_ISO = new Date(FIN * 1000).toISOString();
const key = (plan: string) => `carteraplus_${plan}_mensual`;

/** Lo que Stripe tiene guardado. */
let plan: string;
let cobroPendiente: string | null;
let facturasAnuladas: number;
let cobradas: string[];
/** Qué hace Stripe con el cobro de la diferencia. */
let cobro: "acepta" | "rechaza" | "red sin aplicar" | "red ya cobrado";
/** Después de qué actualizaciones (1, 2, 3…) alcanza a correr el webhook. */
let webhookTras: number[];
let falloAlVolver: boolean;

function foto() {
  return {
    id: "sub_1",
    status: "active",
    customer: "cus_1",
    metadata: { userId: "u1" },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: null,
    pending_update: cobroPendiente ? { expires_at: 1 } : null,
    items: {
      data: [
        {
          id: "si_1",
          current_period_start: FIN - 30 * 86_400,
          current_period_end: FIN,
          price: {
            id: `price_${key(plan)}`,
            lookup_key: key(plan),
            recurring: { interval: "month" },
          },
        },
      ],
    },
  };
}
const webhook = () => manejarSuscripcion(foto() as never);
const perfil = () => base.tablas.profiles![0]!;

const subir = () =>
  cambiarPlanStripe({
    userId: "u1",
    subscriptionId: "sub_1",
    planActual: perfil().plan as never,
    destino: "wealth",
    pendiente: perfil().plan_pending
      ? { plan: perfil().plan_pending as never, cuando: perfil().plan_effective_at as string }
      : null,
  });

const COMO_ESTABA = { plan: "progrupo", plan_pending: "ess", plan_effective_at: FIN_ISO };

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  Object.values(log).forEach((f) => f.mockClear());
  // Pagó Pro y programó bajar a Essential: en Stripe ya está el precio bajo.
  plan = "ess";
  cobroPendiente = null;
  facturasAnuladas = 0;
  cobradas = [];
  cobro = "rechaza";
  webhookTras = [];
  falloAlVolver = false;
  base.falla = () => false;
  base.tablas = {
    profiles: [{ ...PERFIL_VACIO, id: "u1", stripe_subscription_id: "sub_1", ...COMO_ESTABA }],
    household_members: [],
  };
  let n = 0;
  st.retrieve.mockReset().mockImplementation(async () => foto());
  st.update.mockReset().mockImplementation(async (_id, p) => {
    n += 1;
    if (n >= 3 && falloAlVolver) throw new Error("Stripe no responde");
    const nuevo = /carteraplus_(\w+)_mensual/.exec(p.items[0].price)![1]!;
    // Documentado: `items` no vacío descarta el cobro pendiente y anula su factura.
    if (cobroPendiente) {
      cobroPendiente = null;
      facturasAnuladas += 1;
    }
    let fallo: Error | null = null;
    if (p.proration_behavior === "always_invoice") {
      if (cobro === "rechaza") cobroPendiente = nuevo;
      else if (cobro === "red sin aplicar") fallo = new Error("ECONNRESET");
      else {
        plan = nuevo;
        cobradas.push(nuevo);
        if (cobro === "red ya cobrado") fallo = new Error("ECONNRESET");
      }
    } else plan = nuevo;
    if (webhookTras.includes(n)) await webhook();
    if (fallo) throw fallo;
    return foto();
  });
});

/** Todas las combinaciones de «el webhook alcanzó a correr después de la actualización N». */
const ORDENES = [[], [1], [2], [3], [1, 2], [1, 3], [2, 3], [1, 2, 3]];

describe("cobro rechazado con una bajada programada", () => {
  it.each(ORDENES.map((o) => [o.join(", ") || "ninguna", o] as const))(
    "webhook tras las actualizaciones: %s → todo queda como estaba",
    async (_n, orden) => {
      webhookTras = [...orden];
      const r = await subir();
      expect(r).toMatchObject({ ok: false });
      expect(r.message).toContain("tu plan no cambió");
      expect(plan).toBe("ess");
      expect(perfil()).toMatchObject(COMO_ESTABA);
      // El cobro rechazado ya no puede entrar horas después.
      expect(cobroPendiente).toBeNull();
      expect(facturasAnuladas).toBe(1);
      // Y el último evento de Stripe, que siempre llega, no mueve nada.
      await webhook();
      expect(perfil()).toMatchObject(COMO_ESTABA);
    },
  );

  it("vuelve al precio exacto con el que llegó, sin prorrateo", async () => {
    await subir();
    expect(st.update.mock.calls.at(-1)![1]).toEqual({
      items: [{ id: "si_1", price: `price_${key("ess")}` }],
      proration_behavior: "none",
      metadata: { subida_deshecha: expect.any(String), subida_en_curso: "" },
    });
  });

  it("conserva la fecha original de la bajada", async () => {
    const original = new Date((FIN - 3600) * 1000).toISOString();
    perfil().plan_effective_at = original;
    webhookTras = [1];
    await subir();
    expect(perfil().plan_effective_at).toBe(original);
  });

  it("si la base no guarda la bajada, la repone el webhook", async () => {
    webhookTras = [1];
    base.falla = (_t, v, p) => v === "update" && p?.plan_pending === "ess";
    expect((await subir()).message).toContain("tu plan no cambió");
    expect(perfil().plan_pending).toBeNull();
    base.falla = () => false;
    await webhook();
    expect(perfil()).toMatchObject(COMO_ESTABA);
  });

  it("si Stripe no deja volver, no dice que nada cambió y queda como error en el log", async () => {
    falloAlVolver = true;
    const r = await subir();
    expect(r.ok).toBe(false);
    expect(r.message).not.toContain("no cambió");
    expect(r.message).toContain("volvé a elegir Essential");
    expect(log.error).toHaveBeenCalledWith(
      "cambio de plan web: la bajada programada se perdió en Stripe",
      expect.anything(),
    );
  });
});

describe("error de red al cobrar, con una bajada programada", () => {
  it.each(ORDENES.map((o) => [o.join(", ") || "ninguna", o] as const))(
    "Stripe no lo aplicó (webhook tras: %s): vuelve a como estaba",
    async (_n, orden) => {
      cobro = "red sin aplicar";
      webhookTras = [...orden];
      expect(await subir()).toMatchObject({ ok: false });
      expect(plan).toBe("ess");
      expect(perfil()).toMatchObject(COMO_ESTABA);
      await webhook();
      expect(perfil()).toMatchObject(COMO_ESTABA);
    },
  );

  it.each([[[]], [[1]], [[2]], [[1, 2]]])(
    "Stripe sí lo cobró (webhook tras: %j): se aplica, no se revierte",
    async (orden) => {
      cobro = "red ya cobrado";
      webhookTras = orden;
      expect(await subir()).toMatchObject({ ok: true });
      expect(plan).toBe("wealth");
      expect(cobradas).toEqual(["wealth"]);
      expect(st.update).toHaveBeenCalledTimes(2);
      expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
    },
  );

  it("no se puede releer: no toca más nada y no dice que nada cambió", async () => {
    cobro = "red ya cobrado";
    // La primera lectura y la de antes de cobrar andan; falla la que mira cómo quedó.
    st.retrieve
      .mockImplementationOnce(async () => foto())
      .mockImplementationOnce(async () => foto())
      .mockRejectedValueOnce(new Error("red"));
    const r = await subir();
    expect(r.ok).toBe(false);
    expect(r.message).toContain("puede que se haya cobrado");
    expect(st.update).toHaveBeenCalledTimes(2);
    expect(log.error).toHaveBeenCalled();
  });

  it("falla la primera actualización, la que vuelve al precio pagado: la bajada sigue", async () => {
    const real = st.update.getMockImplementation()!;
    st.update.mockImplementationOnce(async (...a: unknown[]) => {
      await real(...a);
      throw new Error("ECONNRESET");
    });
    expect(await subir()).toMatchObject({ ok: false });
    expect(plan).toBe("ess");
    expect(perfil()).toMatchObject(COMO_ESTABA);
    expect(cobradas).toEqual([]);
  });
});

describe("sin bajada programada, todo sigue como antes", () => {
  beforeEach(() => {
    plan = "progrupo";
    Object.assign(perfil(), { plan_pending: null, plan_effective_at: null });
  });

  it("cobro rechazado: una sola actualización y el mismo mensaje", async () => {
    const r = await subir();
    expect(r.message).toContain("No pudimos cobrar la diferencia, así que tu plan no cambió.");
    expect(st.update).toHaveBeenCalledTimes(1);
    expect(cobroPendiente).toBe("wealth");
    await webhook();
    expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
  });

  it("error de red: el mensaje de siempre, sin volver atrás", async () => {
    cobro = "red sin aplicar";
    expect((await subir()).message).toBe("No pudimos cambiar tu plan. Intentá de nuevo.");
    expect(st.update).toHaveBeenCalledTimes(1);
    // La de siempre y la de justo antes de cobrar.
    expect(st.retrieve).toHaveBeenCalledTimes(2);
  });
});

it("subir con una bajada programada y el cobro aceptado: entra, sin bajada", async () => {
  cobro = "acepta";
  expect(await subir()).toMatchObject({ ok: true });
  expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
  expect(st.update).toHaveBeenCalledTimes(2);
});

describe("deshacer una bajada cuando Stripe tiene una subida cobrada sin guardar", () => {
  const deshacer = () =>
    deshacerBajadaStripe({
      userId: "u1",
      subscriptionId: "sub_1",
      planActual: perfil().plan as never,
    });

  it("aplica lo pagado y no vuelve al precio viejo", async () => {
    plan = "wealth";
    expect(await deshacer()).toEqual({ ok: true, message: "Listo: ya tenés Max." });
    expect(st.update).not.toHaveBeenCalled();
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
  });

  it("con la base caída tampoco la pierde", async () => {
    plan = "wealth";
    base.falla = (_t, v) => v === "update";
    expect((await deshacer()).message).toContain("quedó hecho");
    expect(st.update).not.toHaveBeenCalled();
    expect(plan).toBe("wealth");
  });

  it("una bajada de verdad se deshace como siempre", async () => {
    expect(await deshacer()).toMatchObject({ ok: true });
    expect(plan).toBe("progrupo");
    expect(perfil().plan_pending).toBeNull();
  });
});
