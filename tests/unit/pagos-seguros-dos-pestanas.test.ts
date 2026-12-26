/**
 * Dos pestañas no pueden abrir dos suscripciones. Un Stripe en memoria que recuerda clientes,
 * sesiones, suscripciones y claves de idempotencia; `crearCheckout` y el cumplimiento, REALES.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { base, PERFIL_VACIO } from "../stubs/base-en-memoria";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: base.from }),
}));
vi.mock("@/lib/referrals/service", () => ({ attributeReferralFromCookie: async () => "sin" }));
vi.mock("@/lib/referrals/aplicar", () => ({ referidoVigente: async () => false }));
vi.mock("@/modules/account/services/correo-bienvenida", () => ({
  enviarBienvenidaUnaVez: vi.fn(),
}));

const st = vi.hoisted(() => ({
  crear: vi.fn(),
  listar: vi.fn(),
  leer: vi.fn(),
  expirar: vi.fn(),
  subs: vi.fn(),
}));
vi.mock("stripe", () => ({
  default: class {
    prices = {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
        data: lookup_keys.map((k) => ({ id: `price_${k}` })),
      }),
    };
    subscriptions = { list: st.subs };
    checkout = {
      sessions: { create: st.crear, list: st.listar, retrieve: st.leer, expire: st.expirar },
    };
  },
}));

import { crearCheckout } from "@/modules/account/services/checkout-service";

type Sesion = {
  id: string;
  customer: string;
  mode: string;
  status: "open" | "complete" | "expired";
  url: string;
  precio: string;
};
let sesiones: Sesion[];
let suscripciones: Record<string, unknown>[];
let porPagina: number;
const HOY = Date.parse("2026-10-01T12:00:00.000Z");
const FIN = HOY / 1000 + 14 * 86_400;

const sesion = (id: string, extra: Partial<Sesion> = {}): Sesion => ({
  id,
  customer: "cus_1",
  mode: "subscription",
  status: "open",
  url: `https://checkout.test/${id}`,
  precio: "price_carteraplus_pro_mensual",
  ...extra,
});
const estado = (id: string) => sesiones.find((s) => s.id === id)!.status;
const abiertas = () => sesiones.filter((s) => s.customer === "cus_1" && s.status === "open");

/** La persona termina el pago en Stripe. Con la sesión expirada, Stripe no la deja. */
function pagar(id: string) {
  const s = sesiones.find((x) => x.id === id)!;
  if (s.status !== "open") return false;
  s.status = "complete";
  suscripciones.push({
    id: `sub_${id}`,
    status: "trialing",
    customer: s.customer,
    metadata: { userId: "u1" },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: FIN,
    items: {
      data: [
        {
          current_period_end: FIN,
          price: { id: s.precio, lookup_key: s.precio.replace("price_", ""), metadata: {} },
        },
      ],
    },
  });
  return true;
}

const abrir = (
  plan: "esencial" | "pro" | "max" = "pro",
  periodo: "mensual" | "anual" = "mensual",
) =>
  crearCheckout({
    userId: "u1",
    email: "vos@correo.com",
    plan,
    periodo,
    yaUsoPrueba: false,
    baseUrl: "https://app.test",
    origen: "empezar",
  });
const idDe = (r: { url?: string }) => r.url!.split("/").at(-1)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: HOY });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "");
  base.falla = () => false;
  base.tablas = {
    profiles: [{ ...PERFIL_VACIO, id: "u1", stripe_customer_id: "cus_1" }],
    household_members: [],
  };
  sesiones = [];
  suscripciones = [];
  porPagina = 100;

  // Lo más nuevo primero, como Stripe.
  st.listar
    .mockReset()
    .mockImplementation(
      async (p: { customer?: string; status?: string; starting_after?: string }) => {
        const todas = sesiones
          .filter((s) => !p.customer || s.customer === p.customer)
          .filter((s) => !p.status || s.status === p.status)
          .reverse();
        const desde = p.starting_after ? todas.findIndex((s) => s.id === p.starting_after) + 1 : 0;
        const data = todas.slice(desde, desde + porPagina).map((s) => ({ ...s }));
        return { data, has_more: desde + data.length < todas.length };
      },
    );
  st.leer.mockReset().mockImplementation(async (id: string) => ({
    ...sesiones.find((s) => s.id === id)!,
  }));
  st.expirar.mockReset().mockImplementation(async (id: string) => {
    const s = sesiones.find((x) => x.id === id)!;
    if (s.status !== "open") throw new Error("This Session is not in an expireable state.");
    s.status = "expired";
    return { ...s };
  });
  st.subs.mockReset().mockImplementation(async (p: { customer: string }) => ({
    data: suscripciones.filter((s) => s.customer === p.customer),
    has_more: false,
  }));
  // Idempotencia documentada: misma clave y mismos datos, la misma respuesta; con otros, error.
  const claves = new Map<string, { datos: string; respuesta: Sesion }>();
  let n = 0;
  st.crear
    .mockReset()
    .mockImplementation(
      async (
        p: { customer: string; mode: string; line_items: { price: string }[] },
        o?: { idempotencyKey?: string },
      ) => {
        const datos = JSON.stringify(p);
        const previa = o?.idempotencyKey ? claves.get(o.idempotencyKey) : undefined;
        if (previa) {
          if (previa.datos !== datos) throw new Error("Keys for idempotent requests…");
          return { ...previa.respuesta };
        }
        n += 1;
        const nueva = sesion(`cs_${n}`, {
          customer: p.customer,
          mode: p.mode,
          precio: p.line_items[0]!.price,
        });
        sesiones.push(nueva);
        if (o?.idempotencyKey) claves.set(o.idempotencyKey, { datos, respuesta: { ...nueva } });
        return { ...nueva };
      },
    );
});
afterEach(() => vi.useRealTimers());

