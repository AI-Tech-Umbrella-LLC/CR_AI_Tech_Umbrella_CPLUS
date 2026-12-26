/**
 * El webhook de Stripe con todo lo de abajo REAL (idempotencia, cumplimiento, tienda y cron) sobre
 * una base en memoria que se puede hacer fallar:
 *
 *  1. Orden: se aplica lo que Stripe dice ahora, no la copia que trae el evento.
 *  2. Reintento: un evento que falló no queda dado por bueno.
 *  3. Doble canal: quien canceló en Stripe y ya paga en la tienda conserva el plan de la tienda.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ ok: true }),
  clientIp: () => "1.2.3.4",
  RATE_LIMITS: { webhook: {} },
}));
const bienvenida = vi.hoisted(() => vi.fn());
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: bienvenida,
}));

const stripe = vi.hoisted(() => ({ retrieve: vi.fn(), sesion: vi.fn() }));
vi.mock("stripe", () => ({
  default: class {
    webhooks = { constructEvent: (raw: string) => JSON.parse(raw) };
    subscriptions = { retrieve: stripe.retrieve };
    checkout = { sessions: { retrieve: stripe.sesion } };
  },
}));

type Fila = Record<string, unknown>;
const base: Record<string, Fila[]> = {};
/** Qué operación falla: recibe tabla, verbo y lo que se escribe. */
let falla: (tabla: string, verbo: "select" | "update", patch?: Fila) => boolean = () => false;

function tabla(nombre: string) {
  const filas = () => (base[nombre] ??= []);
  const consulta = (filtros: ((f: Fila) => boolean)[], hacer?: Fila) => {
    const correr = () => {
      if (falla(nombre, hacer ? "update" : "select", hacer))
        return { data: null, error: { message: "base caída" } };
      const halladas = filas().filter((f) => filtros.every((p) => p(f)));
      if (hacer) halladas.forEach((f) => Object.assign(f, hacer));
      return { data: halladas.map((f) => ({ ...f })), error: null };
    };
    const con = (p: (f: Fila) => boolean) => consulta([...filtros, p], hacer);
    return {
      eq: (c: string, v: unknown) => con((f) => f[c] === v),
      neq: (c: string, v: unknown) => con((f) => f[c] !== v),
      in: (c: string, v: unknown[]) => con((f) => v.includes(f[c])),
      not: (c: string) => con((f) => f[c] != null),
      lte: (c: string, v: string) => con((f) => String(f[c] ?? "") <= v),
      maybeSingle: async () => {
        const r = correr();
        return { data: r.data?.[0] ?? null, error: r.error };
      },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(correr()).then(ok),
    };
  };
  return {
    select: () => consulta([]),
    update: (patch: Fila) => consulta([], patch),
    upsert: (fila: Fila) => ({
      select: async () => {
        if (filas().some((f) => f.event_id === fila.event_id && f.provider === fila.provider))
          return { data: [], error: null };
        filas().push(fila);
        return { data: [fila], error: null };
      },
    }),
  };
}
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: tabla }),
}));

import { POST } from "@/app/api/webhooks/stripe/route";
import {
  manejarEventoTienda,
  transferirTienda,
} from "@/modules/account/services/store-fulfillment";
import { cumplirCheckout } from "@/modules/account/services/stripe-fulfillment";
import { aplicarCambiosVencidos } from "@/modules/account/services/subscription-service";

const USER = "11111111-2222-4333-8444-555555555555";
const OTRA = "11111111-2222-4333-8444-666666666666";
const DIA = 86_400_000;
/** Una sola lectura del reloj: si no, un cambio de segundo en el medio corre las fechas. */
const AHORA = Math.floor(Date.now() / 1000) * 1000;
const dia = (n: number) => AHORA + n * DIA;
const iso = (n: number) => new Date(dia(n)).toISOString();

const perfil = (id = USER) => base.profiles!.find((p) => p.id === id)!;

function sub(extra: Fila = {}, key = "carteraplus_wealth_mensual", fin = 14) {
  return {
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
          current_period_end: dia(fin) / 1000,
          price: { lookup_key: key, recurring: { interval: "month" }, metadata: {} },
        },
      ],
    },
    ...extra,
  };
}
const CANCELADA = { cancel_at: dia(14) / 1000 };

