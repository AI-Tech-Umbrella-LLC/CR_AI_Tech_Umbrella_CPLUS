/**
 * Quien paga a la vez por la web y en la tienda: qué plan queda. La regla (David, 27-dic-2026):
 *
 *  1. Manda el plan más alto que esté activo.
 *  2. Cancelar una no toca la otra; al terminar lo pagado queda el plan de la que sigue.
 *
 * Con los webhooks REALES sobre una base en memoria. Los `it.fails` son un defecto conocido y sin
 * arreglar: la persona paga el plan mayor y recibe el menor. Cuando se arregle, dejan de fallar y
 * hay que pasarlos a `it`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { base, PERFIL_VACIO, type Fila } from "../stubs/base-en-memoria";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: base.from }),
}));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));
const enStripe = vi.hoisted(() => vi.fn());
vi.mock("stripe", () => ({
  default: class {
    subscriptions = { retrieve: enStripe };
  },
}));

import { manejarEventoTienda } from "@/modules/account/services/store-fulfillment";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

const USER = "11111111-2222-4333-8444-555555555555";
const HOY = Date.parse("2026-12-27T18:00:00.000Z");
const DIA = 86_400_000;
const pasaAlDia = (n: number) => vi.setSystemTime(HOY + n * DIA);
const plan = () => base.tablas.profiles![0]!.plan;

/** Llega el aviso de Stripe; el período termina el día `fin`. */
async function stripe(p: string, fin: number, extra: Fila = {}) {
  const sub = {
    id: "sub_1",
    status: "active",
    metadata: { userId: USER },
    customer: "cus_1",
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: null,
    items: {
      data: [
        {
          current_period_start: (HOY + (fin - 30) * DIA) / 1000,
          current_period_end: (HOY + fin * DIA) / 1000,
          price: { lookup_key: `carteraplus_${p}_mensual`, metadata: {} },
        },
      ],
    },
    ...extra,
  };
  enStripe.mockResolvedValue(sub);
  await manejarSuscripcion(sub as never);
}
const cancelaStripe = (p: string, fin: number) =>
  stripe(p, fin, { cancel_at: (HOY + fin * DIA) / 1000 });
const terminaStripe = (p: string, fin: number) => stripe(p, fin, { status: "canceled" });

/** Llega el aviso de la App Store; el período termina el día `fin`. */
const tienda = (type: string, p: string, fin: number, periodo = "mensual") =>
  manejarEventoTienda(
    {
      id: `rc_${type}_${fin}`,
      type,
      app_user_id: USER,
      product_id: `cartera_${p}_${periodo}`,
      expiration_at_ms: HOY + fin * DIA,
      event_timestamp_ms: Date.now(),
      store: "APP_STORE",
    },
    USER,
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: HOY });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  base.falla = () => false;
  base.tablas = {
    household_members: [],
    profiles: [{ ...PERFIL_VACIO, id: USER } as Fila],
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("1 · manda el plan más alto", () => {
  it("Max por Stripe y después Essential en la tienda: sigue Max, también al renovar", async () => {
    await stripe("wealth", 20);
    await tienda("INITIAL_PURCHASE", "ess", 30);
    expect(plan()).toBe("wealth");
    pasaAlDia(20);
    await stripe("wealth", 50);
    pasaAlDia(30);
    await tienda("RENEWAL", "ess", 60);
    expect(plan()).toBe("wealth");
  });

  it("Essential en la tienda y después Max por Stripe: Max", async () => {
    await tienda("INITIAL_PURCHASE", "ess", 30);
    await stripe("wealth", 30);
    expect(plan()).toBe("wealth");
  });

  it("Max en la tienda y después Essential por Stripe: sigue Max", async () => {
    await tienda("INITIAL_PURCHASE", "wealth", 30);
    await stripe("ess", 30);
    expect(plan()).toBe("wealth");
  });

  describe("DEFECTO CONOCIDO: Essential por Stripe y después Max en la tienda", () => {
    // Hoy queda en Essential hasta que la tienda renueve («doble canal» en store-fulfillment.ts).
    it.fails("recibe Max al comprarlo", async () => {
      await stripe("ess", 20);
      await tienda("INITIAL_PURCHASE", "wealth", 30);
      expect(plan()).toBe("wealth");
    });

    it.fails("si es anual, no espera un año", async () => {
      await stripe("ess", 20);
      await tienda("INITIAL_PURCHASE", "wealth", 365, "anual");
      pasaAlDia(350);
      expect(plan()).toBe("wealth");
    });

    it.fails("si cancela antes de la primera renovación, igual tuvo lo que pagó", async () => {
      await stripe("ess", 40);
      await tienda("INITIAL_PURCHASE", "wealth", 30);
      await tienda("CANCELLATION", "wealth", 30);
      pasaAlDia(29);
      expect(plan()).toBe("wealth");
    });

    it("hoy: Max entra recién cuando la tienda renueva", async () => {
      await stripe("ess", 40);
      await tienda("INITIAL_PURCHASE", "wealth", 30);
      expect(plan()).toBe("ess");
      pasaAlDia(30);
      await tienda("RENEWAL", "wealth", 60);
      expect(plan()).toBe("wealth");
    });
  });
});

describe("2 · cancelar una no toca la otra, y al terminar queda la que sigue", () => {
  it("Max por Stripe y Essential en la tienda: termina Stripe", async () => {
    await stripe("wealth", 20);
    await tienda("INITIAL_PURCHASE", "ess", 30);
    await cancelaStripe("wealth", 20);
    expect(plan()).toBe("wealth");
    pasaAlDia(20);
    await terminaStripe("wealth", 20);
    expect(plan()).toBe("ess");
  });

  it("Max por Stripe y Essential en la tienda: termina la tienda", async () => {
    await stripe("wealth", 40);
    await tienda("INITIAL_PURCHASE", "ess", 30);
    await tienda("CANCELLATION", "ess", 30);
    pasaAlDia(30);
    await tienda("EXPIRATION", "ess", 30);
    expect(plan()).toBe("wealth");
  });

  it("Max en la tienda y Essential por Stripe: termina la tienda", async () => {
    await tienda("INITIAL_PURCHASE", "wealth", 30);
    await stripe("ess", 40);
    await tienda("CANCELLATION", "wealth", 30);
    expect(plan()).toBe("wealth");
    pasaAlDia(30);
    await tienda("EXPIRATION", "wealth", 30);
    expect(plan()).toBe("ess");
  });

  it("Max en la tienda y Essential por Stripe: termina Stripe", async () => {
    await tienda("INITIAL_PURCHASE", "wealth", 30);
    await stripe("ess", 20);
    await cancelaStripe("ess", 20);
    pasaAlDia(20);
    await terminaStripe("ess", 20);
    expect(plan()).toBe("wealth");
  });
});
