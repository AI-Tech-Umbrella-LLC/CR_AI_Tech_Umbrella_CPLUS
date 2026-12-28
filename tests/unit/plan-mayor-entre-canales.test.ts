/**
 * Con una suscripción en Stripe y otra en la tienda, la cuenta tiene el plan MAYOR de los dos que se
 * están pagando; cuando una termina, el de la que sigue; y se queda sin plan solo si no sigue
 * ninguna (David, 27-dic-2026).
 *
 * La tabla cruza cada par de planes, en los dos órdenes de compra, con lo que puede pasar de cada
 * lado. Después de CADA aviso se compara el plan de la cuenta con lo que está pagado de verdad, que
 * lleva la cuenta `tests/stubs/dos-canales.ts`. Webhooks y cron reales, base en memoria.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/supabase/service-role", async () => {
  const { base } = await import("../stubs/base-en-memoria");
  return { createServiceRoleClient: () => ({ from: base.from }) };
});
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));
const enStripe = vi.hoisted(() => vi.fn());
vi.mock("stripe", () => ({
  default: class {
    subscriptions = { retrieve: enStripe };
  },
}));

vi.mock("@/lib/auth/session", () => ({
  getUser: async () => ({ id: "11111111-2222-4333-8444-555555555555" }),
}));

import { PLAN_RANK, type PaidPlan } from "@/lib/plan";
import { registrarCambioDiferido } from "@/modules/account/api/cambio-diferido-actions";
import { transferirTienda } from "@/modules/account/services/store-fulfillment";

import { base, PERFIL_VACIO } from "../stubs/base-en-memoria";
import { Cuenta, HOY, USER } from "../stubs/dos-canales";

const PLANES = ["ess", "essplus", "progrupo", "wealth"] as const;
type Orden = "primero la web" | "primero la tienda";
const PARES = PLANES.flatMap((web) =>
  PLANES.flatMap((tienda) =>
    (["primero la web", "primero la tienda"] as Orden[]).map((o) => [web, tienda, o] as const),
  ),
);
const otros = (p: PaidPlan, lado: 1 | -1) =>
  PLANES.filter((x) => Math.sign(PLAN_RANK[x] - PLAN_RANK[p]) === lado);

type Paso = (c: Cuenta) => Promise<unknown>;
/** Llega el fin del período que vence antes: renueva, o termina si estaba cancelada. */
const cierra: Paso = (c) => c.cierraPrimera();
/** Lo que puede pasar con las dos compradas. Devuelve una lista de recorridos. */
const HECHOS: Record<string, (web: PaidPlan, tienda: PaidPlan) => Paso[][]> = {
  compra: () => [[]],
  "renuevan las dos, dos veces": () => [[cierra, cierra, cierra, cierra]],
  "baja en la web, y renueva": (web) =>
    otros(web, -1).map((p) => [(c) => c.cambiaWeb(p), cierra, cierra, cierra]),
  "baja en la tienda (cambio diferido), y renueva": (_web, tienda) =>
    otros(tienda, -1).map((p) => [(c) => c.cambiaTienda(p), cierra, cierra, cierra]),
  "baja en la tienda, y cancela antes de que entre": (_web, tienda) =>
    otros(tienda, -1).map((p) => [
      (c) => c.cambiaTienda(p),
      (c) => c.cancelaTienda(),
      cierra,
      cierra,
    ]),
  "sube en la web": (web) => otros(web, 1).map((p) => [(c) => c.cambiaWeb(p), cierra, cierra]),
  "sube en la tienda": (_web, tienda) =>
    otros(tienda, 1).map((p) => [(c) => c.cambiaTienda(p), cierra, cierra]),
  "cancela la web, y termina": () => [[(c) => c.cancelaWeb(), cierra, cierra]],
  "cancela la tienda, y vence": () => [[(c) => c.cancelaTienda(), cierra, cierra, cierra]],
  "cancela y reactiva cada una": () => [
    [
      (c) => c.cancelaWeb(),
      (c) => c.cancelaTienda(),
      (c) => c.cancelaWeb(false),
      (c) => c.cancelaTienda(false),
      cierra,
      cierra,
    ],
  ],
  "cancela las dos: sin plan recién cuando termina la última": () => [
    [(c) => c.cancelaWeb(), (c) => c.cancelaTienda(), cierra, cierra],
  ],
};

