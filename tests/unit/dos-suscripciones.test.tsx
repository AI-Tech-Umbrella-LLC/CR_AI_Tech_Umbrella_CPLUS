/**
 * Quien paga a la vez por la web y en la tienda: la frase sale en `/suscripcion` (las dos) y en
 * Configuración solo si Stripe y RevenueCat confirman que las dos se renuevan. La fila la arman los
 * webhooks REALES sobre una base en memoria; Stripe y RevenueCat son falsos.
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

// El resto de Configuración, que acá no se mira.
const nada = vi.hoisted(() => () => null);
vi.mock("@/modules/account/services/account-service", () => ({
  getAccountInfo: async () => {
    const plan = base.tablas.profiles![0]!.plan;
    return {
      ...{ email: "ana@example.com", name: "Ana", plan, planEfectivo: plan, heredadoDe: null },
      ...{ tokensUsed: 0, tokenLimit: 100, currency: "USD", notifications: {}, configured: true },
    };
  },
  getAccountDeletionInfo: async () => ({}),
  textoPlanHeredado: () => "",
}));
vi.mock("@/modules/account/services/ingest-address-service", () => ({
  getOrCreateIngestAddress: async () => null,
}));
vi.mock("@/modules/account/services/wallet-service", () => ({
  getWalletSettings: async () => null,
}));
vi.mock("@/modules/account/services/ingest-notices-service", () => ({
  listMyIngestNotices: async () => [],
  EMPTY_NOTICES: [],
}));
vi.mock("@/modules/personal-profile", () => ({
  HouseholdMembers: nada,
  listHouseholdMembers: async () => null,
}));
vi.mock("@/modules/assistant", () => ({ listMyMemoryAction: async () => [] }));
vi.mock("@/lib/referrals/service", () => ({ getMyReferral: async () => null }));
vi.mock("@/lib/time/user-time", () => ({ getUserTimezone: async () => null }));
vi.mock("@/lib/email/send", () => ({ isEmailConfigured: () => false }));
vi.mock("@/lib/ai/permiso/servicio", () => ({
  miPermisoIAParaAjustes: async () => ({ estado: "sin_decidir", nota: "" }),
}));
vi.mock("@/components/ai/permiso-ia/ajuste-permiso-ia", () => ({ AjustePermisoIA: nada }));
vi.mock("@/components/memory/memory-panel", () => ({ MemoryPanel: nada }));
vi.mock("@/modules/account/components/delete-account-button", () => ({
  DeleteAccountButton: nada,
}));
vi.mock("@/modules/account/components/export-data-button", () => ({ ExportDataButton: nada }));
vi.mock("@/modules/account/components/currency-selector", () => ({ CurrencySelector: nada }));
vi.mock("@/modules/account/components/timezone-selector", () => ({ TimezoneSelector: nada }));
vi.mock("@/modules/account/components/notification-prefs", () => ({ NotificationPrefs: nada }));
vi.mock("@/modules/account/components/ingest-notices", () => ({ IngestNotices: nada }));

const enStripe = vi.hoisted(() => vi.fn());
vi.mock("stripe", () => ({
  default: class {
    subscriptions = { retrieve: enStripe };
  },
}));

import Configuracion from "@/app/(dashboard)/configuracion/page";
import PaginaAnterior from "@/app/(dashboard)/suscripcion/page";
import PaginaV2 from "@/app/(web-v2)/suscripcion-v2/page";
import { manejarEventoTienda } from "@/modules/account/services/store-fulfillment";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

const FIN_TIENDA = "2027-01-05T18:00:00.000Z";
const FIN_STRIPE = "2027-01-20T18:00:00.000Z";
const epoch = (iso: string) => Date.parse(iso) / 1000;

function sub(plan: string, extra: Partial<Stripe.Subscription> = {}) {
  return {
    id: "sub_1",
    status: "active",
    metadata: { userId: USER },
    customer: "cus_1",
    cancel_at: null,
    cancel_at_period_end: false,
    pause_collection: null,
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
async function stripeDice(s: Stripe.Subscription) {
  enStripe.mockResolvedValue(s);
  await manejarSuscripcion(s);
}
type Donde = "ios" | "android";
const producto = (plan: string, d: Donde) =>
  d === "ios" ? `cartera_${plan}_mensual` : `cartera_${plan}:mensual`;
const tiendaDice = (type: string, plan: string, d: Donde = "ios") =>
  manejarEventoTienda(
    {
      id: `rc_${type}`,
      type,
      app_user_id: USER,
      original_app_user_id: USER,
      product_id: producto(plan, d),
      expiration_at_ms: Date.parse(FIN_TIENDA),
      event_timestamp_ms: Date.now(),
      store: d === "ios" ? "APP_STORE" : "PLAY_STORE",
    },
    USER,
  );

const pedir = vi.fn();
/** Lo que contesta RevenueCat por la suscripción de la tienda. */
function revenueCatDice(plan: string, d: Donde = "ios", extra: Fila = {}) {
  pedir.mockImplementation(async () =>
    Response.json({
      subscriber: {
        subscriptions: {
          [producto(plan, d)]: {
            store: d === "ios" ? "app_store" : "play_store",
            is_sandbox: false,
            expires_date: "2027-01-05T18:00:00Z",
            unsubscribe_detected_at: null,
            billing_issues_detected_at: null,
            refunded_at: null,
            ...extra,
          },
        },
      },
    }),
  );
}

