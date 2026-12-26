/**
 * El webhook de la tienda no pierde pagos: con la ruta, la idempotencia y el cumplimiento REALES
 * sobre una base en memoria.
 *
 *  1. Se hace fallar CADA operación de la base, una por una: responde error y el reintento deja lo
 *     mismo que si nada hubiera fallado.
 *  2. Un reintento que llega después de un evento más nuevo no lo pisa.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { base, PERFIL_VACIO, type Fila } from "../stubs/base-en-memoria";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ ok: true }),
  clientIp: () => "1.2.3.4",
  RATE_LIMITS: { webhook: {} },
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: base.from }),
}));

const enStripe = vi.hoisted(() => vi.fn());
vi.mock("stripe", () => ({
  default: class {
    subscriptions = { retrieve: enStripe };
  },
}));

import { POST } from "@/app/api/webhooks/revenuecat/route";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

const USER = "11111111-2222-4333-8444-555555555555";
const OTRA = "11111111-2222-4333-8444-666666666666";
const HOY = Date.parse("2026-10-01T12:00:00.000Z");
const MIN = 60_000;
const DIA = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const PRO = "cartera_progrupo_mensual";
const WEALTH = "cartera_wealth_mensual";

const perfil = (id = USER) => base.tablas.profiles!.find((p) => p.id === id)!;

let n = 0;
function evento(type: string, extra: Fila = {}): Fila {
  n += 1;
  return {
    id: `rc_${n}`,
    type,
    app_user_id: USER,
    original_app_user_id: USER,
    product_id: PRO,
    expiration_at_ms: Date.now() + 30 * DIA,
    event_timestamp_ms: Date.now(),
    store: "APP_STORE",
    environment: "PRODUCTION",
    ...extra,
  };
}
async function entregar(ev: Fila) {
  const r = await POST(
    new Request("http://localhost/api/webhooks/revenuecat", {
      method: "POST",
      headers: { authorization: "secreto" },
      body: JSON.stringify({ api_version: "1.0", event: ev }),
    }),
  );
  return { status: r.status, body: (await r.json()) as Fila };
}
const pasan = (ms: number) => vi.setSystemTime(Date.now() + ms);

const PAGA_PRO = {
  plan: "progrupo",
  store_subscription_active: true,
  store_platform: "ios",
  store_product_id: PRO,
  store_period_end: iso(HOY + 10 * DIA),
  revenuecat_app_user_id: USER,
};

function sembrar(user: Fila = {}, otra: Fila = {}) {
  base.falla = () => false;
  base.tablas = {
    processed_events: [],
    household_members: [],
    profiles: [
      { ...PERFIL_VACIO, id: USER, ...user },
      { ...PERFIL_VACIO, id: OTRA, ...otra },
    ],
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: HOY });
  vi.stubEnv("REVENUECAT_WEBHOOK_SECRET", "secreto");
  vi.stubEnv("REVENUECAT_ACCEPT_SANDBOX", "1");
  sembrar();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const transferencia = (extra: Fila = {}) => ({
  id: "rc_transfer",
  type: "TRANSFER",
  transferred_from: [OTRA],
  transferred_to: [USER],
  event_timestamp_ms: HOY,
  store: "APP_STORE",
  environment: "PRODUCTION",
  ...extra,
});
const DE_OTRA = { ...PAGA_PRO, revenuecat_app_user_id: OTRA };
const ANONIMO = "$RCAnonymousID:abc";

describe("falla la base en cualquier paso: error, y el reintento deja lo mismo", () => {
  type Caso = [string, () => void, () => Fila, Fila];
  const CASOS: Caso[] = [
    [
      "compra",
      () => sembrar(),
      () => evento("INITIAL_PURCHASE"),
      { plan: "progrupo", store_subscription_active: true, store_product_id: PRO },
    ],
    [
      "compra con id anónimo",
      () => sembrar({ revenuecat_app_user_id: ANONIMO }),
      () => evento("RENEWAL", { app_user_id: ANONIMO, original_app_user_id: ANONIMO }),
      { plan: "progrupo", store_subscription_active: true },
    ],
    [
      "bajada diferida",
      () => sembrar({ ...PAGA_PRO, plan: "wealth", store_product_id: WEALTH }),
      () => evento("PRODUCT_CHANGE", { product_id: WEALTH, new_product_id: PRO }),
      { plan: "wealth", plan_pending: "progrupo", store_product_pending: PRO },
    ],
    [
      "cancelación",
      () => sembrar(PAGA_PRO),
      () => evento("CANCELLATION", { expiration_at_ms: HOY + 10 * DIA }),
      { plan: "progrupo", plan_pending: "ninguno", plan_effective_at: iso(HOY + 10 * DIA) },
    ],
    [
      "vencimiento",
      () => sembrar({ ...PAGA_PRO, store_period_end: iso(HOY) }),
      () => evento("EXPIRATION", { expiration_at_ms: HOY }),
      { plan: "ninguno", store_subscription_active: false },
    ],
    [
      "problema de cobro",
      () => sembrar(PAGA_PRO),
      () => evento("BILLING_ISSUE", { expiration_at_ms: HOY + 12 * DIA }),
      { plan: "progrupo", store_period_end: iso(HOY + 12 * DIA) },
    ],
    [
      "transferencia",
      () => sembrar({}, DE_OTRA),
      () => transferencia(),
      { plan: "progrupo", store_subscription_active: true, store_product_id: PRO },
    ],
    [
      "transferencia, con el origen anónimo",
      () => sembrar({}, { ...DE_OTRA, revenuecat_app_user_id: ANONIMO }),
      () => transferencia({ transferred_from: [ANONIMO] }),
      { plan: "progrupo", store_subscription_active: true, store_product_id: PRO },
    ],
    [
      "transferencia, con el id del destino guardado en el origen",
      () => sembrar({}, { ...DE_OTRA, revenuecat_app_user_id: USER }),
      () => transferencia(),
      { plan: "progrupo", revenuecat_app_user_id: USER },
    ],
    [
      "transferencia a quien paga por Stripe",
      () => sembrar({ plan: "wealth", stripe_subscription_id: "sub_1" }, DE_OTRA),
      () => transferencia(),
      { plan: "wealth", store_subscription_active: true, store_product_id: PRO },
    ],
  ];

  it.each(CASOS)("%s", async (_n, preparar, crear, esperado) => {
    const ev = crear();
    preparar();
    let total = 0;
    base.falla = (t) => t === "profiles" && ++total < 0;
    expect((await entregar(ev)).status).toBe(200);
    const limpio = structuredClone(base.tablas.profiles);
    expect(perfil()).toMatchObject(esperado);
    expect(total).toBeGreaterThan(1);

    for (let k = 1; k <= total; k += 1) {
      vi.setSystemTime(HOY);
      preparar();
      let i = 0;
      base.falla = (t) => t === "profiles" && ++i === k;
      expect((await entregar(ev)).status, `falla la operación ${k}`).toBe(500);
      expect(base.tablas.processed_events).toHaveLength(0);
      base.falla = () => false;
      pasan(5 * MIN);
      expect((await entregar(ev)).status).toBe(200);
      expect(base.tablas.profiles, `tras fallar la operación ${k}`).toEqual(limpio);
      // Terminado, no se repite.
      expect((await entregar(ev)).body).toEqual({ ok: true, deduped: true });
    }
  });

  it("lo que rechaza el negocio sigue en 200 y queda marcado", async () => {
    const casos: Fila[] = [
      evento("INITIAL_PURCHASE", { product_id: "otra_cosa" }),
      evento("RENEWAL", { app_user_id: "$RC:x", original_app_user_id: "$RC:x" }),
      evento("CUALQUIERA"),
    ];
    for (const ev of casos) {
      expect(await entregar(ev)).toMatchObject({ status: 200, body: { status: "ignored" } });
      expect((await entregar(ev)).body.deduped).toBe(true);
    }
    sembrar({ plan: "wealth", stripe_subscription_id: "sub_1" });
    expect((await entregar(evento("INITIAL_PURCHASE"))).body.motivo).toBe("doble canal");
    expect(perfil().plan).toBe("wealth");
  });

  it("el id de RevenueCat ya es de otra cuenta: la compra entra igual", async () => {
    sembrar({}, { revenuecat_app_user_id: "id_compartido" });
    const r = await entregar(evento("INITIAL_PURCHASE", { original_app_user_id: "id_compartido" }));
    expect(r.status).toBe(200);
    expect(perfil()).toMatchObject({ plan: "progrupo", store_subscription_active: true });
    expect(perfil(OTRA).revenuecat_app_user_id).toBe("id_compartido");
  });
});

describe("transferencia", () => {
  it("con el origen ya vacío y el destino con su compra, no pisa el destino", async () => {
    sembrar(PAGA_PRO, {});
    const antes = { ...perfil() };
    expect((await entregar(transferencia())).body.motivo).toBe("origen sin compra");
    expect(perfil()).toEqual(antes);
  });

  it("el destino renovó antes del reintento: conserva la fecha nueva", async () => {
    sembrar({}, DE_OTRA);
    const ev = transferencia();
    // Falla al vaciar el origen, el último paso.
    base.falla = (_t, v, p) => v === "update" && p?.store_product_id === null;
    expect((await entregar(ev)).status).toBe(500);
    base.falla = () => false;
    const fin = HOY + 40 * DIA;
    await entregar(evento("RENEWAL", { expiration_at_ms: fin }));
    pasan(20 * MIN);
    await entregar(ev);
    expect(perfil()).toMatchObject({ plan: "progrupo", store_period_end: iso(fin) });
    expect(perfil(OTRA)).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });

  it.each([
    ["y el vencimiento ya llegó al destino", true],
    ["y el vencimiento todavía no llegó", false],
  ])("lo que se pasaba venció antes del reintento, %s: no le da el plan", async (_n, llego) => {
    sembrar({}, { ...DE_OTRA, store_period_end: iso(HOY + 5 * MIN) });
    const ev = transferencia();
    base.falla = () => true;
    expect((await entregar(ev)).status).toBe(500);
    base.falla = () => false;
    pasan(6 * MIN);
    if (llego) await entregar(evento("EXPIRATION", { expiration_at_ms: HOY + 5 * MIN }));
    pasan(5 * MIN);
    await entregar(ev);
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
    expect(perfil(OTRA).plan).toBe("ninguno");
  });
});

describe("transferencia: lo que encontró la revisión", () => {
  it.each([
    ["que nunca compró", {}],
    [
      "con una compra vieja vencida",
      { store_product_id: PRO, store_platform: "ios", store_period_end: iso(HOY - DIA) },
    ],
  ])("llega antes que la compra de un origen %s: espera a que entre", async (_n, origen) => {
    sembrar({}, origen);
    const compra = evento("INITIAL_PURCHASE", { app_user_id: OTRA, original_app_user_id: OTRA });
    base.falla = () => true;
    expect((await entregar(compra)).status).toBe(500);
    base.falla = () => false;
    // Sin compra en ninguna de las dos cuentas no se da por hecha.
    expect((await entregar(transferencia())).status).toBe(409);
    pasan(3 * MIN);
    await entregar(compra);
    pasan(MIN);
    expect((await entregar(transferencia())).status).toBe(200);
    expect(perfil()).toMatchObject({ plan: "progrupo", store_subscription_active: true });
    expect(perfil(OTRA)).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });

  it("nuestro id viene después de un alias anónimo: la encuentra igual", async () => {
    sembrar({}, DE_OTRA);
    await entregar(
      transferencia({ transferred_from: [ANONIMO, OTRA], transferred_to: ["$RC:otro", USER] }),
    );
    expect(perfil().plan).toBe("progrupo");
    expect(perfil(OTRA).plan).toBe("ninguno");
  });
});

describe("dos compras en tiendas distintas", () => {
  const ios = { ...PAGA_PRO, store_period_end: iso(HOY + 10 * MIN) };
  const enPlay = (extra: Fila = {}) =>
    evento("INITIAL_PURCHASE", {
      store: "PLAY_STORE",
      product_id: "cartera_wealth:mensual",
      ...extra,
    });

  it("vence la de iOS y su aviso llega antes que la compra nueva: la compra entra", async () => {
    sembrar(ios);
    const nueva = enPlay();
    pasan(11 * MIN);
    await entregar(evento("EXPIRATION", { expiration_at_ms: HOY + 10 * MIN }));
    expect(perfil().plan).toBe("ninguno");
    await entregar(nueva);
    expect(perfil()).toMatchObject({
      plan: "wealth",
      store_subscription_active: true,
      store_platform: "android",
    });
  });

  it.each([
    ["EXPIRATION", {}],
    ["EXPIRATION", { expiration_reason: "CUSTOMER_SUPPORT" }],
    ["CANCELLATION", { cancel_reason: "UNSUBSCRIBE" }],
    ["BILLING_ISSUE", {}],
  ])("%s %j de la vieja, en su primera entrega: no toca la nueva", async (tipo, extra) => {
    sembrar(ios);
    await entregar(enPlay());
    const antes = { ...perfil() };
    expect(antes.plan).toBe("wealth");
    pasan(10 * MIN);
    await entregar(evento(tipo, { expiration_at_ms: HOY + 10 * MIN, ...extra }));
    expect(perfil()).toEqual(antes);
  });

  it("subió a un plan que vence antes que el anual viejo, y la compra es un reintento: entra", async () => {
    sembrar({
      ...PAGA_PRO,
      store_product_id: "cartera_progrupo_anual",
      store_period_end: iso(HOY + 200 * DIA),
    });
    const nueva = enPlay();
    base.falla = () => true;
    await entregar(nueva);
    base.falla = () => false;
    pasan(10 * MIN);
    await entregar(nueva);
    expect(perfil()).toMatchObject({ plan: "wealth", store_period_end: iso(HOY + 30 * DIA) });
  });

  it("reembolsaron una compra que nunca se aplicó, con otra vieja guardada: no revive", async () => {
    sembrar({
      ...PAGA_PRO,
      plan: "ninguno",
      store_subscription_active: false,
      store_period_end: iso(HOY - DIA),
    });
    const nueva = enPlay();
    base.falla = () => true;
    await entregar(nueva);
    base.falla = () => false;
    pasan(10 * MIN);
    await entregar(
      evento("EXPIRATION", {
        store: "PLAY_STORE",
        product_id: "cartera_wealth:mensual",
        expiration_at_ms: Date.now() - MIN,
        expiration_reason: "CUSTOMER_SUPPORT",
      }),
    );
    await entregar(nueva);
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });
});

describe("paga por Stripe y además compró en la tienda", () => {
  const pareja = () => base.tablas.household_members![1]!;
  const FIN_STRIPE = (HOY + 90 * DIA) / 1000;
  const suscripcion = (extra: Fila = {}) => ({
    id: "sub_1",
    status: "active",
    metadata: { userId: USER },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: null,
    items: {
      data: [
        {
          current_period_end: FIN_STRIPE,
          price: { lookup_key: "carteraplus_wealth_anual", metadata: {} },
        },
      ],
    },
    ...extra,
  });

  beforeEach(async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
    enStripe.mockReset().mockResolvedValue(suscripcion());
    sembrar({ plan: "wealth", stripe_subscription_id: "sub_1" });
    base.tablas.household_members = [
      { id: "m1", household_id: "h1", user_id: USER, role: "owner", status: "active" },
      { id: "m2", household_id: "h1", user_id: "pareja", role: "adult", status: "active" },
    ];
    expect((await entregar(evento("INITIAL_PURCHASE"))).body.motivo).toBe("doble canal");
    expect(perfil()).toMatchObject({ plan: "wealth", store_subscription_active: true });
  });

  it("renueva la tienda con un plan menor: conserva el que paga en Stripe", async () => {
    expect((await entregar(evento("RENEWAL"))).body.motivo).toBe("doble canal");
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
  });

  it("cancela y vence la tienda: sigue con el plan de Stripe", async () => {
    await entregar(evento("CANCELLATION"));
    expect(perfil().plan_pending).toBeNull();
    pasan(30 * DIA);
    await entregar(evento("EXPIRATION", { expiration_at_ms: Date.now() }));
    expect(perfil()).toMatchObject({
      plan: "wealth",
      plan_pending: null,
      store_subscription_active: false,
    });
    // Ni por un momento quedó sin plan: habría sacado a su pareja del hogar.
    expect(pareja().status).toBe("active");
  });

  it("transfiere la compra a otra cuenta: conserva el plan de Stripe", async () => {
    await entregar(transferencia({ transferred_from: [USER], transferred_to: [OTRA] }));
    expect(perfil()).toMatchObject({ plan: "wealth", store_subscription_active: false });
    expect(pareja().status).toBe("active");
    expect(perfil(OTRA)).toMatchObject({ plan: "progrupo", store_subscription_active: true });
  });

  it("Stripe no contesta: responde error, no le quita el plan, y el reintento lo resuelve", async () => {
    const ev = evento("EXPIRATION", { expiration_at_ms: HOY + 30 * DIA });
    enStripe.mockRejectedValueOnce(new Error("Stripe no responde"));
    expect((await entregar(ev)).status).toBe(500);
    expect(perfil().plan).toBe("wealth");
    expect((await entregar(ev)).status).toBe(200);
    expect(perfil().plan).toBe("wealth");
  });

  it.each([
    ["terminó", () => enStripe.mockResolvedValue(suscripcion({ status: "canceled" }))],
    [
      "ya no existe",
      () =>
        enStripe.mockRejectedValue(Object.assign(new Error("no"), { code: "resource_missing" })),
    ],
  ])("si la de Stripe %s, el vencimiento de la tienda sí la deja sin plan", async (_n, hacer) => {
    hacer();
    await entregar(evento("EXPIRATION", { expiration_at_ms: HOY + 30 * DIA }));
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });
});

describe("paga en Stripe un plan MENOR que el de la tienda", () => {
  const suscripcion = {
    id: "sub_1",
    status: "active",
    metadata: { userId: USER },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: null,
    items: {
      data: [
        {
          current_period_end: (HOY + 300 * DIA) / 1000,
          price: { lookup_key: "carteraplus_ess_anual", metadata: {} },
        },
      ],
    },
  };

  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
    enStripe.mockReset().mockResolvedValue(suscripcion);
    sembrar({
      ...PAGA_PRO,
      plan: "wealth",
      store_product_id: WEALTH,
      stripe_subscription_id: "sub_1",
    });
  });

  it("vence la tienda: vuelve HOY al plan que paga en Stripe", async () => {
    const ev = evento("EXPIRATION", { product_id: WEALTH, expiration_at_ms: HOY + 10 * DIA });
    // También si la base falla justo al aplicar el plan.
    base.falla = (_t, v, p) => v === "update" && p?.plan === "ess";
    expect((await entregar(ev)).status).toBe(500);
    base.falla = () => false;
    await entregar(ev);
    expect(perfil()).toMatchObject({
      plan: "ess",
      plan_pending: null,
      store_subscription_active: false,
    });
  });

  it("Stripe renueva antes de que venza la tienda: no es una bajada pedida", async () => {
    await manejarSuscripcion(suscripcion as never);
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
    pasan(10 * DIA);
    await entregar(evento("EXPIRATION", { product_id: WEALTH, expiration_at_ms: Date.now() }));
    expect(perfil()).toMatchObject({ plan: "ess", plan_pending: null });
  });

  it("con una bajada pedida en Stripe, la tienda no le quita el plan mayor que ya pagó", async () => {
    Object.assign(perfil(), {
      plan_pending: "ess",
      plan_effective_at: iso(HOY + 300 * DIA),
      store_product_id: PRO,
    });
    expect((await entregar(evento("RENEWAL"))).body.motivo).toBe("doble canal");
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: "ess" });
  });

  it("transfiere la compra: el origen vuelve a su plan de Stripe", async () => {
    await entregar(transferencia({ transferred_from: [USER], transferred_to: [OTRA] }));
    expect(perfil()).toMatchObject({ plan: "ess", plan_pending: null });
    expect(perfil(OTRA).plan).toBe("wealth");
  });

  it("baja en la tienda a uno que sigue siendo mayor: se programa y entra al renovar", async () => {
    await entregar(evento("PRODUCT_CHANGE", { product_id: WEALTH, new_product_id: PRO }));
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: "progrupo" });
    pasan(10 * DIA);
    await entregar(evento("RENEWAL"));
    expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
  });

  it("si la bajada la pidió en Stripe, espera su fecha: ese plan ya lo pagó", async () => {
    Object.assign(perfil(), { plan_pending: "ess", plan_effective_at: iso(HOY + 300 * DIA) });
    await entregar(evento("EXPIRATION", { product_id: WEALTH, expiration_at_ms: HOY + 10 * DIA }));
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: "ess" });
  });
});

describe("un reintento que llega después de algo más nuevo", () => {
  /** El evento se genera ahora, falla, y se reintenta `min` minutos después. */
  async function reintentar(ev: Fila, min: number, mientras: () => Promise<unknown>) {
    base.falla = () => true;
    expect((await entregar(ev)).status).toBe(500);
    base.falla = () => false;
    pasan(min * MIN);
    await mientras();
    return entregar(ev);
  }

  it.each(["RENEWAL", "INITIAL_PURCHASE", "UNCANCELLATION"])(
    "%s atrasada después del vencimiento: no revive el plan (sandbox, períodos de 5 minutos)",
    async (tipo) => {
      sembrar(PAGA_PRO);
      const fin = HOY + 5 * MIN;
      const ev = evento(tipo, { expiration_at_ms: fin, environment: "SANDBOX" });
      const r = await reintentar(ev, 10, () =>
        entregar(evento("EXPIRATION", { expiration_at_ms: fin, environment: "SANDBOX" })),
      );
      expect(r).toMatchObject({ status: 200, body: { motivo: "evento atrasado" } });
      expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
    },
  );

  it("lo comprado ya venció y el vencimiento todavía no llegó: tampoco da acceso", async () => {
    const ev = evento("INITIAL_PURCHASE", { expiration_at_ms: HOY + 5 * MIN });
    expect((await reintentar(ev, 10, async () => {})).body.motivo).toBe("evento atrasado");
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });

  it("reembolsaron la compra antes del reintento: tampoco revive", async () => {
    const ev = evento("INITIAL_PURCHASE");
    await reintentar(ev, 30, () =>
      entregar(
        evento("EXPIRATION", {
          expiration_at_ms: Date.now() - MIN,
          expiration_reason: "CUSTOMER_SUPPORT",
        }),
      ),
    );
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });

  it("un cambio de producto de antes del vencimiento no revive el plan", async () => {
    sembrar({ ...PAGA_PRO, store_period_end: iso(HOY + 5 * MIN) });
    const ev = evento("PRODUCT_CHANGE", { new_product_id: WEALTH, expiration_at_ms: HOY });
    await reintentar(ev, 20, () =>
      entregar(evento("EXPIRATION", { expiration_at_ms: HOY + 5 * MIN })),
    );
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });

  it("una renovación anterior al fin guardado no pisa la fecha", async () => {
    sembrar(PAGA_PRO);
    const ev = evento("RENEWAL", { expiration_at_ms: HOY + 5 * DIA });
    await reintentar(ev, 80, async () => {});
    expect(perfil()).toMatchObject({ plan: "progrupo", store_period_end: iso(HOY + 10 * DIA) });
  });

  it("compró Pro y subió a Wealth: el reintento de Pro no la baja", async () => {
    const ev = evento("INITIAL_PURCHASE");
    // Se acredita lo que quedaba: Wealth vence mucho antes que lo que decía Pro.
    await reintentar(ev, 20, () =>
      entregar(evento("INITIAL_PURCHASE", { product_id: WEALTH, expiration_at_ms: HOY + 2 * DIA })),
    );
    expect(perfil()).toMatchObject({ plan: "wealth", store_product_id: WEALTH });
  });

  it.each([
    ["EXPIRATION", { expiration_reason: "UNSUBSCRIBE" }],
    ["CANCELLATION", { cancel_reason: "BILLING_ERROR" }],
    ["BILLING_ISSUE", {}],
  ])("%s de un período viejo no toca a quien ya volvió a pagar", async (tipo, extra) => {
    sembrar({ ...PAGA_PRO, store_period_end: iso(HOY) });
    const ev = evento(tipo, { expiration_at_ms: HOY, ...extra });
    const fin = HOY + 30 * DIA;
    await reintentar(ev, 10, () => entregar(evento("RENEWAL", { expiration_at_ms: fin })));
    expect(perfil()).toMatchObject({
      plan: "progrupo",
      plan_pending: null,
      store_subscription_active: true,
      store_period_end: iso(fin),
    });
  });

  it("un reembolso sí corta, aunque sea un reintento y quede período por delante", async () => {
    sembrar(PAGA_PRO);
    const ev = evento("EXPIRATION", {
      expiration_at_ms: HOY,
      expiration_reason: "CUSTOMER_SUPPORT",
    });
    await reintentar(ev, 10, async () => {});
    expect(perfil()).toMatchObject({ plan: "ninguno", store_subscription_active: false });
  });
});

