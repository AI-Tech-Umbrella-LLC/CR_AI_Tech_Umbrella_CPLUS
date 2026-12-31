/**
 * Quien pasó de Stripe a la tienda: qué renovación se anuncia en Cuenta y en `/suscripcion` (la de
 * siempre y la de la web v2). La fila la arman los webhooks REALES sobre una base en memoria, y las
 * pantallas la leen con los servicios reales; solo Stripe es falso.
 */
import { DomUtils, parseDocument } from "htmlparser2";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import type Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { base, PERFIL_VACIO, type Fila } from "../stubs/base-en-memoria";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: (f: unknown) => f,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (d: string) => {
    throw new Error(`redirect ${d}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/suscripcion",
  useSearchParams: () => new URLSearchParams(),
}));

const USER = "11111111-2222-4333-8444-555555555555";
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: USER }),
  requireUser: async () => ({ id: USER }),
}));
const cliente = {
  from: (t: string) => base.from(t),
  rpc: async () => ({ data: base.tablas.profiles![0]!.plan, error: null }),
};
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => cliente }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => cliente }));
vi.mock("@/modules/account/services/checkout-service", () => ({
  conCodigoDeReferido: async () => false,
}));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));
vi.mock("@/modules/account/api/subscription-actions", () => ({
  elegirPlanAction: vi.fn(),
  abrirFacturacionAction: vi.fn(),
  cancelarBajadaAction: vi.fn(),
}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));

const enStripe = vi.hoisted(() => vi.fn());
vi.mock("stripe", () => ({
  default: class {
    subscriptions = { retrieve: enStripe };
  },
}));

import PaginaAnterior from "@/app/(dashboard)/suscripcion/page";
import PaginaV2 from "@/app/(web-v2)/suscripcion-v2/page";
import { lineaDeRenovacion } from "@/lib/billing/subscription-detail-rules";
import type { Plan } from "@/lib/plan";
import { manejarEventoTienda } from "@/modules/account/services/store-fulfillment";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";
import { getDetalleSuscripcion } from "@/modules/account/services/subscription-detail";

const HOY = "2026-12-27T18:00:00.000Z";
const FIN_TIENDA = "2027-01-05T18:00:00.000Z";
const FIN_STRIPE = "2027-01-20T18:00:00.000Z";
const epoch = (iso: string) => Date.parse(iso) / 1000;

/** La suscripción de Stripe, que vence el 20 de enero. */
function sub(plan: string, extra: Partial<Stripe.Subscription> = {}) {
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
          current_period_end: epoch(FIN_STRIPE),
          price: {
            lookup_key: `carteraplus_${plan}_mensual`,
            recurring: { interval: "month" },
            metadata: {},
            unit_amount: 999,
          },
        },
      ],
    },
    ...extra,
  } as unknown as Stripe.Subscription;
}
const POR_TERMINAR = { cancel_at: epoch(FIN_STRIPE) };

/** Llega el aviso de Stripe, y desde ahí Stripe contesta lo mismo si se le pregunta. */
async function stripeDice(s: Stripe.Subscription) {
  enStripe.mockResolvedValue(s);
  await manejarSuscripcion(s);
}
/** Llega un aviso de la App Store. El período vence el 5 de enero. */
const tiendaDice = (type: string, plan: string, fin = FIN_TIENDA) =>
  manejarEventoTienda(
    {
      id: `rc_${type}`,
      type,
      app_user_id: USER,
      product_id: `cartera_${plan}_mensual`,
      expiration_at_ms: Date.parse(fin),
      event_timestamp_ms: Date.now(),
      store: "APP_STORE",
    },
    USER,
  );
const perfil = () => base.tablas.profiles![0]!;

/** Lo que dice Cuenta debajo del plan. */
async function cuenta() {
  const plan = perfil().plan as Plan;
  const d = await getDetalleSuscripcion({ plan, planEfectivo: plan });
  return d && lineaDeRenovacion(d);
}

async function texto(nodo: ReactNode) {
  const stream = await renderToReadableStream(nodo);
  await stream.allReady;
  return DomUtils.textContent(parseDocument(await new Response(stream).text())).replace(
    /\s+/g,
    " ",
  );
}
/** El texto de `/suscripcion`, en sus dos versiones. */
async function suscripcion(): Promise<string[]> {
  const consulta = { searchParams: Promise.resolve({}) };
  return [await texto(await PaginaAnterior(consulta)), await texto(await PaginaV2(consulta))];
}
async function suscripcionDice(si: string[], no: RegExp) {
  for (const t of await suscripcion()) {
    for (const s of si) expect(t).toContain(s);
    expect(t).not.toMatch(no);
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse(HOY) });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  for (const b of ["TIERS_V2", "WEB_V2", "M_SHELL_V2", "ALTAS_ABIERTAS"])
    vi.stubEnv(`NEXT_PUBLIC_${b}`, "1");
  enStripe.mockReset();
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

describe("1 · solo Stripe", () => {
  it("se anuncia la de Stripe", async () => {
    await stripeDice(sub("wealth"));
    expect(await cuenta()).toBe("Se renueva el 20 de enero de 2027");
    await suscripcionDice(["Estás en Max · próximo cobro el 20 de enero de 2027"], /se renueva el/);
  });

  it("ya terminó y su aviso no llegó: Cuenta no anuncia una renovación", async () => {
    await stripeDice(sub("wealth"));
    enStripe.mockResolvedValue(sub("wealth", { status: "canceled" }));
    expect(await cuenta()).toBeNull();
  });
});

describe("2 · solo la tienda", () => {
  it("se anuncia la de la tienda, sin preguntarle a Stripe", async () => {
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    expect(await cuenta()).toBe("Se renueva el 5 de enero de 2027");
    await suscripcionDice(
      ["Estás en Pro · se renueva el 5 de enero de 2027", "tu cuenta de Apple"],
      /próximo cobro|Programado/,
    );
    expect(enStripe).not.toHaveBeenCalled();
  });
});

describe("3 · los dos activos", () => {
  it("con el mismo plan: la de la tienda", async () => {
    await stripeDice(sub("progrupo"));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    expect(await cuenta()).toBe("Se renueva el 5 de enero de 2027");
    await suscripcionDice(["Estás en Pro · se renueva el 5 de enero de 2027"], /20 de enero/);
  });

  it("Max en Stripe y Essential en la tienda: la de Stripe, que es la que cobra Max", async () => {
    await stripeDice(sub("wealth"));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    expect(perfil()).toMatchObject({ plan: "wealth", store_subscription_active: true });
    expect(await cuenta()).toBe("Se renueva el 20 de enero de 2027");
    await suscripcionDice(
      ["Estás en Max · próximo cobro el 20 de enero de 2027", "Facturación y método de pago"],
      // Ni la fecha de la tienda, ni un cambio de plan que el servidor le va a rechazar.
      /5 de enero|se renueva el|Pasar a|Elegir/,
    );
  });

  it("con una bajada pedida en Stripe: ese día queda el de la tienda, si es mayor", async () => {
    await stripeDice(sub("wealth"));
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "progrupo", "2027-01-27T18:00:00.000Z");
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: "ess" });
    expect(await cuenta()).toBe("Cambia a Pro el 20 de enero de 2027");
    await suscripcionDice(
      ["Programado: pasás a Pro el 20 de enero de 2027"],
      /5 de enero|Seguir en/,
    );
  });

  it("lo mismo, pero la tienda tiene que renovar antes: no se sabe, y no se dice", async () => {
    await stripeDice(sub("wealth"));
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    expect(await cuenta()).toBeNull();
    await suscripcionDice(["Estás en Max."], /se renueva el|próximo cobro|Programado/);
  });

  it("cancela en la tienda, que daba el mayor: dice a qué plan pasa y cuándo", async () => {
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "wealth");
    await tiendaDice("CANCELLATION", "wealth");
    expect(await cuenta()).toBe("Cambia a Essential el 5 de enero de 2027");
    await suscripcionDice(["Programado: pasás a Essential el 5 de enero de 2027"], /20 de enero/);
    // Si la reactiva, vuelve a renovarse.
    await tiendaDice("UNCANCELLATION", "wealth");
    expect(await cuenta()).toBe("Se renueva el 5 de enero de 2027");
  });

  it("canceló en la tienda, pagó en la web y también la canceló: no se renueva", async () => {
    await tiendaDice("INITIAL_PURCHASE", "wealth", "2027-01-27T18:00:00.000Z");
    await tiendaDice("CANCELLATION", "wealth", "2027-01-27T18:00:00.000Z");
    const noSigue = "Tu plan no se renueva: lo conservás hasta el 27 de enero de 2027";
    expect(await cuenta()).toBe(noSigue);
    await stripeDice(sub("ess"));
    expect(await cuenta()).toBe("Cambia a Essential el 27 de enero de 2027");
    await stripeDice(sub("ess", POR_TERMINAR));
    expect(await cuenta()).toBe(noSigue);
    await stripeDice(sub("ess", { status: "canceled" }));
    expect(await cuenta()).toBe(noSigue);
  });

  it("con una bajada pedida en Stripe a un plan mayor que el de la tienda: queda ese", async () => {
    await stripeDice(sub("wealth"));
    await stripeDice(sub("progrupo"));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    expect(await cuenta()).toBe("Cambia a Pro el 20 de enero de 2027");
  });

  it("Essential en Stripe y Max en la tienda: Max desde la compra, con la fecha de la tienda", async () => {
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "wealth");
    expect(perfil().plan).toBe("wealth");
    expect(await cuenta()).toBe("Se renueva el 5 de enero de 2027");
    await suscripcionDice(
      ["Estás en Max · se renueva el 5 de enero de 2027"],
      /20 de enero|Programado/,
    );
  });

  it("una cuenta de antes, todavía con el plan menor: la de Stripe, sin prometer el mayor", async () => {
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "wealth");
    perfil().plan = "ess";
    expect(await cuenta()).toBe("Se renueva el 20 de enero de 2027");
    await suscripcionDice(
      ["Estás en Essential · próximo cobro el 20 de enero de 2027"],
      /5 de enero|Programado/,
    );
  });

  it("una bajada pedida en Stripe no se anuncia si el plan lo da la tienda", async () => {
    await stripeDice(sub("progrupo"));
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "wealth", "2027-01-27T18:00:00.000Z");
    expect(await cuenta()).toBe("Se renueva el 27 de enero de 2027");
    await suscripcionDice(["Estás en Max · se renueva el 27 de enero de 2027"], /Programado/);
  });
});

describe("4 · Stripe por terminar, con la tienda activa", () => {
  it("con el mismo plan: la de la tienda", async () => {
    await stripeDice(sub("progrupo", POR_TERMINAR));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    expect(await cuenta()).toBe("Se renueva el 5 de enero de 2027");
    await suscripcionDice(
      ["Estás en Pro · se renueva el 5 de enero de 2027"],
      /20 de enero|Cancelaste|no se renueva/,
    );
  });

  it("Max en Stripe y Essential en la tienda: Max no se renueva, cambia el día que termina", async () => {
    await stripeDice(sub("wealth", POR_TERMINAR));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    expect(await cuenta()).toBe("Cambia a Essential el 20 de enero de 2027");
    await suscripcionDice(
      [
        "Estás en Max. Para cambiar de plan o cancelar, entrá a las suscripciones de tu cuenta de Apple.",
        "Programado: pasás a Essential el 20 de enero de 2027",
      ],
      /se renueva el|próximo cobro|5 de enero/,
    );
    // Y es lo que pasa: la tienda renueva antes y no lo adelanta; al terminar Stripe, entra.
    vi.setSystemTime(Date.parse(FIN_TIENDA));
    await tiendaDice("RENEWAL", "ess", "2027-02-05T18:00:00.000Z");
    expect(perfil().plan).toBe("wealth");
    vi.setSystemTime(Date.parse(FIN_STRIPE));
    await stripeDice(sub("wealth", { status: "canceled" }));
    expect(perfil().plan).toBe("ess");
    expect(await cuenta()).toBe("Se renueva el 5 de febrero de 2027");
  });

  it("Essential en Stripe y Max en la tienda: la de la tienda", async () => {
    await stripeDice(sub("ess", POR_TERMINAR));
    await tiendaDice("INITIAL_PURCHASE", "wealth");
    expect(await cuenta()).toBe("Se renueva el 5 de enero de 2027");
    // Una cuenta de antes, todavía en Essential: Max entra con lo primero que pase.
    perfil().plan = "ess";
    expect(await cuenta()).toBe("Cambia a Max el 5 de enero de 2027");
    perfil().store_period_end = "2027-01-27T18:00:00.000Z";
    expect(await cuenta()).toBe("Cambia a Max el 20 de enero de 2027");
  });

  it("con una bajada pedida en la tienda: nombra el plan que va a quedar ese día", async () => {
    await stripeDice(sub("wealth", POR_TERMINAR));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    perfil().store_product_pending = "cartera_ess_mensual";
    expect(await cuenta()).toBe("Cambia a Essential el 20 de enero de 2027");
    await suscripcionDice(["pasás a Essential el 20 de enero de 2027"], /pasás a Pro/);
    // Si la tienda renueva después de que Stripe termine, ese día todavía es Pro.
    perfil().store_period_end = "2027-01-27T18:00:00.000Z";
    expect(await cuenta()).toBe("Cambia a Pro el 20 de enero de 2027");
  });

  it("Stripe no contesta: dice el plan, sin anunciar una renovación que no se confirmó", async () => {
    await stripeDice(sub("wealth", POR_TERMINAR));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    enStripe.mockRejectedValue(new Error("timeout"));
    expect(await cuenta()).toBeNull();
    await suscripcionDice(["Estás en Max."], /se renueva el|próximo cobro|Programado/);
  });
});

describe("5 · la tienda venció, con Stripe activo", () => {
  beforeEach(async () => {
    await stripeDice(sub("progrupo"));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    vi.setSystemTime(Date.parse("2027-01-06T18:00:00.000Z"));
  });

  it("y ya avisó: la de Stripe", async () => {
    await tiendaDice("EXPIRATION", "progrupo");
    expect(perfil()).toMatchObject({ plan: "progrupo", store_subscription_active: false });
    expect(await cuenta()).toBe("Se renueva el 20 de enero de 2027");
    await suscripcionDice(["próximo cobro el 20 de enero de 2027"], /5 de enero/);
  });

  it("y todavía no avisó: también la de Stripe, no una fecha que ya pasó", async () => {
    expect(perfil().store_subscription_active).toBe(true);
    expect(await cuenta()).toBe("Se renueva el 20 de enero de 2027");
    await suscripcionDice(["próximo cobro el 20 de enero de 2027"], /5 de enero/);
  });
});

it("venció la tienda, que daba un plan mayor: no se dice que Stripe cobra ese plan", async () => {
  await stripeDice(sub("ess"));
  await tiendaDice("INITIAL_PURCHASE", "wealth");
  await tiendaDice("RENEWAL", "wealth");
  expect(perfil().plan).toBe("wealth");
  vi.setSystemTime(Date.parse("2027-01-06T18:00:00.000Z"));
  expect(await cuenta()).toBeNull();
  await suscripcionDice(["Estás en Max."], /se renueva el|próximo cobro|5 de enero/);
  await tiendaDice("EXPIRATION", "wealth");
  expect(perfil().plan).toBe("ess");
  expect(await cuenta()).toBe("Se renueva el 20 de enero de 2027");
});

it("una bajada que quedó de Stripe no se anuncia con la fecha de la tienda", async () => {
  await stripeDice(sub("progrupo"));
  await stripeDice(sub("ess"));
  await tiendaDice("INITIAL_PURCHASE", "progrupo");
  expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: "ess" });
  // El plan lo da también la tienda: con las dos vivas queda el mayor, venza cuando venza.
  for (const fin of [FIN_TIENDA, "2027-02-10T18:00:00.000Z"]) {
    perfil().store_period_end = fin;
    expect(await cuenta()).toMatch(/^Se renueva el (5 de enero|10 de febrero) de 2027$/);
  }
  await suscripcionDice(["Estás en Pro · se renueva el 10 de febrero de 2027"], /Programado/);
});