async function pintar(nodo: ReactNode) {
  const stream = await renderToReadableStream(nodo);
  await stream.allReady;
  const html = await new Response(stream).text();
  return { html, texto: DomUtils.textContent(parseDocument(html)).replace(/\s+/g, " ") };
}
/** `/suscripcion` de siempre, la v2 y Configuración. */
async function pantallas() {
  const consulta = { searchParams: Promise.resolve({}) };
  return {
    anterior: await pintar(await PaginaAnterior(consulta)),
    v2: await pintar(await PaginaV2(consulta)),
    configuracion: await pintar(await Configuracion()),
  };
}
async function noSale() {
  const p = await pantallas();
  for (const { texto } of Object.values(p))
    expect(texto).not.toMatch(/dos suscripciones|(cobran|cobrar) las dos/);
  return p;
}
const BOTON = "Facturación y método de pago";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-27T18:00:00.000Z") });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_REVENUECAT_IOS_KEY", "appl_falsa");
  vi.stubEnv("NEXT_PUBLIC_REVENUECAT_ANDROID_KEY", "goog_falsa");
  vi.stubEnv("REVENUECAT_ACCEPT_SANDBOX", "");
  for (const b of ["TIERS_V2", "WEB_V2", "M_SHELL_V2", "ALTAS_ABIERTAS"])
    vi.stubEnv(`NEXT_PUBLIC_${b}`, "1");
  vi.stubGlobal("fetch", pedir);
  pedir.mockReset().mockRejectedValue(new Error("sin red"));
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
  vi.unstubAllGlobals();
});