describe("la segunda pestaña, con el primer pago abierto", () => {
  it("cierra el primero: solo se puede pagar uno", async () => {
    const a = idDe(await abrir());
    const b = idDe(await abrir());
    expect(a).not.toBe(b);
    expect(estado(a)).toBe("expired");
    expect(abiertas().map((s) => s.id)).toEqual([b]);
    expect(pagar(a)).toBe(false);
    expect(pagar(b)).toBe(true);
    expect(suscripciones).toHaveLength(1);
  });

  it("volver atrás y elegir otro plan u otro período abre el nuevo", async () => {
    await abrir("pro", "mensual");
    await abrir("max", "mensual");
    const r = await abrir("max", "anual");
    expect(r.ok).toBe(true);
    expect(abiertas().map((s) => s.precio)).toEqual(["price_carteraplus_max_anual"]);
    // Y volver al primero también, aunque sean los mismos datos de antes.
    expect((await abrir("pro", "mensual")).ok).toBe(true);
    expect(abiertas().map((s) => s.precio)).toEqual(["price_carteraplus_pro_mensual"]);
  });

  it("si el primero ya se pagó, no abre nada ni cierra nada", async () => {
    pagar(idDe(await abrir()));
    expect((await abrir("max")).motivo).toBe("ya_suscrito");
    expect(st.expirar).not.toHaveBeenCalled();
    expect(sesiones).toHaveLength(1);
  });
});

describe("el primero se paga justo en el medio", () => {
  it("antes de poder cerrarlo: ya está suscrito", async () => {
    const a = idDe(await abrir());
    const real = st.expirar.getMockImplementation()!;
    st.expirar.mockImplementation(async (id: string) => {
      pagar(id);
      return real(id);
    });
    expect((await abrir("max")).motivo).toBe("ya_suscrito");
    expect(estado(a)).toBe("complete");
    expect(sesiones).toHaveLength(1);
    expect(base.tablas.profiles![0]).toMatchObject({ plan: "pro" });
  });

  it("entre la primera consulta y el listado: ya no está abierta, y se detecta igual", async () => {
    const a = idDe(await abrir());
    const real = st.listar.getMockImplementation()!;
    st.listar.mockImplementation(async (p: unknown) => {
      pagar(a);
      return real(p);
    });
    expect((await abrir("max")).motivo).toBe("ya_suscrito");
    expect(st.expirar).not.toHaveBeenCalled();
    expect(sesiones).toHaveLength(1);
  });

  it("después de cerrarlo: Stripe no la deja pagar el viejo", async () => {
    const a = idDe(await abrir());
    const real = st.expirar.getMockImplementation()!;
    st.expirar.mockImplementation(async (id: string) => {
      const r = await real(id);
      expect(pagar(id)).toBe(false);
      return r;
    });
    const b = idDe(await abrir("max"));
    expect(estado(a)).toBe("expired");
    pagar(b);
    expect(suscripciones).toHaveLength(1);
  });

  it("se completó y la suscripción todavía no aparece: no le vuelve a pedir el pago", async () => {
    await abrir();
    st.expirar.mockImplementation(async (id: string) => {
      sesiones.find((s) => s.id === id)!.status = "complete";
      throw new Error("This Session is not in an expireable state.");
    });
    expect((await abrir()).motivo).toBe("ya_suscrito");
    expect(sesiones).toHaveLength(1);
  });
});

describe("no se puede cerrar el primero", () => {
  it("falla la red y sigue abierto: no abre otro", async () => {
    const a = idDe(await abrir());
    st.expirar.mockRejectedValue(new Error("ECONNRESET"));
    const r = await abrir();
    expect(r).toMatchObject({ ok: false });
    expect(r.motivo).toBeUndefined();
    expect(abiertas().map((s) => s.id)).toEqual([a]);
  });

  it("falla la red y tampoco se puede mirar cómo quedó: no abre otro", async () => {
    await abrir();
    st.expirar.mockRejectedValue(new Error("ECONNRESET"));
    st.leer.mockRejectedValue(new Error("ECONNRESET"));
    expect(await abrir()).toMatchObject({ ok: false });
    expect(sesiones).toHaveLength(1);
  });

  it("falla la red pero sí se cerró (o lo cerró la otra pestaña): sigue", async () => {
    await abrir();
    const real = st.expirar.getMockImplementation()!;
    st.expirar.mockImplementationOnce(async (id: string) => {
      await real(id);
      throw new Error("ECONNRESET");
    });
    expect((await abrir()).ok).toBe(true);
    expect(abiertas()).toHaveLength(1);
  });

  it("no se pueden listar: no abre otro", async () => {
    st.listar.mockRejectedValue(new Error("Stripe no responde"));
    expect(await abrir()).toMatchObject({ ok: false });
    expect(sesiones).toHaveLength(0);
  });
});