async function comprar(c: Cuenta, web: PaidPlan, tienda: PaidPlan, orden: Orden) {
  const compras =
    orden === "primero la web"
      ? [() => c.compraWeb(web), () => c.compraTienda(tienda)]
      : [() => c.compraTienda(tienda), () => c.compraWeb(web)];
  for (const compra of compras) {
    await compra();
    expect(c.plan).toBe(c.pagado());
    // Con tantas pruebas, un día de diferencia: que cada canal tenga su fecha.
    c.pasaAl(c.dia + 1);
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: HOY });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe.each(PARES)("web %s, tienda %s, %s", (web, tienda, orden) => {
  it.each(Object.entries(HECHOS))("%s", async (_n, recorridos) => {
    for (const pasos of recorridos(web, tienda)) {
      // Sin fallas, y con la base cayéndose en cada una de las operaciones de cada aviso.
      for (const falla of [null, 1, 2, 3, 4, 5]) {
        const c = new Cuenta(enStripe);
        c.falla = () => falla;
        await comprar(c, web, tienda, orden);
        for (const paso of pasos) {
          await paso(c);
          expect(c.plan).toBe(c.pagado());
          // El cron de todos los días no lo cambia.
          await c.cron();
          expect(c.plan).toBe(c.pagado());
        }
      }
    }
  });
});

describe("el cron llega antes que el aviso del cierre", () => {
  it("baja en Stripe con la tienda en un plan intermedio: queda el de la tienda", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("wealth");
    await c.cambiaWeb("ess");
    await c.compraTienda("progrupo");
    expect(c.plan).toBe("wealth");
    c.pasaAl(30);
    await c.cron();
    expect(c.plan).toBe("progrupo");
  });

  it("canceló la tienda y después pagó en la web: ese día no se queda sin plan", async () => {
    const c = new Cuenta(enStripe);
    await c.compraTienda("wealth");
    await c.cancelaTienda();
    c.pasaAl(5);
    await c.compraWeb("ess");
    c.pasaAl(31);
    await c.cron();
    expect(c.plan).toBe("ess");
  });
});

describe("lo que ya estaba protegido", () => {
  it("una compra mayor que llega cuando ya venció no da el plan", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    c.tienda = { plan: "wealth", sigue: "wealth", fin: 5, cancelada: false };
    const compra = c.evento("INITIAL_PURCHASE", "wealth");
    c.pasaAl(6);
    expect(await c.recibe(compra)).toMatchObject({ motivo: "evento atrasado" });
    expect(c.plan).toBe("ess");
  });

  it("una compra mayor reembolsada no revive con un reintento", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    c.tienda = { plan: "wealth", sigue: "wealth", fin: 30, cancelada: false };
    const compra = c.evento("INITIAL_PURCHASE", "wealth");
    await c.recibe(compra);
    expect(c.plan).toBe("wealth");
    c.pasaAl(2);
    await c.avisaTienda("EXPIRATION", "wealth", {
      expiration_at_ms: Date.now(),
      expiration_reason: "CUSTOMER_SUPPORT",
    });
    expect(c.plan).toBe("ess");
    c.pasaAl(2.01);
    expect(await c.recibe(compra)).toMatchObject({ motivo: "evento atrasado" });
    expect(c.plan).toBe("ess");
  });

  it("un vencimiento viejo no toca a quien ya renovó", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    await c.compraTienda("wealth");
    const viejo = c.evento("EXPIRATION", "wealth");
    await c.cierraWeb();
    await c.cierraTienda();
    c.pasaAl(c.dia + 1);
    expect(await c.recibe(viejo)).toMatchObject({ motivo: "evento atrasado" });
    expect(c.plan).toBe("wealth");
  });

  it("el mismo aviso dos veces deja la misma cuenta", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    c.tienda = { plan: "wealth", sigue: "wealth", fin: 30, cancelada: false };
    const compra = c.evento("INITIAL_PURCHASE", "wealth");
    await c.recibe(compra);
    const antes = { ...c.fila };
    await c.recibe(compra);
    expect(c.fila).toEqual(antes);
  });

  it("un producto que no es nuestro no toca la cuenta", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    const antes = { ...c.fila };
    c.tienda = { plan: "wealth", sigue: "wealth", fin: 30, cancelada: false };
    const r = await c.avisaTienda("INITIAL_PURCHASE", "wealth", { product_id: "otra_cosa" });
    expect(r).toMatchObject({ motivo: "producto desconocido" });
    expect(c.fila).toEqual(antes);
  });

  it("si Stripe no contesta, no se baja a nadie: error, para que reintenten", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    await c.compraTienda("wealth");
    enStripe.mockReset().mockRejectedValue(new Error("Stripe no responde"));
    await expect(c.avisaTienda("EXPIRATION", "wealth")).rejects.toThrow("Stripe no responde");
    expect(c.plan).toBe("wealth");
  });

  it("un precio de Stripe que no se reconoce no baja el plan", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("wealth");
    await c.compraTienda("ess");
    const sub = c.suscripcion();
    sub.items.data[0]!.price.lookup_key = "otra_cosa";
    enStripe.mockReset().mockResolvedValue(sub);
    await c.avisaTienda("RENEWAL", "ess");
    expect(c.plan).toBe("wealth");
  });
});

