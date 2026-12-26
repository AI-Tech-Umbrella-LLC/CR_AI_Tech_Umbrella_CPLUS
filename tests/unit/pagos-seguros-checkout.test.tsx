/**
 * Nadie paga dos veces. La persona pagó y nuestra base no lo guardó: la fila dice «sin plan», pero
 * Stripe tiene la suscripción. Cumplimiento, checkout y páginas REALES sobre una base en memoria que
 * falla a pedido; solo se finge el cliente de Stripe.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { base, PERFIL_VACIO, type Fila } from "../stubs/base-en-memoria";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: base.from }),
}));

const st = vi.hoisted(() => ({
  subs: [] as Record<string, unknown>[],
  sesion: null as Record<string, unknown> | null,
  porPagina: 100,
  list: vi.fn(),
  crearSesion: vi.fn(),
  crearCliente: vi.fn(),
  leerSub: vi.fn(),
}));
vi.mock("stripe", () => ({
  default: class {
    prices = {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
        data: lookup_keys.map((k) => ({ id: `price_${k}` })),
      }),
    };
    customers = { create: st.crearCliente };
    subscriptions = { list: st.list, retrieve: st.leerSub };
    checkout = {
      sessions: {
        create: st.crearSesion,
        retrieve: async () => st.sesion,
        list: async () => ({ data: [], has_more: false }),
      },
    };
  },
}));

const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/auth/session", () => ({
  getUser: async () => ({ id: "u1", email: "vos@correo.com" }),
  isSupabaseConfigured: () => true,
}));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));
vi.mock("@/lib/referrals/service", () => ({ attributeReferralFromCookie: async () => "sin" }));
vi.mock("@/lib/referrals/aplicar", () => ({ referidoVigente: async () => false }));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(async () => ({ enviado: true })),
}));
vi.mock("@/modules/personal-profile", () => ({ Wizard: () => <p>wizard</p> }));
vi.mock("@/modules/personal-profile/services/profile-service", () => ({
  getDraft: async () => ({}),
}));

import BienvenidaPage from "@/app/(onboarding)/bienvenida/page";
import PagarPage from "@/app/empezar/pagar/page";
import { crearCheckout, MENSAJE_YA_SUSCRITO } from "@/modules/account/services/checkout-service";
import { cumplirCheckout } from "@/modules/account/services/stripe-fulfillment";

const FIN = Math.floor(Date.now() / 1000) + 14 * 86_400;
const perfil = () => base.tablas.profiles![0]!;

function sub(id: string, status = "trialing", extra: Fila = {}) {
  return {
    id,
    status,
    customer: "cus_1",
    metadata: { userId: "u1" },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: FIN,
    items: {
      data: [
        {
          id: "si_1",
          current_period_end: FIN,
          price: { id: "p", lookup_key: "carteraplus_pro_mensual", recurring: null },
        },
      ],
    },
    ...extra,
  };
}
const sesionPagada = (extra: Fila = {}) => ({
  id: "cs_1",
  metadata: { userId: "u1" },
  payment_status: "paid",
  subscription: sub("sub_1"),
  ...extra,
});

const abrir = () =>
  crearCheckout({
    userId: "u1",
    email: "vos@correo.com",
    plan: "pro",
    yaUsoPrueba: false,
    baseUrl: "https://app.test",
    origen: "empezar",
  });

/** Corre una página: a dónde redirige, o qué muestra. */
async function ver(pagina: () => Promise<React.ReactNode>) {
  try {
    return { html: renderToStaticMarkup(await pagina()) };
  } catch (err) {
    const m = /^REDIRECT:(.*)$/.exec((err as Error).message);
    if (!m) throw err;
    return { va: m[1] };
  }
}
const pagar = () =>
  ver(() => PagarPage({ searchParams: Promise.resolve({ plan: "pro", oferta: "vista" }) }));
const bienvenida = (session_id = "cs_1") =>
  ver(() => BienvenidaPage({ searchParams: Promise.resolve({ session_id }) }));

const soloLectura = (_t: string, v: string) => v === "update";
const todoCaido = () => true;

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "");
  base.falla = () => false;
  base.tablas = {
    profiles: [{ ...PERFIL_VACIO, id: "u1", stripe_customer_id: "cus_1" }],
    household_members: [],
  };
  st.subs = [];
  st.sesion = null;
  st.porPagina = 100;
  redirect.mockClear();
  st.leerSub.mockReset().mockImplementation(async (id: string) => st.subs.find((s) => s.id === id));
  st.list.mockReset().mockImplementation(async (p: { starting_after?: string }) => {
    const desde = p.starting_after ? st.subs.findIndex((s) => s.id === p.starting_after) + 1 : 0;
    const data = st.subs.slice(desde, desde + st.porPagina);
    return { data, has_more: desde + data.length < st.subs.length };
  });
  st.crearSesion.mockReset().mockResolvedValue({ url: "https://checkout.test/x" });
  // Como Stripe: la misma clave de idempotencia devuelve el mismo cliente.
  const porClave = new Map<string, { id: string }>();
  let n = 0;
  st.crearCliente.mockReset().mockImplementation(async (_p, o?: { idempotencyKey?: string }) => {
    const clave = o?.idempotencyKey ?? `sin-clave-${n}`;
    if (!porClave.has(clave)) porClave.set(clave, { id: `cus_nuevo_${++n}` });
    return porClave.get(clave)!;
  });
});