async function entregar(id: string, type: string, object: unknown) {
  const r = await POST(
    new Request("http://localhost/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "t=1" },
      body: JSON.stringify({ id, type, data: { object } }),
    }),
  );
  return { status: r.status, body: await r.json() };
}
/** Un evento que llega cuando Stripe tiene `ahora`. Por defecto, la copia coincide. */
function evento(id: string, tipo: string, ahora: unknown, copia: unknown = ahora) {
  stripe.retrieve.mockResolvedValue(ahora);
  return entregar(id, `customer.subscription.${tipo}`, copia);
}
const compra = (extra: Fila = {}) => ({
  id: "rc_1",
  type: "INITIAL_PURCHASE",
  app_user_id: USER,
  product_id: "cartera_progrupo_anual",
  expiration_at_ms: dia(365),
  store: "APP_STORE",
  ...extra,
});

/** Pasan `n` días: todo lo guardado se corre hacia atrás, y entra el cron. */
async function pasanDias(n: number) {
  for (const p of base.profiles!)
    for (const c of ["plan_effective_at", "period_end", "store_period_end"])
      if (p[c]) p[c] = new Date(Date.parse(String(p[c])) - n * DIA).toISOString();
  return aplicarCambiosVencidos();
}

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_falso");
  stripe.retrieve.mockReset();
  stripe.sesion.mockReset();
  bienvenida.mockReset();
  falla = () => false;
  base.processed_events = [];
  base.household_members = [
    { id: "m1", household_id: "h1", user_id: USER, role: "owner", status: "active" },
    { id: "m2", household_id: "h1", user_id: "pareja", role: "adult", status: "active" },
  ];
  const vacio = {
    plan: "ninguno",
    plan_pending: null,
    plan_effective_at: null,
    store_subscription_active: false,
    store_product_id: null,
    store_product_pending: null,
    store_period_end: null,
    stripe_subscription_id: null,
    revenuecat_app_user_id: null,
  };
  base.profiles = [
    { ...vacio, id: USER, plan: "wealth", stripe_subscription_id: "sub_1" },
    { ...vacio, id: OTRA },
  ];
});

describe("el orden de los eventos", () => {
  it("la cancelación llega después de la reactivación: no queda cancelada", async () => {
    await evento("ev_reactiva", "updated", sub());
    // Trae la copia de cuando estaba cancelada; en Stripe ya no lo está.
    const r = await evento("ev_cancela", "updated", sub(), sub(CANCELADA));
    expect(r.status).toBe(200);
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null, plan_effective_at: null });
  });

  it.each(["created", "updated", "deleted"])(
    "%s: se aplica lo que Stripe dice ahora",
    async (t) => {
      await evento("ev_1", t, sub(CANCELADA), sub());
      expect(stripe.retrieve).toHaveBeenCalledWith("sub_1");
      expect(perfil()).toMatchObject({ plan_pending: "ninguno", plan_effective_at: iso(14) });
    },
  );

  it("termina una suscripción anterior y la cuenta ya tiene otra: no pierde el plan", async () => {
    perfil().stripe_subscription_id = "sub_2";
    await evento("ev_1", "deleted", sub({ status: "canceled" }));
    expect(perfil()).toMatchObject({ plan: "wealth", stripe_subscription_id: "sub_2" });
  });

  it("termina la suscripción de la cuenta: queda sin plan, como siempre", async () => {
    await evento("ev_1", "deleted", sub({ status: "canceled" }));
    expect(perfil().plan).toBe("ninguno");
  });
});