describe("el vencimiento de la tienda no llega nunca", () => {
  it("lo aplica el cron, y un aviso de Stripe no le devuelve el plan", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    await c.compraTienda("wealth");
    await c.cancelaTienda();
    expect(c.plan).toBe("wealth");
    c.pasaAl(31);
    c.tienda = null;
    await c.cron();
    expect(c.plan).toBe("ess");
    await c.cierraWeb();
    expect(c.plan).toBe("ess");
  });

  it("una bajada posterior en la web tampoco se lo devuelve", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("progrupo");
    await c.compraTienda("wealth");
    await c.cancelaTienda();
    c.pasaAl(31);
    c.tienda = null;
    await c.cron();
    await c.cierraWeb();
    expect(c.plan).toBe("progrupo");
    await c.cambiaWeb("ess");
    c.pasaAl(60);
    await c.cron();
    expect(c.plan).toBe("ess");
    await c.cierraWeb();
    expect(c.plan).toBe("ess");
  });

  it("si además terminó la web, queda sin plan y no en el de la web", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    c.pasaAl(10);
    await c.compraTienda("wealth");
    await c.cancelaTienda();
    await c.cancelaWeb();
    await c.cierraWeb();
    expect(c.plan).toBe("wealth");
    c.pasaAl(41);
    await c.cron();
    expect(c.plan).toBe("ninguno");
  });
});

it("cancelar la tienda no le quita el plan mayor que ya pagó por la web", async () => {
  const c = new Cuenta(enStripe);
  await c.compraTienda("ess");
  c.pasaAl(5);
  await c.compraWeb("wealth");
  await c.cambiaWeb("essplus");
  // Al cancelar, Stripe solo dice el precio de la bajada.
  await c.cancelaWeb();
  await c.cancelaTienda();
  expect(c.fila).toMatchObject({ plan: "wealth", plan_pending: null });
});

describe("el cambio diferido que anota la app en Google Play", () => {
  it("si por la web paga uno mayor que el nuevo, programa ese", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("progrupo");
    await c.compraTienda("wealth");
    expect(await registrarCambioDiferido("cartera_ess_mensual")).toEqual({ ok: true });
    expect(c.fila).toMatchObject({
      plan_pending: "progrupo",
      store_product_pending: "cartera_ess_mensual",
    });
    // El cron llega antes que la renovación: no le quita lo que paga por la web.
    c.pasaAl(31);
    await c.cron();
    expect(c.plan).toBe("progrupo");
    c.tienda!.sigue = "ess";
    await c.cierraTienda();
    expect(c.plan).toBe("progrupo");
  });

  it("si Stripe no contesta, anota el cambio y no programa la bajada", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("progrupo");
    await c.compraTienda("wealth");
    enStripe.mockReset().mockRejectedValue(new Error("Stripe no responde"));
    expect(await registrarCambioDiferido("cartera_ess_mensual")).toEqual({ ok: true });
    expect(c.fila).toMatchObject({
      plan_pending: null,
      store_product_pending: "cartera_ess_mensual",
    });
  });
});

