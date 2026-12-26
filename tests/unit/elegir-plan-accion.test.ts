/**
 * `elegirPlanAction` decide por dónde paga la cuenta antes de cobrar nada:
 *  · por la web → cambia SU suscripción (nunca un checkout nuevo, que sería un segundo cobro);
 *  · en la tienda → no se cambia desde la web;
 *  · sin pago → bajada programada o checkout, como siempre;
 *  · suscripción web muerta → sigue como alguien que no paga.
 * Y `crearCheckout` rechaza a quien ya tiene una suscripción web.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "u1", email: "vos@correo.com" }),
}));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));

type Estado = {
  plan: string;
  origen: "stripe" | "store" | "ninguna";
  stripeSubscriptionId: string | null;
  finDePrueba: string | null;
};
let estado: Estado;
const programarBajada = vi.hoisted(() =>
  vi.fn(async () => ({ ok: true, cambiaEl: "2027-01-22T00:00:00.000Z" })),
);
const cancelarBajada = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/modules/account/services/subscription-service", () => ({
  getEstadoSuscripcion: async () => estado,
  programarBajada,
  cancelarBajada,
}));
const crearCheckout = vi.hoisted(() => vi.fn(async () => ({ ok: true, url: "https://pago" })));
vi.mock("@/modules/account/services/checkout-service", () => ({
  crearCheckout,
  crearPortal: vi.fn(),
}));
const cambiarPlanStripe = vi.hoisted(() =>
  vi.fn(async (): Promise<{ ok: boolean; message?: string; motivo?: "sin_suscripcion" }> => ({
    ok: true,
    message: "Listo",
  })),
);
const deshacerBajadaStripe = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/modules/account/services/cambio-plan-stripe", () => ({
  cambiarPlanStripe,
  deshacerBajadaStripe,
}));

import { elegirPlanAction, cancelarBajadaAction } from "@/modules/account/api/subscription-actions";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  estado = { plan: "ninguno", origen: "ninguna", stripeSubscriptionId: null, finDePrueba: null };
  for (const f of [
    programarBajada,
    cancelarBajada,
    crearCheckout,
    cambiarPlanStripe,
    deshacerBajadaStripe,
  ]) {
    f.mockClear();
  }
});

describe("elegirPlanAction", () => {
  it("quien paga por la web cambia su suscripción y no abre otro checkout", async () => {
    estado = { plan: "ess", origen: "stripe", stripeSubscriptionId: "sub_1", finDePrueba: null };
    const r = await elegirPlanAction("progrupo");
    expect(r).toEqual({ ok: true, message: "Listo" });
    expect(cambiarPlanStripe).toHaveBeenCalledWith({
      userId: "u1",
      subscriptionId: "sub_1",
      planActual: "ess",
      destino: "progrupo",
      pendiente: null,
    });
    expect(crearCheckout).not.toHaveBeenCalled();
    expect(programarBajada).not.toHaveBeenCalled();
  });

  it("la bajada de quien paga por la web también va por Stripe", async () => {
    estado = {
      plan: "progrupo",
      origen: "stripe",
      stripeSubscriptionId: "sub_1",
      finDePrueba: null,
    };
    await elegirPlanAction("ess");
    expect(cambiarPlanStripe).toHaveBeenCalled();
    expect(programarBajada).not.toHaveBeenCalled();
  });

  it("quien paga en la tienda no cambia desde la web", async () => {
    estado = { plan: "ess", origen: "store", stripeSubscriptionId: null, finDePrueba: null };
    const r = await elegirPlanAction("progrupo");
    expect(r.ok).toBe(false);
    expect(crearCheckout).not.toHaveBeenCalled();
    expect(cambiarPlanStripe).not.toHaveBeenCalled();
  });

  it("quien no paga abre el checkout", async () => {
    const r = await elegirPlanAction("essplus");
    expect(r).toEqual({ ok: true, url: "https://pago" });
    expect(crearCheckout).toHaveBeenCalledTimes(1);
  });

  it("con la suscripción web muerta, sigue como alguien que no paga", async () => {
    estado = { plan: "ess", origen: "stripe", stripeSubscriptionId: "sub_1", finDePrueba: null };
    // Al sincronizar con Stripe, la cuenta queda sin plan.
    cambiarPlanStripe.mockImplementationOnce(async () => {
      estado = {
        plan: "ninguno",
        origen: "ninguna",
        stripeSubscriptionId: "sub_1",
        finDePrueba: null,
      };
      return { ok: false, motivo: "sin_suscripcion" };
    });
    const r = await elegirPlanAction("progrupo");
    expect(r.url).toBe("https://pago");
    expect(crearCheckout).toHaveBeenCalledTimes(1);
  });
});

describe("cancelarBajadaAction", () => {
  it("quien paga por la web deshace también en Stripe", async () => {
    estado = {
      plan: "progrupo",
      origen: "stripe",
      stripeSubscriptionId: "sub_1",
      finDePrueba: null,
    };
    await cancelarBajadaAction();
    expect(deshacerBajadaStripe).toHaveBeenCalledWith({
      userId: "u1",
      subscriptionId: "sub_1",
      planActual: "progrupo",
    });
    expect(cancelarBajada).not.toHaveBeenCalled();
  });

  it("quien no paga por la web solo borra el pendiente", async () => {
    estado = { plan: "progrupo", origen: "ninguna", stripeSubscriptionId: null, finDePrueba: null };
    await cancelarBajadaAction();
    expect(cancelarBajada).toHaveBeenCalledWith("u1");
    expect(deshacerBajadaStripe).not.toHaveBeenCalled();
  });
});