describe("un evento que falla se puede reintentar", () => {
  it("falla la lectura en Stripe: responde error, no usa la copia, y el reintento se aplica", async () => {
    stripe.retrieve.mockRejectedValueOnce(new Error("Stripe no responde"));
    const copia = sub(CANCELADA);
    const r = await entregar("ev_1", "customer.subscription.updated", copia);
    expect(r.status).toBe(500);
    expect(perfil().plan_pending).toBeNull();
    expect(base.processed_events).toHaveLength(0);

    expect((await evento("ev_1", "updated", sub(CANCELADA))).body).toEqual({ ok: true });
    expect(perfil().plan_pending).toBe("ninguno");
  });

  const FALLAS: [string, typeof falla, unknown, Fila][] = [
    [
      "guardar las fechas",
      (_t, v, p) => v === "update" && "period_end" in p! && !p!.plan,
      sub(),
      {},
    ],
    ["leer la cuenta", (t, v) => t === "profiles" && v === "select", sub(), {}],
    ["programar la baja", (_t, _v, p) => p?.plan_pending === "ninguno", sub(CANCELADA), {}],
    [
      "programar una bajada",
      (_t, _v, p) => p?.plan_pending === "ess",
      sub({}, "carteraplus_ess_mensual"),
      {},
    ],
    ["aplicar una subida", (_t, _v, p) => p?.plan === "wealth", sub(), { plan: "ess" }],
    ["dejar sin plan", (_t, _v, p) => p?.plan === "ninguno", sub({ status: "canceled" }), {}],
    [
      "aplicar el plan de la tienda",
      (_t, _v, p) => p?.plan === "progrupo",
      sub({ status: "canceled" }),
      { store_subscription_active: true, store_product_id: "cartera_progrupo_anual" },
    ],
    [
      "borrar la baja si no se reconoce el producto",
      (_t, _v, p) => p !== undefined && p.plan_pending === null && !("plan" in p),
      sub({ status: "canceled" }),
      { store_subscription_active: true, plan_pending: "ninguno", plan_effective_at: iso(1) },
    ],
  ];
  it.each(FALLAS)("falla la base al %s: error, y el reintento entra", async (_n, cual, s, fila) => {
    Object.assign(perfil(), fila);
    falla = cual;
    expect((await evento("ev_1", "updated", s)).status).toBe(500);
    expect(base.processed_events).toHaveLength(0);
    falla = () => false;
    expect((await evento("ev_1", "updated", s)).body).toEqual({ ok: true });
    expect(base.processed_events).toHaveLength(1);
  });

  it("uno que terminó bien no se repite", async () => {
    await evento("ev_1", "updated", sub(CANCELADA));
    stripe.retrieve.mockClear();
    expect((await evento("ev_1", "updated", sub())).body).toEqual({ ok: true, deduped: true });
    expect(stripe.retrieve).not.toHaveBeenCalled();
  });

  it("la bienvenida no se cae si la base falla: lo aplica el webhook", async () => {
    stripe.sesion.mockResolvedValue({
      id: "cs_1",
      metadata: { userId: USER },
      payment_status: "paid",
      subscription: sub(),
    });
    falla = (_t, v) => v === "update";
    expect(await cumplirCheckout("cs_1", USER)).toMatchObject({ ok: false });
    expect(bienvenida).not.toHaveBeenCalled();
  });
});