describe("con un plan viejo en la tienda (sin hogar, y de más rango que Essential y Essential+)", () => {
  const producto = { product_id: "cartera_proplus_mensual" };
  const conPareja = () => {
    base.tablas.household_members = [
      { id: "m1", household_id: "h1", user_id: USER, role: "owner", status: "active" },
      { id: "m2", household_id: "h1", user_id: "pareja", role: "adult", status: "active" },
    ];
  };

  it("comprarlo no saca a la familia de quien paga uno con hogar por la web", async () => {
    const c = new Cuenta(enStripe);
    await c.compraWeb("essplus");
    conPareja();
    c.tienda = { plan: "pro", sigue: "pro", fin: 30.13, cancelada: false };
    await c.avisaTienda("INITIAL_PURCHASE", "pro", producto);
    await c.cierraWeb();
    expect(c.plan).toBe("essplus");
    expect(base.tablas.household_members![1]).toMatchObject({ status: "active" });
  });

  it("quien ya lo tenía no lo pierde al pagar Essential por la web, ni al renovar", async () => {
    const c = new Cuenta(enStripe);
    c.tienda = { plan: "pro", sigue: "pro", fin: 30.13, cancelada: false };
    await c.avisaTienda("INITIAL_PURCHASE", "pro", producto);
    await c.compraWeb("ess");
    expect(c.plan).toBe("pro");
    await c.cierraWeb();
    c.pasaAl(30.13);
    c.tienda.fin = 60;
    await c.avisaTienda("RENEWAL", "pro", producto);
    expect(c.plan).toBe("pro");
  });
});

it("una cuenta que quedó con el plan menor se corrige con el próximo aviso de cualquiera", async () => {
  for (const aviso of [
    (c: Cuenta) => c.cierraWeb(),
    (c: Cuenta) => c.cierraTienda(),
    (c: Cuenta) => c.cancelaWeb(),
  ]) {
    const c = new Cuenta(enStripe);
    await c.compraWeb("ess");
    await c.compraTienda("wealth");
    // Como la dejaba el código de antes.
    c.fila.plan = "ess";
    await aviso(c);
    expect(c.plan).toBe("wealth");
  }
});

it.each([
  ["wealth", "wealth"],
  ["ess", "progrupo"],
] as const)(
  "le transfieren una compra de Pro a quien paga %s en Stripe: queda %s",
  async (web, queda) => {
    const c = new Cuenta(enStripe);
    await c.compraWeb(web);
    const OTRA = "11111111-2222-4333-8444-666666666666";
    base.tablas.profiles!.push({
      ...PERFIL_VACIO,
      id: OTRA,
      plan: "progrupo",
      store_subscription_active: true,
      store_platform: "ios",
      store_product_id: "cartera_progrupo_mensual",
      store_period_end: new Date(HOY + 20 * 86_400_000).toISOString(),
      revenuecat_app_user_id: OTRA,
    });
    await transferirTienda({
      id: "rc_t",
      type: "TRANSFER",
      transferred_from: [OTRA],
      transferred_to: [USER],
      event_timestamp_ms: HOY,
      store: "APP_STORE",
    });
    expect(c.plan).toBe(queda);
    expect(base.tablas.profiles![1]!.plan).toBe("ninguno");
  },
);

it("le transfieren Pro a quien paga Max en la web y Essential en la tienda: sigue en Max", async () => {
  const c = new Cuenta(enStripe);
  await c.compraWeb("wealth");
  await c.cambiaWeb("ess");
  await c.compraTienda("ess");
  const OTRA = "11111111-2222-4333-8444-666666666666";
  base.tablas.profiles!.push({
    ...PERFIL_VACIO,
    id: OTRA,
    plan: "progrupo",
    store_subscription_active: true,
    store_platform: "ios",
    store_product_id: "cartera_progrupo_mensual",
    store_period_end: new Date(HOY + 20 * 86_400_000).toISOString(),
    revenuecat_app_user_id: OTRA,
  });
  await transferirTienda({
    id: "rc_t",
    type: "TRANSFER",
    transferred_from: [OTRA],
    transferred_to: [USER],
    event_timestamp_ms: HOY,
    store: "APP_STORE",
  });
  // Y la bajada que pidió en la web sigue en pie.
  expect(c.fila).toMatchObject({ plan: "wealth", plan_pending: "ess" });
});
