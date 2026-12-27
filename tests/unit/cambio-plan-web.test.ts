/**
 * Cambio de plan de quien ya paga por la web: se cambia el precio de SU suscripción.
 *
 *  · Subir: un solo `subscriptions.update` (con clave de idempotencia) con `always_invoice` + `pending_if_incomplete`, y el
 *    plan se aplica de una. Si el cobro falla, no se aplica nada.
 *  · Bajar: precio nuevo SIN prorrateo y la bajada programada para el fin del período.
 *  · Con una bajada programada, subir primero vuelve al precio pagado; elegir el plan actual la
 *    deshace.
 *  · Mensual ↔ anual no se cambia acá. Una suscripción muerta sincroniza la cuenta.
 *  · La renovación aplica la bajada programada (no la reprograma un período más).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const retrieve = vi.hoisted(() => vi.fn());
const update = vi.hoisted(() => vi.fn());
const list = vi.hoisted(() =>
  vi.fn(async ({ lookup_keys }: { lookup_keys: string[] }) => ({
    data: lookup_keys.map((k) => ({ id: `price_${k}` })),
  })),
);
vi.mock("stripe", () => ({
  default: class {
    prices = { list };
    subscriptions = { retrieve, update };
  },
}));

const manejarSuscripcion = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/modules/account/services/stripe-fulfillment", async (orig) => ({
  ...(await orig<typeof import("@/modules/account/services/stripe-fulfillment")>()),
  manejarSuscripcion,
}));
const programarBajada = vi.hoisted(() =>
  vi.fn(async (_u: string, _p: string, cuando?: string | null) => ({ ok: true, cambiaEl: cuando })),
);
const cancelarBajada = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/modules/account/services/subscription-service", () => ({
  programarBajada,
  cancelarBajada,
  aplicarPlan: vi.fn(async () => ({ ok: true, huerfanos: 0 })),
}));
let conCodigo = false;
vi.mock("@/modules/account/services/checkout-service", () => ({
  conCodigoDeReferido: async () => conCodigo,
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));

import {
  cambiarPlanStripe,
  deshacerBajadaStripe,
} from "@/modules/account/services/cambio-plan-stripe";
import { bajadaVencida } from "@/modules/account/services/stripe-fulfillment";

const FIN = 1_800_000_000; // fin del período, en segundos

function sub(key: string, extra: Record<string, unknown> = {}) {
  const interval = key.includes("_anual") ? "year" : "month";
  return {
    id: "sub_1",
    status: "active",
    items: {
      data: [
        {
          id: "si_1",
          current_period_end: FIN,
          price: { id: `price_${key}`, lookup_key: key, recurring: { interval } },
        },
      ],
    },
    ...extra,
  };
}

const BASE = { userId: "u1", subscriptionId: "sub_1" };

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  retrieve.mockReset();
  update.mockReset();
  update.mockImplementation(async () => sub("carteraplus_progrupo_mensual"));
  manejarSuscripcion.mockClear();
  programarBajada.mockClear();
  cancelarBajada.mockClear();
  conCodigo = false;
});

describe("subir de plan", () => {
  it("cambia el precio de la misma suscripción, cobra la diferencia y aplica el plan", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_ess_mensual"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "ess", destino: "progrupo" });
    expect(r.ok).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      "sub_1",
      {
        items: [{ id: "si_1", price: "price_carteraplus_progrupo_mensual" }],
        proration_behavior: "always_invoice",
        payment_behavior: "pending_if_incomplete",
      },
      { idempotencyKey: expect.stringContaining("subida-cobro-") },
    );
    expect(manejarSuscripcion).toHaveBeenCalledTimes(1);
  });

  it("conserva el período: un anual sube al anual del plan nuevo", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_ess_anual"));
    await cambiarPlanStripe({ ...BASE, planActual: "ess", destino: "essplus" });
    expect(update.mock.calls[0]?.[1]).toMatchObject({
      items: [{ price: "price_carteraplus_essplus_anual" }],
    });
  });

  it("con código de referido cobra la variante _ref", async () => {
    conCodigo = true;
    retrieve.mockResolvedValue(sub("carteraplus_ess_mensual_ref"));
    await cambiarPlanStripe({ ...BASE, planActual: "ess", destino: "progrupo" });
    expect(update.mock.calls[0]?.[1]).toMatchObject({
      items: [{ price: "price_carteraplus_progrupo_mensual_ref" }],
    });
  });

  it("si el cobro de la diferencia falla, el plan no cambia", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_ess_mensual"));
    update.mockResolvedValue({
      ...sub("carteraplus_ess_mensual"),
      pending_update: { expires_at: 1 },
    });
    const r = await cambiarPlanStripe({ ...BASE, planActual: "ess", destino: "progrupo" });
    expect(r.ok).toBe(false);
    expect(manejarSuscripcion).not.toHaveBeenCalled();
  });

  it("con una bajada programada, primero vuelve al precio pagado y después sube", async () => {
    // Pagó Essential+, programó bajar a Essential (precio en Stripe: ess) y ahora elige Pro.
    // La segunda lectura, la de justo antes de cobrar, ya la ve en el precio pagado.
    retrieve
      .mockResolvedValueOnce(sub("carteraplus_ess_mensual"))
      .mockResolvedValue(sub("carteraplus_essplus_mensual"));
    await cambiarPlanStripe({ ...BASE, planActual: "essplus", destino: "progrupo" });
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[0]?.[1]).toEqual({
      items: [{ id: "si_1", price: "price_carteraplus_essplus_mensual" }],
      proration_behavior: "none",
      metadata: { subida_en_curso: expect.any(String) },
    });
    expect(update.mock.calls[1]?.[1]).toMatchObject({
      items: [{ price: "price_carteraplus_progrupo_mensual" }],
      proration_behavior: "always_invoice",
    });
  });
});

describe("subir, con el cobro hecho y nuestra base caída", () => {
  it("no pide intentar de nuevo: se cobraría dos veces", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_essplus_mensual"));
    update.mockResolvedValue(sub("carteraplus_progrupo_mensual"));
    manejarSuscripcion.mockRejectedValueOnce(new Error("base caída"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "essplus", destino: "progrupo" });
    expect(r.ok).toBe(true);
    expect(r.message).toContain("quedó hecho. Si todavía no lo ves, esperá unos minutos");
    expect(r.message).not.toContain("de nuevo");
  });

  it("si igual vuelve a tocar el botón, se aplica sin cobrar otra vez", async () => {
    // Stripe ya tiene el plan nuevo; nuestra base sigue con el viejo.
    retrieve.mockResolvedValue(sub("carteraplus_progrupo_mensual"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "essplus", destino: "progrupo" });
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/^Listo: ya tenés /);
    expect(update).not.toHaveBeenCalled();
    expect(manejarSuscripcion).toHaveBeenCalledTimes(1);
  });

  it("si elige otro plan más alto, la diferencia parte de lo que ya pagó", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_progrupo_mensual"));
    update.mockResolvedValue(sub("carteraplus_wealth_mensual"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "essplus", destino: "wealth" });
    expect(r.ok).toBe(true);
    // Un solo cambio de precio: nunca vuelve al del plan viejo.
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]![1]).toMatchObject({
      items: [{ price: "price_carteraplus_wealth_mensual" }],
      proration_behavior: "always_invoice",
    });
  });

  it("si elige uno más bajo que el pagado, se programa: no pierde lo que pagó", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_wealth_mensual"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "ess", destino: "progrupo" });
    expect(r.ok).toBe(true);
    expect(programarBajada).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]![1]).toMatchObject({ proration_behavior: "none" });
  });

  it("con la base todavía caída no toca ningún precio", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_progrupo_mensual"));
    manejarSuscripcion.mockRejectedValueOnce(new Error("base caída"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "essplus", destino: "wealth" });
    expect(r.message).toContain("quedó hecho");
    expect(update).not.toHaveBeenCalled();
  });
});

describe("bajar de plan", () => {
  it("cambia el precio sin prorrateo y programa la bajada para el fin del período", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_progrupo_mensual"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "progrupo", destino: "ess" });
    expect(r.ok).toBe(true);
    expect(update).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_1", price: "price_carteraplus_ess_mensual" }],
      proration_behavior: "none",
      metadata: { subida_deshecha: expect.any(String), subida_en_curso: "" },
    });
    expect(programarBajada).toHaveBeenCalledWith("u1", "ess", new Date(FIN * 1000).toISOString());
    expect(manejarSuscripcion).not.toHaveBeenCalled();
  });

  it("elegir el plan actual con una bajada programada la deshace", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_ess_mensual"));
    const r = await cambiarPlanStripe({ ...BASE, planActual: "progrupo", destino: "progrupo" });
    expect(r.ok).toBe(true);
    expect(update).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_1", price: "price_carteraplus_progrupo_mensual" }],
      proration_behavior: "none",
      metadata: { subida_deshecha: expect.any(String), subida_en_curso: "" },
    });
    expect(cancelarBajada).toHaveBeenCalledWith("u1");
  });

  it("deshacer la bajada vuelve al precio del plan pagado", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_ess_anual"));
    const r = await deshacerBajadaStripe({ ...BASE, planActual: "essplus" });
    expect(r.ok).toBe(true);
    expect(update.mock.calls[0]?.[1]).toEqual({
      items: [{ id: "si_1", price: "price_carteraplus_essplus_anual" }],
      proration_behavior: "none",
      metadata: { subida_deshecha: expect.any(String), subida_en_curso: "" },
    });
    expect(cancelarBajada).toHaveBeenCalled();
  });
});

describe("con la suscripción cancelada desde el portal", () => {
  const CANCELADA = [
    ["modo flexible", { cancel_at: FIN, cancel_at_period_end: false }],
    ["modo clásico", { cancel_at: FIN, cancel_at_period_end: true }],
  ] as const;

  it.each(CANCELADA)("%s: deshacer no toca nada y manda a Facturación", async (_m, baja) => {
    retrieve.mockResolvedValue(sub("carteraplus_essplus_mensual", baja));
    const r = await deshacerBajadaStripe({ ...BASE, planActual: "essplus" });
    expect(r).toEqual({
      ok: false,
      message:
        "Cancelaste tu plan: lo conservás hasta el 15 de enero de 2027. Para seguir con él, reactivalo en «Facturación y método de pago».",
    });
    expect(update).not.toHaveBeenCalled();
    expect(cancelarBajada).not.toHaveBeenCalled();
  });

  it.each(["progrupo", "ess", "essplus"] as const)(
    "elegir %s no cobra, no programa y manda a Facturación",
    async (destino) => {
      retrieve.mockResolvedValue(sub("carteraplus_essplus_mensual", { cancel_at: FIN }));
      const r = await cambiarPlanStripe({ ...BASE, planActual: "essplus", destino });
      expect(r.ok).toBe(false);
      expect(r.message).toContain(
        "Para cambiarlo, primero reactivalo en «Facturación y método de pago».",
      );
      expect(update).not.toHaveBeenCalled();
      expect(programarBajada).not.toHaveBeenCalled();
      expect(cancelarBajada).not.toHaveBeenCalled();
    },
  );
});

describe("lo que no se cambia acá", () => {
  it("mensual ↔ anual se rechaza sin tocar Stripe", async () => {
    retrieve.mockResolvedValue(sub("carteraplus_ess_mensual"));
    const r = await cambiarPlanStripe({
      ...BASE,
      planActual: "ess",
      destino: "essplus",
      periodo: "anual",
    });
    expect(r.ok).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("una suscripción muerta sincroniza la cuenta y avisa", async () => {
    const muerta = { ...sub("carteraplus_ess_mensual"), status: "canceled" };
    retrieve.mockResolvedValue(muerta);
    const r = await cambiarPlanStripe({ ...BASE, planActual: "ess", destino: "progrupo" });
    expect(r.motivo).toBe("sin_suscripcion");
    expect(manejarSuscripcion).toHaveBeenCalledWith(muerta);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("bajadaVencida (la renovación aplica la bajada programada)", () => {
  const cuando = new Date(FIN * 1000).toISOString();
  it("aplica si la fecha pasó o si el período nuevo arranca en esa fecha", () => {
    const fila = { plan_pending: "ess", plan_effective_at: cuando };
    expect(bajadaVencida(fila, "ess", null, FIN * 1000 + 1)).toBe(true);
    expect(bajadaVencida(fila, "ess", FIN, FIN * 1000 - 5_000)).toBe(true);
  });
  it("no aplica si falta, si es otra bajada o si no había nada programado", () => {
    expect(
      bajadaVencida(
        { plan_pending: "ess", plan_effective_at: cuando },
        "ess",
        FIN - 86_400,
        FIN * 1000 - 86_400_000,
      ),
    ).toBe(false);
    expect(
      bajadaVencida({ plan_pending: "essplus", plan_effective_at: cuando }, "ess", FIN, FIN * 1000),
    ).toBe(false);
    expect(
      bajadaVencida({ plan_pending: null, plan_effective_at: null }, "ess", FIN, FIN * 1000),
    ).toBe(false);
  });
});