describe("qué se cierra", () => {
  it("una abierta en la última página también", async () => {
    porPagina = 2;
    sesiones = [
      sesion("vieja_abierta"),
      ...["a", "b", "c", "d"].map((id) => sesion(id, { status: "expired" })),
    ];
    await abrir();
    expect(estado("vieja_abierta")).toBe("expired");
    const alEmpezar = st.listar.mock.calls.filter(([p]) => !p.status);
    expect(alEmpezar).toHaveLength(3);
    expect(abiertas()).toHaveLength(1);
  });

  it("nunca una de otro cliente, ni una que no es de suscripción", async () => {
    sesiones = [sesion("ajena", { customer: "cus_2" }), sesion("suelta", { mode: "payment" })];
    await abrir();
    expect(estado("ajena")).toBe("open");
    expect(estado("suelta")).toBe("open");
    expect(st.expirar).not.toHaveBeenCalled();
  });
});

describe("dos pedidos a la vez", () => {
  it("iguales: Stripe les da la misma sesión", async () => {
    const [a, b] = await Promise.all([abrir(), abrir()]);
    expect(a!.ok && b!.ok).toBe(true);
    expect(a!.url).toBe(b!.url);
    expect(abiertas()).toHaveLength(1);
  });

  it("con una vieja abierta: la cierran los dos y queda una sola", async () => {
    await abrir();
    const [a, b] = await Promise.all([abrir(), abrir()]);
    expect(a!.url).toBe(b!.url);
    expect(abiertas()).toHaveLength(1);
  });

  it("con planes distintos: abre uno solo, y el otro anda al reintentar", async () => {
    const r = await Promise.all([abrir("pro"), abrir("max")]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(abiertas()).toHaveLength(1);
    expect((await abrir("max")).ok).toBe(true);
    expect(abiertas().map((s) => s.precio)).toEqual(["price_carteraplus_max_mensual"]);
  });

  it("uno que quedó atrás no abre otra encima de la nueva", async () => {
    // A lista, se demora, y mientras tanto B abre y vuelve a abrir.
    let seguir = () => {};
    const demora = new Promise<void>((ok) => (seguir = ok));
    const real = st.subs.getMockImplementation()!;
    let vez = 0;
    st.subs.mockImplementation(async (p: unknown) => {
      if (++vez === 2) await demora;
      return real(p);
    });
    const a = abrir();
    await vi.waitFor(() => expect(vez).toBe(2));
    await abrir();
    const ultima = idDe(await abrir());
    seguir();
    await a;
    expect(abiertas().map((s) => s.id)).toEqual([ultima]);
  });

  it("a los dos lados del cambio de ventana, con claves distintas: nunca quedan dos abiertas", async () => {
    const borde = Math.ceil(HOY / 600_000 + 1) * 600_000;
    // Con margen: `vi.waitFor` adelanta el reloj simulado.
    vi.setSystemTime(borde - 5_000);
    // Ninguno abre hasta que los dos listaron: los dos vieron que no había nada.
    const real = st.crear.getMockImplementation()!;
    let seguir = () => {};
    const losDos = new Promise<void>((ok) => (seguir = ok));
    st.crear.mockImplementation(async (...a: unknown[]) => {
      await losDos;
      return real(...a);
    });
    const a = abrir();
    await vi.waitFor(() => expect(st.crear).toHaveBeenCalledTimes(1));
    vi.setSystemTime(borde + 5);
    const b = abrir();
    await vi.waitFor(() => expect(st.crear).toHaveBeenCalledTimes(2));
    seguir();
    const r = await Promise.all([a, b]);
    const claves = st.crear.mock.calls.map((c) => c[1].idempotencyKey);
    expect(new Set(claves).size).toBe(2);
    expect(abiertas().length).toBeLessThanOrEqual(1);
    // A nadie se le da la dirección de un pago mientras hay otro abierto.
    expect(r.filter((x) => x.ok).length).toBeLessThanOrEqual(1);
    expect((await abrir()).ok).toBe(true);
    expect(abiertas()).toHaveLength(1);
  });

  it("la clave cambia con el tiempo: un error guardado por Stripe no bloquea un día entero", async () => {
    const clave = () => st.crear.mock.calls.at(-1)![1].idempotencyKey as string;
    st.crear.mockRejectedValue(new Error("500"));
    expect((await abrir()).ok).toBe(false);
    const primera = clave();
    await abrir();
    expect(clave()).toBe(primera);
    vi.setSystemTime(HOY + 11 * 60_000);
    await abrir();
    expect(clave()).not.toBe(primera);
  });
});