describe("las dos se renuevan: se dice cuáles son, que se cobran y dónde se cancela cada una", () => {
  it.each([
    [
      "ios",
      "Tenés dos suscripciones activas y se cobran las dos: Max por la web y Essential en App Store. Cancelar una no cancela la otra: la de la web se cancela en ",
      " y la de App Store, en las suscripciones de tu cuenta de Apple.",
      "appl_falsa",
    ],
    [
      "android",
      "Tenés dos suscripciones activas y se cobran las dos: Max por la web y Essential en Google Play. Cancelar una no cancela la otra: la de la web se cancela en ",
      " y la de Google Play, en las suscripciones de Google Play.",
      "goog_falsa",
    ],
  ] as const)("%s", async (d, antes, despues, clave) => {
    await stripeDice(sub("wealth"));
    await tiendaDice("INITIAL_PURCHASE", "ess", d);
    revenueCatDice("ess", d);
    const { anterior, v2, configuracion } = await pantallas();
    for (const { texto } of [anterior, v2]) {
      expect(texto).toContain(`${antes}«${BOTON}»${despues}`);
      expect(texto).toContain("Estás en Max · próximo cobro el 20 de enero de 2027");
      // El botón que nombra la frase, una sola vez.
      expect(texto.split(BOTON)).toHaveLength(3);
    }
    expect(configuracion.texto).toContain(`${antes}Suscripción${despues}`);
    expect(configuracion.html).toContain('href="/suscripcion"');
    expect(pedir).toHaveBeenCalledWith(
      `https://api.revenuecat.com/v1/subscribers/${USER}`,
      expect.objectContaining({ headers: { Authorization: `Bearer ${clave}` } }),
    );
  });

  it("el mismo plan en los dos: las nombra a las dos y muestra el botón, que antes no salía", async () => {
    await stripeDice(sub("progrupo"));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    const sin = await noSale();
    expect(sin.anterior.texto + sin.v2.texto).not.toContain(BOTON);

    revenueCatDice("progrupo");
    const { anterior, v2, configuracion } = await pantallas();
    for (const { texto } of [anterior, v2]) {
      expect(texto).toContain("Estás en Pro · se renueva el 5 de enero de 2027");
      expect(texto).toContain("Pro por la web y Pro en App Store");
      expect(texto.split(BOTON)).toHaveLength(3);
      // «Tu suscripción se gestiona desde la app» diría que hay una sola.
      expect(texto).not.toContain("Tu suscripción se gestiona");
    }
    expect(configuracion.texto).toContain("Pro por la web y Pro en App Store");
  });

  it("con una bajada pedida en Stripe, nombra el plan que hoy se paga", async () => {
    await stripeDice(sub("wealth"));
    await stripeDice(sub("ess"));
    await tiendaDice("INITIAL_PURCHASE", "progrupo");
    revenueCatDice("progrupo");
    for (const { texto } of Object.values(await pantallas()))
      expect(texto).toContain("Max por la web y Pro en App Store");
  });
});

it("una bajada pedida en la tienda no cambia lo que se paga por la web", async () => {
  await stripeDice(sub("ess"));
  await tiendaDice("INITIAL_PURCHASE", "wealth");
  await tiendaDice("RENEWAL", "wealth");
  await tiendaDice("PRODUCT_CHANGE", "ess");
  expect(base.tablas.profiles![0]).toMatchObject({ plan: "wealth", plan_pending: "ess" });
  revenueCatDice("wealth");
  for (const { texto } of Object.values(await pantallas()))
    expect(texto).toContain("Essential por la web y Max en App Store");
});

it("Google Play sin el base plan en el nombre del producto: también la reconoce", async () => {
  await stripeDice(sub("wealth"));
  await tiendaDice("INITIAL_PURCHASE", "ess", "android");
  revenueCatDice("ess", "android");
  const { subscriber } = await (await pedir()).json();
  const viva = Object.values(subscriber.subscriptions)[0];
  pedir.mockImplementation(async () =>
    Response.json({ subscriber: { subscriptions: { cartera_ess: viva } } }),
  );
  expect((await pantallas()).v2.texto).toContain("Max por la web y Essential en Google Play");
});

describe("en prueba gratis todavía no se cobró: dice que se van a cobrar", () => {
  it("la de la web", async () => {
    const enPrueba = { status: "trialing", trial_end: epoch(FIN_STRIPE) } as const;
    await stripeDice(sub("wealth", enPrueba));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    revenueCatDice("ess");
    for (const { texto } of Object.values(await pantallas()))
      expect(texto).toContain("Tenés dos suscripciones activas y se van a cobrar las dos: Max");
  });

  it("la de la tienda", async () => {
    await stripeDice(sub("wealth"));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    revenueCatDice("ess", "ios", { period_type: "trial" });
    for (const { texto } of Object.values(await pantallas()))
      expect(texto).toContain("Tenés dos suscripciones activas y se van a cobrar las dos: Max");
  });
});