describe("crearCheckout le pregunta a Stripe antes de cobrar", () => {
  it.each(["active", "trialing", "past_due"])(
    "una suscripción %s que nuestra fila no tiene: no abre el pago y pone la cuenta al día",
    async (estado) => {
      st.subs = [sub("sub_1", estado)];
      expect(await abrir()).toEqual({
        ok: false,
        motivo: "ya_suscrito",
        message: MENSAJE_YA_SUSCRITO,
      });
      expect(st.crearSesion).not.toHaveBeenCalled();
      expect(st.list.mock.calls[0]![0]).toMatchObject({ customer: "cus_1", status: "all" });
      expect(perfil()).toMatchObject({ plan: "pro", stripe_subscription_id: "sub_1" });
    },
  );

  it("la encuentra aunque esté en la segunda página", async () => {
    st.porPagina = 2;
    st.subs = [sub("a", "canceled"), sub("b", "canceled"), sub("sub_1")];
    expect((await abrir()).motivo).toBe("ya_suscrito");
    expect(st.list).toHaveBeenCalledTimes(2);
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("con dos vivas, toma la que no está cancelada", async () => {
    st.subs = [sub("sub_vieja", "active", { cancel_at: FIN }), sub("sub_1")];
    await abrir();
    expect(perfil()).toMatchObject({ stripe_subscription_id: "sub_1", plan_pending: null });
  });

  it("las que ya terminaron no frenan un pago nuevo", async () => {
    st.subs = [sub("a", "canceled"), sub("b", "incomplete_expired"), sub("c", "unpaid")];
    expect(await abrir()).toEqual({ ok: true, url: "https://checkout.test/x" });
  });

  it("si Stripe no contesta, no abre el pago", async () => {
    st.list.mockRejectedValue(new Error("Stripe no responde"));
    expect(await abrir()).toMatchObject({ ok: false });
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("si no se pudo guardar, igual dice que ya está suscrito", async () => {
    st.subs = [sub("sub_1")];
    base.falla = soloLectura;
    expect((await abrir()).motivo).toBe("ya_suscrito");
    expect(st.crearSesion).not.toHaveBeenCalled();
    expect(perfil().plan).toBe("ninguno");
  });
});

describe("la base falla al buscar o guardar el cliente", () => {
  it("no se puede leer si ya paga: no crea nada", async () => {
    base.falla = todoCaido;
    expect(await abrir()).toMatchObject({ ok: false });
    expect(st.crearCliente).not.toHaveBeenCalled();
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("falla justo la lectura de cómo paga: tampoco abre el pago", async () => {
    let lecturas = 0;
    base.falla = (_t, v) => v === "select" && ++lecturas === 1;
    expect(await abrir()).toMatchObject({ ok: false });
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("falla justo la lectura del cliente: no crea uno nuevo", async () => {
    let lecturas = 0;
    base.falla = (_t, v) => v === "select" && ++lecturas === 2;
    expect(await abrir()).toMatchObject({ ok: false });
    expect(st.crearCliente).not.toHaveBeenCalled();
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("no se puede guardar el cliente: no abre el pago, y el segundo intento usa el mismo", async () => {
    perfil().stripe_customer_id = null;
    base.falla = soloLectura;
    expect(await abrir()).toMatchObject({ ok: false });
    expect(st.crearSesion).not.toHaveBeenCalled();
    base.falla = () => false;
    expect((await abrir()).ok).toBe(true);
    expect(st.crearSesion.mock.calls[0]![0].customer).toBe("cus_nuevo_1");
  });

  it("cambió de correo después de no poder guardarlo: Stripe no rechaza la clave", async () => {
    perfil().stripe_customer_id = null;
    await abrir();
    perfil().stripe_customer_id = null;
    await crearCheckout({
      userId: "u1",
      email: "otra@correo.com",
      plan: "pro",
      yaUsoPrueba: false,
      baseUrl: "https://app.test",
    });
    const claves = st.crearCliente.mock.calls.map((c) => c[1].idempotencyKey as string);
    expect(new Set(claves).size).toBe(2);
    expect(claves.join()).not.toContain("correo");
  });

  it("dos pedidos a la vez terminan con el mismo cliente", async () => {
    perfil().stripe_customer_id = null;
    const r = await Promise.all([abrir(), abrir()]);
    expect(r.map((x) => x.ok)).toEqual([true, true]);
    expect(st.crearCliente).toHaveBeenCalledTimes(2);
    expect(new Set(st.crearSesion.mock.calls.map((c) => c[0].customer))).toEqual(
      new Set(["cus_nuevo_1"]),
    );
    expect(perfil().stripe_customer_id).toBe("cus_nuevo_1");
  });
});

describe("cumplirCheckout separa «pagado sin guardar» de «sin pagar»", () => {
  const casos: [string, () => void, boolean][] = [
    ["la base falla al guardar", () => (base.falla = soloLectura), true],
    ["la base no responde", () => (base.falla = todoCaido), true],
    [
      "no se puede leer la suscripción",
      () => {
        st.sesion = sesionPagada({ subscription: "sub_1" });
        st.leerSub.mockRejectedValue(new Error("Stripe no responde"));
      },
      true,
    ],
    ["no está pagada", () => (st.sesion = sesionPagada({ payment_status: "unpaid" })), false],
    ["no existe", () => (st.sesion = {}), false],
    [
      "es de otra persona, con la base caída",
      () => {
        st.sesion = sesionPagada({ metadata: { userId: "otro" } });
        base.falla = todoCaido;
      },
      false,
    ],
    [
      "es de una suscripción que ya terminó",
      () => (st.sesion = sesionPagada({ subscription: sub("sub_1", "canceled") })),
      false,
    ],
    [
      "es de una suscripción que ya terminó, con la base caída",
      () => {
        st.sesion = sesionPagada({ subscription: sub("sub_1", "canceled") });
        base.falla = todoCaido;
      },
      false,
    ],
  ];
  it.each(casos)("%s", async (_n, preparar, pagado) => {
    st.sesion = sesionPagada();
    preparar();
    const r = await cumplirCheckout("cs_1", "u1");
    expect(r.ok).toBe(false);
    expect("pagado" in r && r.pagado === true).toBe(pagado);
  });
});

it("con un cupón del 100 % Stripe dice `no_payment_required`: también está pagado", async () => {
  st.sesion = sesionPagada({ payment_status: "no_payment_required", status: "complete" });
  expect(await cumplirCheckout("cs_1", "u1")).toEqual({ ok: true, plan: "pro" });
  // Sin completarla no hay suscripción ni pago: no se le dice que lo recibimos.
  st.sesion = sesionPagada({
    payment_status: "no_payment_required",
    status: "open",
    subscription: null,
  });
  expect(await cumplirCheckout("cs_1", "u1")).not.toHaveProperty("pagado");
});

describe("/bienvenida al volver de Stripe", () => {
  const RECIBIDO = /Recibimos tu pago\..*No hace falta que pagues de nuevo\..*Actualizar/s;

  it("todo bien: sigue al onboarding", async () => {
    st.sesion = sesionPagada();
    expect((await bienvenida()).html).toContain("wizard");
  });

  it.each([
    ["no se pudo guardar", soloLectura],
    ["la base no responde", todoCaido],
  ])("pagó y %s: se queda, no la manda a pagar", async (_n, falla) => {
    st.sesion = sesionPagada();
    base.falla = falla;
    const r = await bienvenida();
    expect(r.html).toMatch(RECIBIDO);
    expect(r.html).toContain('href="/bienvenida?session_id=cs_1"');
    expect(redirect).not.toHaveBeenCalled();

    // «Actualizar», con la base de vuelta.
    base.falla = () => false;
    expect((await bienvenida()).html).toContain("wizard");
    expect(perfil().plan).toBe("pro");
  });

  it("sin pagar: a /empezar, como siempre", async () => {
    st.sesion = sesionPagada({ payment_status: "unpaid" });
    expect((await bienvenida()).va).toBe("/empezar?reanudar=1");
  });

  it("con el session_id de otra persona nunca dice que recibimos su pago", async () => {
    st.sesion = sesionPagada({ metadata: { userId: "otro" } });
    expect((await bienvenida()).va).toBe("/empezar?reanudar=1");
    base.falla = todoCaido;
    await expect(bienvenida()).rejects.toThrow();
  });
});

describe("/empezar/pagar en el segundo intento de quien ya pagó", () => {
  it("la cuenta quedó al día: al panel, sin abrir otro pago", async () => {
    st.subs = [sub("sub_1")];
    expect((await pagar()).va).toBe("/dashboard");
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("la base sigue sin guardar: «Recibimos tu pago», nunca a /empezar", async () => {
    st.subs = [sub("sub_1")];
    base.falla = soloLectura;
    const r = await pagar();
    expect(r.html).toContain("Recibimos tu pago.");
    expect(r.html).toContain("/empezar/pagar?plan=pro&amp;periodo=mensual&amp;oferta=vista");
    expect(redirect).not.toHaveBeenCalled();
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("la base no responde: no abre el pago ni la trata como si no pagara", async () => {
    base.falla = todoCaido;
    await expect(pagar()).rejects.toThrow();
    expect(redirect).not.toHaveBeenCalled();
    expect(st.crearSesion).not.toHaveBeenCalled();
  });

  it("quien no pagó sigue yendo a Stripe", async () => {
    expect((await pagar()).va).toBe("https://checkout.test/x");
  });
});