describe("lo que NO es un evento atrasado", () => {
  it("subir en Google Play deja un fin anterior al guardado: la primera entrega entra", async () => {
    sembrar({ ...PAGA_PRO, store_platform: "android", store_product_id: "cartera_progrupo:anual" });
    perfil().store_period_end = iso(HOY + 300 * DIA);
    const play = { store: "PLAY_STORE", product_id: "cartera_progrupo:anual" };
    await entregar(
      evento("PRODUCT_CHANGE", {
        ...play,
        new_product_id: "cartera_wealth:mensual",
        expiration_at_ms: HOY - 1,
      }),
    );
    expect(perfil()).toMatchObject({ plan: "wealth", store_period_end: iso(HOY + 300 * DIA) });
    await entregar(
      evento("INITIAL_PURCHASE", {
        ...play,
        product_id: "cartera_wealth:mensual",
        expiration_at_ms: HOY + 40 * DIA,
      }),
    );
    expect(perfil()).toMatchObject({ plan: "wealth", store_period_end: iso(HOY + 40 * DIA) });
  });

  it("vuelve a comprar después de un reembolso: entra, también si es un reintento", async () => {
    // Le reembolsaron un anual y el vencimiento dejó guardada la fecha original.
    sembrar({
      store_product_id: "cartera_progrupo_anual",
      store_period_end: iso(HOY + 200 * DIA),
    });
    const ev = evento("INITIAL_PURCHASE");
    base.falla = () => true;
    await entregar(ev);
    base.falla = () => false;
    pasan(10 * MIN);
    await entregar(ev);
    expect(perfil()).toMatchObject({ plan: "progrupo", store_subscription_active: true });
  });

  it("la bajada que se había pedido entra al renovar, aunque sea un reintento", async () => {
    sembrar({
      ...PAGA_PRO,
      plan: "wealth",
      store_product_id: WEALTH,
      store_product_pending: PRO,
      store_period_end: iso(HOY + 3 * 3_600_000),
    });
    // Apple renueva unas horas antes de que venza.
    const ev = evento("RENEWAL");
    base.falla = () => true;
    await entregar(ev);
    base.falla = () => false;
    pasan(10 * MIN);
    await entregar(ev);
    expect(perfil()).toMatchObject({ plan: "progrupo", store_product_id: PRO });
  });

  it("sin la hora del evento se aplica la regla completa, como un reintento", async () => {
    sembrar(PAGA_PRO);
    const viejo = { expiration_at_ms: HOY + 5 * DIA, event_timestamp_ms: null };
    expect((await entregar(evento("RENEWAL", viejo))).body.motivo).toBe("evento atrasado");
  });
});