describe("si algo no se confirma, no sale", () => {
  beforeEach(async () => {
    await stripeDice(sub("wealth"));
    await tiendaDice("INITIAL_PURCHASE", "ess");
    revenueCatDice("ess");
  });

  it.each([
    ["baja con fecha", { cancel_at: epoch(FIN_STRIPE) }],
    ["baja al fin del período", { cancel_at_period_end: true }],
    ["terminada", { status: "canceled" }],
    ["el cobro está fallando", { status: "past_due" }],
    ["cobro en pausa", { pause_collection: { behavior: "void", resumes_at: null } }],
  ] as [string, Partial<Stripe.Subscription>][])("Stripe: %s", async (_n, extra) => {
    enStripe.mockResolvedValue(sub("wealth", extra));
    await noSale();
    expect(pedir).not.toHaveBeenCalled();
  });

  it("Stripe no contesta", async () => {
    enStripe.mockRejectedValue(new Error("timeout"));
    await noSale();
  });

  it("canceló en la tienda: nuestra fila no lo sabe, RevenueCat sí", async () => {
    await tiendaDice("CANCELLATION", "ess");
    expect(base.tablas.profiles![0]).toMatchObject({
      store_subscription_active: true,
      plan_pending: null,
    });
    revenueCatDice("ess", "ios", { unsubscribe_detected_at: "2026-12-26T10:00:00Z" });
    await noSale();
    expect(pedir).toHaveBeenCalled();
  });

  it.each([
    ["el cobro está fallando", { billing_issues_detected_at: "2026-12-26T10:00:00Z" }],
    ["la reembolsaron", { refunded_at: "2026-12-26T10:00:00Z" }],
    ["ya venció", { expires_date: "2026-12-20T10:00:00Z" }],
    ["es de prueba", { is_sandbox: true }],
    ["la paga un familiar", { ownership_type: "FAMILY_SHARED" }],
    ["la pausó", { auto_resume_date: "2027-03-05T18:00:00Z" }],
    ["es de otra tienda", { store: "play_store" }],
    ["falta el dato de la cancelación", { unsubscribe_detected_at: undefined }],
  ])("RevenueCat: %s", async (_n, extra) => {
    revenueCatDice("ess", "ios", extra);
    await noSale();
  });

  it("RevenueCat: solo conoce otro plan", async () => {
    revenueCatDice("progrupo");
    await noSale();
  });

  it.each([
    ["no contesta", async () => Promise.reject(new DOMException("tarde", "TimeoutError"))],
    ["responde un error", async () => new Response("no", { status: 500 })],
    ["responde otra cosa", async () => Response.json({ hola: 1 })],
  ])("RevenueCat %s", async (_n, respuesta) => {
    pedir.mockImplementation(respuesta);
    await noSale();
  });

  it("sin la clave de esa tienda no pregunta", async () => {
    vi.stubEnv("NEXT_PUBLIC_REVENUECAT_IOS_KEY", "");
    await noSale();
    expect(pedir).not.toHaveBeenCalled();
  });

  it("sin una compra registrada en RevenueCat no pregunta: crearía un cliente", async () => {
    base.tablas.profiles![0]!.revenuecat_app_user_id = null;
    await noSale();
    expect(pedir).not.toHaveBeenCalled();
  });
});

it.each([
  ["solo Stripe", () => stripeDice(sub("wealth"))],
  ["solo la tienda", () => tiendaDice("INITIAL_PURCHASE", "ess")],
])("%s: no sale, y no se le pregunta a RevenueCat", async (_n, preparar) => {
  await preparar();
  revenueCatDice("ess");
  await noSale();
  expect(pedir).not.toHaveBeenCalled();
});

it("con las de prueba aceptadas, como en el webhook, también cuentan", async () => {
  vi.stubEnv("REVENUECAT_ACCEPT_SANDBOX", "1");
  await stripeDice(sub("wealth"));
  await tiendaDice("INITIAL_PURCHASE", "ess");
  revenueCatDice("ess", "ios", { is_sandbox: true });
  expect((await pantallas()).v2.texto).toContain("Tenés dos suscripciones activas");
});