describe("cancela en Stripe y después paga en la tienda", () => {
  it("el cron no le quita el plan, y cuando Stripe termina queda el de la tienda", async () => {
    await evento("ev_1", "updated", sub(CANCELADA));
    expect(perfil().plan_pending).toBe("ninguno");

    await manejarEventoTienda(compra(), USER);
    // Hasta la fecha de Stripe conserva lo que pagó ahí, ya sin la baja pendiente.
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null, plan_effective_at: null });

    expect(await pasanDias(15)).toMatchObject({ aplicados: 0 });
    expect(perfil().plan).toBe("wealth");

    await evento("ev_2", "deleted", sub({ status: "canceled" }));
    expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
    expect(await pasanDias(30)).toMatchObject({ aplicados: 0 });
    expect(perfil().plan).toBe("progrupo");
  });

  it("un «ninguno» de Stripe que ya estaba guardado tampoco entra por el cron", async () => {
    Object.assign(perfil(), {
      plan_pending: "ninguno",
      plan_effective_at: iso(-1),
      store_subscription_active: true,
      store_product_id: "cartera_progrupo_anual",
      store_period_end: iso(300),
    });
    expect(await aplicarCambiosVencidos()).toMatchObject({ aplicados: 0 });
    expect(perfil().plan).toBe("wealth");
    // Sin fecha de la tienda, tampoco.
    perfil().store_period_end = null;
    await aplicarCambiosVencidos();
    expect(perfil().plan).toBe("wealth");
    // Y se borra cuando Stripe termina.
    await evento("ev_1", "deleted", sub({ status: "canceled" }));
    expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
  });

  it("la renovación de la tienda viene atrasada: el «ninguno» de Stripe no se toma por suyo", async () => {
    Object.assign(perfil(), {
      plan_pending: "ninguno",
      plan_effective_at: iso(-1),
      store_subscription_active: true,
      store_product_id: "cartera_progrupo_mensual",
      store_period_end: iso(-3),
    });
    expect(await aplicarCambiosVencidos()).toMatchObject({ aplicados: 0 });
    await evento("ev_1", "deleted", sub({ status: "canceled" }));
    expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
  });

  it("tenía una bajada pedida en Stripe, paga en la tienda y cancela Stripe: la bajada no entra", async () => {
    const aPro = "carteraplus_pro_mensual";
    await evento("ev_1", "updated", sub({}, aPro));
    expect(perfil().plan_pending).toBe("pro");
    await manejarEventoTienda(compra(), USER);
    await evento("ev_2", "updated", sub(CANCELADA, aPro));
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
    expect(await pasanDias(15)).toMatchObject({ aplicados: 0 });
    expect(base.household_members![1]!.status).toBe("active");
  });

  it("el plan de la tienda no es de hogar: los demás salen, como en cualquier bajada", async () => {
    await manejarEventoTienda(compra({ product_id: "cartera_proplus_anual" }), USER);
    await evento("ev_1", "deleted", sub({ status: "canceled" }));
    expect(perfil().plan).toBe("pro");
    expect(base.household_members![1]!.status).toBe("removed");
  });

  it("la compra llega por transferencia a la cuenta que canceló en Stripe", async () => {
    await evento("ev_1", "updated", sub(CANCELADA));
    Object.assign(perfil(OTRA), {
      plan: "progrupo",
      store_subscription_active: true,
      store_product_id: "cartera_progrupo_anual",
      store_period_end: iso(300),
    });
    await transferirTienda({
      id: "rc_t",
      type: "TRANSFER",
      transferred_from: [OTRA],
      transferred_to: [USER],
    });
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
    expect(perfil(OTRA).plan).toBe("ninguno");
  });
});

describe("lo que se pide en la tienda sigue igual", () => {
  const enTienda = async () => {
    Object.assign(perfil(), { plan: "ninguno", stripe_subscription_id: null });
    await manejarEventoTienda(
      compra({ product_id: "cartera_wealth_mensual", expiration_at_ms: dia(20) }),
      USER,
    );
    expect(perfil().plan).toBe("wealth");
  };

  it("cancelar: el cron lo deja sin plan cuando vence lo pagado, no antes", async () => {
    await enTienda();
    await manejarEventoTienda(compra({ type: "CANCELLATION", expiration_at_ms: dia(20) }), USER);
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: "ninguno" });
    expect(await pasanDias(19)).toMatchObject({ aplicados: 0 });
    expect(await pasanDias(2)).toMatchObject({ aplicados: 1 });
    expect(perfil().plan).toBe("ninguno");
  });

  it("bajar de plan: el cron aplica el menor cuando vence", async () => {
    await enTienda();
    await manejarEventoTienda(
      compra({ type: "PRODUCT_CHANGE", new_product_id: "cartera_progrupo_mensual" }),
      USER,
    );
    expect(perfil().plan_pending).toBe("progrupo");
    expect(await pasanDias(21)).toMatchObject({ aplicados: 1 });
    expect(perfil().plan).toBe("progrupo");
  });

  it("canceló en la tienda y después termina Stripe: la baja de la tienda sigue en pie", async () => {
    // Stripe ya estaba cancelado: termina el día 14, antes que lo pagado en la tienda.
    stripe.retrieve.mockResolvedValue(sub(CANCELADA));
    await manejarEventoTienda(compra({ expiration_at_ms: dia(20) }), USER);
    await manejarEventoTienda(compra({ type: "CANCELLATION", expiration_at_ms: dia(20) }), USER);
    await evento("ev_1", "deleted", sub({ status: "canceled" }));
    expect(perfil()).toMatchObject({
      plan: "progrupo",
      plan_pending: "ninguno",
      plan_effective_at: iso(20),
    });
    await pasanDias(21);
    expect(perfil().plan).toBe("ninguno");
  });
});
