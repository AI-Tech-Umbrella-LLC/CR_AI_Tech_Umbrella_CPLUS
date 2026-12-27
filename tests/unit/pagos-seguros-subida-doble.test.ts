/**
 * La misma subida pedida dos veces a la vez (dos pestañas, doble toque) cobra UNA diferencia.
 *
 * Un Stripe en memoria que cobra, recuerda las claves de idempotencia como el de verdad (la misma
 * clave repite la respuesta, incluidos un rechazo y un error 500; en curso responde 409; con otros datos la rechaza)
 * y atiende los pedidos en el orden que pide cada prueba. Se recorren TODOS los órdenes posibles de
 * las llamadas de dos pedidos, con el webhook (`manejarSuscripcion`) REAL y una base en memoria.
 */
import { AsyncLocalStorage } from "node:async_hooks";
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

const st = vi.hoisted(() => ({ retrieve: vi.fn(), update: vi.fn() }));
vi.mock("stripe", () => ({
  default: class {
    prices = {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
        data: lookup_keys.map((k) => ({ id: `price_${k}` })),
      }),
    };
    subscriptions = st;
  },
}));

import {
  cambiarPlanStripe,
  deshacerBajadaStripe,
} from "@/modules/account/services/cambio-plan-stripe";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

type Destino = "ess" | "essplus" | "progrupo" | "wealth";
type Pedido = "A" | "B";
type Params = {
  items?: { price: string }[];
  proration_behavior: string;
  metadata?: Record<string, string>;
};

const FIN = Math.floor(Date.now() / 1000) + 20 * 86_400;
const FIN_ISO = new Date(FIN * 1000).toISOString();
/** Precios inventados, con diferencias que no se confunden entre sí. */
const PRECIO: Record<string, number> = { ess: 1, essplus: 10, progrupo: 100, wealth: 1000 };
const lookup = (plan: string) => `carteraplus_${plan}_mensual`;

let plan: string;
let fin: number;
/** Falla del servidor de Stripe en el próximo cobro. */
let falla500: boolean;
let metadata: Record<string, string>;
let pendingUpdate: { expires_at: number } | null;
/** Lo que se le cobró (o acreditó) a la tarjeta, factura por factura. */
let cobros: number[];
let tarjetaRechaza: boolean;
let webhookTrasCadaCambio: boolean;
let intentos: number;
let claves: Map<string, { datos: string; respuesta: Promise<unknown> | null }>;

function foto() {
  return {
    id: "sub_1",
    status: "active",
    customer: "cus_1",
    metadata: { userId: "u1", ...metadata },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: null,
    // Fija a propósito: la doc no promete que apunte a la factura de un cobro rechazado.
    latest_invoice: "in_1",
    pending_update: pendingUpdate,
    items: {
      data: [
        {
          id: "si_1",
          current_period_start: fin - 30 * 86_400,
          current_period_end: fin,
          price: {
            id: `price_${lookup(plan)}`,
            lookup_key: lookup(plan),
            recurring: { interval: "month" },
          },
        },
      ],
    },
  };
}

/** La metadata se suma a la que había; un valor vacío borra la clave. */
function marcar(p: Params) {
  const junta = { ...metadata, ...p.metadata };
  metadata = Object.fromEntries(Object.entries(junta).filter(([, v]) => v !== ""));
}

async function aplicarEnStripe(p: Params) {
  if (falla500 && p.proration_behavior === "always_invoice") {
    falla500 = false;
    throw error(500, "falló Stripe");
  }
  if (!p.items) {
    marcar(p);
    return foto();
  }
  const nuevo = /carteraplus_(\w+)_mensual/.exec(p.items[0]!.price)![1]!;
  pendingUpdate = null; // `items` descarta el cobro pendiente.
  marcar(p);
  const diferencia = PRECIO[nuevo]! - PRECIO[plan]!;
  if (p.proration_behavior === "always_invoice" && diferencia !== 0) {
    intentos += 1;
    if (tarjetaRechaza) pendingUpdate = { expires_at: intentos };
    else {
      cobros.push(diferencia);
      plan = nuevo;
    }
  } else plan = nuevo;
  const respuesta = foto();
  if (webhookTrasCadaCambio) await manejarSuscripcion(foto() as never);
  return respuesta;
}

const error = (statusCode: number, m: string) => Object.assign(new Error(m), { statusCode });

// ── El orden de las llamadas ────────────────────────────────────────────────
const pedido = new AsyncLocalStorage<Pedido>();
let enEspera: Partial<Record<Pedido, () => void>>;
let conOrden: boolean;
const turno = () =>
  conOrden ? new Promise<void>((ok) => (enEspera[pedido.getStore()!] = ok)) : Promise.resolve();
/** Deja correr todo lo que no depende de Stripe. */
const asentar = () => new Promise<void>((ok) => setImmediate(ok));

/** Lo que hace `elegirPlanAction`: leer la cuenta y cambiar la suscripción. */
function subir(destino: Destino) {
  const p = base.tablas.profiles![0]!;
  return cambiarPlanStripe({
    userId: "u1",
    subscriptionId: "sub_1",
    planActual: p.plan as never,
    destino,
    pendiente: p.plan_pending
      ? { plan: p.plan_pending as never, cuando: p.plan_effective_at as string }
      : null,
  });
}

/** Los dos pedidos a la vez; `orden` dice a quién atiende Stripe en cada llamada. */
async function aLaVez(orden: string, a: Destino = "wealth", b: Destino = "wealth") {
  conOrden = true;
  enEspera = {};
  const vivos = new Set<Pedido>(["A", "B"]);
  const lanzar = (quien: Pedido, destino: Destino) =>
    pedido.run(quien, () => subir(destino)).finally(() => vivos.delete(quien));
  const respuestas = Promise.all([lanzar("A", a), lanzar("B", b)]);
  await asentar();
  for (let i = 0; vivos.size > 0; i += 1) {
    if (i > 40) throw new Error("los pedidos no terminan");
    const toca = (orden[i] as Pedido | undefined) ?? "A";
    const quien = enEspera[toca] ? toca : toca === "A" ? "B" : "A";
    const seguir = enEspera[quien];
    delete enEspera[quien];
    seguir?.();
    await asentar();
  }
  conOrden = false;
  return respuestas;
}

/** Todos los órdenes de `n` llamadas de cada uno. */
function ordenes(n: number): string[] {
  const armar = (a: number, b: number): string[] =>
    a + b === 0
      ? [""]
      : [
          ...(a ? armar(a - 1, b).map((o) => `A${o}`) : []),
          ...(b ? armar(a, b - 1).map((o) => `B${o}`) : []),
        ];
  return armar(n, n);
}

const perfil = () => base.tablas.profiles![0]!;
const conBajada = (pagado: string) => ({
  plan: pagado,
  plan_pending: "ess",
  plan_effective_at: FIN_ISO,
});

function reiniciar(enStripe: string, cuenta: Record<string, unknown>) {
  plan = enStripe;
  fin = FIN;
  falla500 = false;
  metadata = {};
  pendingUpdate = null;
  cobros = [];
  intentos = 0;
  tarjetaRechaza = false;
  webhookTrasCadaCambio = false;
  conOrden = false;
  claves = new Map();
  base.falla = () => false;
  base.tablas = {
    profiles: [{ ...PERFIL_VACIO, id: "u1", stripe_subscription_id: "sub_1", ...cuenta }],
    household_members: [],
  };
}

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  // La espera entre miradas a la subida del otro pedido no hace falta de verdad.
  vi.stubGlobal("setTimeout", (f: () => void) => setImmediate(f));
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  // Pagó Pro y programó bajar a Essential: en Stripe ya está el precio bajo.
  reiniciar("ess", conBajada("progrupo"));
  st.retrieve.mockReset().mockImplementation(async () => {
    await turno();
    return foto();
  });
  st.update
    .mockReset()
    .mockImplementation(async (_id: string, p: Params, o?: { idempotencyKey?: string }) => {
      await turno();
      const clave = o?.idempotencyKey;
      if (!clave) return aplicarEnStripe(p);
      const datos = JSON.stringify(p);
      const previa = claves.get(clave);
      if (previa) {
        if (previa.datos !== datos)
          throw Object.assign(error(400, "la clave se usó con otros datos"), {
            type: "StripeIdempotencyError",
          });
        if (!previa.respuesta) throw error(409, "la clave está en uso");
        return previa.respuesta;
      }
      const respuesta = aplicarEnStripe(p);
      claves.set(clave, { datos, respuesta });
      return respuesta;
    });
});

const SOLO_LA_DIFERENCIA = PRECIO.wealth! - PRECIO.progrupo!;

describe("la misma subida dos veces a la vez, con una bajada programada", () => {
  it.each([false, true])(
    "en cualquier orden cobra una sola vez y las dos ven su plan (webhook en el medio: %s)",
    async (conWebhook) => {
      // Cada subida hace 4 llamadas: leer, volver al precio pagado, releer y cobrar.
      for (const orden of ordenes(4)) {
        reiniciar("ess", conBajada("progrupo"));
        webhookTrasCadaCambio = conWebhook;
        const [a, b] = await aLaVez(orden);
        expect(cobros, orden).toEqual([SOLO_LA_DIFERENCIA]);
        expect(plan, orden).toBe("wealth");
        expect(perfil(), orden).toMatchObject({ plan: "wealth", plan_pending: null });
        expect([a.ok, b.ok], orden).toEqual([true, true]);
      }
    },
  );

  it("con la tarjeta rechazada queda como estaba, y el intento siguiente cobra bien", async () => {
    for (const orden of ordenes(5)) {
      reiniciar("ess", conBajada("progrupo"));
      tarjetaRechaza = true;
      const [a, b] = await aLaVez(orden);
      expect([a.ok, b.ok], orden).toEqual([false, false]);
      expect(cobros, orden).toEqual([]);
      expect(plan, orden).toBe("ess");
      expect(pendingUpdate, orden).toBeNull();
      expect(perfil(), orden).toMatchObject(conBajada("progrupo"));

      // Arregló la tarjeta: no recibe el rechazo guardado, y paga desde Pro, no desde Essential.
      tarjetaRechaza = false;
      expect(await subir("wealth"), orden).toMatchObject({ ok: true });
      expect(cobros, orden).toEqual([SOLO_LA_DIFERENCIA]);
    }
  });

  it("dos planes distintos a la vez: ni devoluciones ni cobros de más", async () => {
    for (const orden of ordenes(4)) {
      reiniciar("ess", conBajada("essplus"));
      await aLaVez(orden, "wealth", "progrupo");
      expect(Math.min(...cobros), orden).toBeGreaterThan(0);
      const pagado = cobros.reduce((s, c) => s + c, 0);
      // Lo que pagó es la diferencia hasta el plan que le quedó a la cuenta, ni un peso más.
      expect(pagado, orden).toBe(PRECIO[perfil().plan as string]! - PRECIO.essplus!);
    }
  });
});

describe("mientras el otro pedido todavía está cobrando", () => {
  /** La clave de ese paso está en uso por el otro pedido. */
  const enUso = (paso: string) => {
    const real = st.update.getMockImplementation()!;
    st.update.mockImplementation(async (id, p, o) => {
      if (o?.idempotencyKey?.startsWith(paso)) throw error(409, "la clave está en uso");
      return real(id, p, o);
    });
  };

  it("si ese cobro entra mientras espera, lo ve hecho", async () => {
    enUso("subida-cobro");
    let lecturas = 0;
    st.retrieve.mockImplementation(async () => {
      lecturas += 1;
      if (lecturas === 4) plan = "wealth"; // El otro pedido terminó de cobrar.
      return foto();
    });
    expect(await subir("wealth")).toEqual({ ok: true, message: "Listo: ya tenés Max." });
    expect(perfil()).toMatchObject({ plan: "wealth", plan_pending: null });
  });

  it("si ese cobro termina rechazado y nadie vuelve atrás, vuelve este", async () => {
    // La red se cortó, Stripe siguió cobrando y al reintentar la clave estaba en uso.
    webhookTrasCadaCambio = true;
    enUso("subida-cobro");
    let lecturas = 0;
    st.retrieve.mockImplementation(async () => {
      lecturas += 1;
      if (lecturas === 4) pendingUpdate = { expires_at: 9 };
      return foto();
    });
    const r = await subir("wealth");
    expect(r.message).toContain("tu plan no cambió");
    expect(plan).toBe("ess");
    expect(pendingUpdate).toBeNull();
    expect(perfil()).toMatchObject(conBajada("progrupo"));
    expect(cobros).toEqual([]);
  });

  it("siguiendo la subida de otro, un error al leer no vuelve atrás por su cuenta", async () => {
    // El otro ya volvió al precio pagado y está por cobrar.
    const real = st.update.getMockImplementation()!;
    st.update.mockImplementationOnce(real).mockImplementationOnce(async () => {
      st.retrieve
        .mockImplementationOnce(async () => foto())
        .mockRejectedValueOnce(new Error("ECONNRESET"));
      expect((await subir("wealth")).message).toContain("en curso");
      expect(plan).toBe("progrupo");
      return aplicarEnStripe({
        items: [{ price: `price_${lookup("wealth")}` }],
        proration_behavior: "always_invoice",
      });
    });
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA]);
  });

  it.each(["subida-base", "subida-cobro"])("%s en uso: no cobra ni vuelve atrás", async (paso) => {
    enUso(paso);
    const r = await subir("wealth");
    expect(r).toEqual({
      ok: false,
      message: "Ya hay un cambio de plan en curso. Revisá tu plan en unos segundos.",
    });
    expect(cobros).toEqual([]);
    // Volver a la bajada acá haría que el otro cobre desde Essential.
    expect(st.update.mock.calls.some((c) => c[1].metadata?.subida_deshecha)).toBe(false);
  });
});

describe("los intentos que no entran no dejan la cuenta trabada ni cobran de más", () => {
  it("un error de red antes de cobrar: el siguiente parte del precio pagado", async () => {
    const real = st.update.getMockImplementation()!;
    st.update.mockImplementationOnce(real).mockRejectedValueOnce(new Error("ECONNRESET"));
    expect(await subir("wealth")).toMatchObject({ ok: false });
    expect(plan).toBe("ess");
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA]);
  });

  it("si volver atrás tampoco entró y vuelve a programar la bajada, cobra desde lo pagado", async () => {
    // La red se cae al cobrar y también al volver atrás.
    const real = st.update.getMockImplementation()!;
    st.update
      .mockImplementationOnce(real)
      .mockRejectedValueOnce(new Error("ECONNRESET"))
      .mockRejectedValueOnce(new Error("ECONNRESET"));
    await subir("wealth");
    expect(plan).toBe("progrupo");
    plan = "ess";
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA]);
  });

  it("el pedido se cortó tras el rechazo: el siguiente termina de volver a la bajada", async () => {
    const real = st.update.getMockImplementation()!;
    tarjetaRechaza = true;
    st.update
      .mockImplementationOnce(real)
      .mockImplementationOnce(real)
      .mockRejectedValueOnce(new Error("se cortó"));
    await subir("wealth");
    expect(plan).toBe("progrupo");
    expect(await subir("wealth")).toMatchObject({ ok: false });
    expect(plan).toBe("ess");
    expect(pendingUpdate).toBeNull();
    tarjetaRechaza = false;
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA]);
  });

  it("lo mismo, si el siguiente intento es a otro plan", async () => {
    reiniciar("ess", conBajada("essplus"));
    const real = st.update.getMockImplementation()!;
    tarjetaRechaza = true;
    st.update
      .mockImplementationOnce(real)
      .mockImplementationOnce(real)
      .mockRejectedValueOnce(new Error("se cortó"));
    await subir("wealth");
    tarjetaRechaza = false;
    expect(await subir("progrupo")).toMatchObject({ ok: false });
    expect(plan).toBe("ess");
    expect(await subir("progrupo")).toMatchObject({ ok: true });
    expect(cobros).toEqual([PRECIO.progrupo! - PRECIO.essplus!]);
  });

  it.each([
    ["sin bajada programada", "progrupo", { plan: "progrupo" }],
    ["con una bajada programada", "ess", conBajada("progrupo")],
  ])("un error 500 que Stripe recuerda no se repite: %s", async (_n, enStripe, cuenta) => {
    reiniciar(enStripe, cuenta);
    falla500 = true;
    expect(await subir("wealth")).toMatchObject({ ok: false });
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA]);
  });

  it("un «volver atrás» que llega tarde no le quita el plan que ya pagó", async () => {
    tarjetaRechaza = true;
    await subir("wealth");
    const volver = st.update.mock.calls.at(-1)!;
    expect(volver[1].metadata.subida_deshecha).toBeTruthy();
    tarjetaRechaza = false;
    expect(await subir("wealth")).toMatchObject({ ok: true });
    // El de la otra pestaña, igual al primero, llega recién ahora.
    await st.update(...volver);
    expect(plan).toBe("wealth");
  });

  it("si Stripe no quedó en el precio pagado, no cobra", async () => {
    // La respuesta dice que volvió, pero la suscripción sigue en Essential.
    st.update.mockImplementationOnce(async () => ({ ...foto() }));
    expect(await subir("wealth")).toMatchObject({ ok: false });
    expect(cobros).toEqual([]);
    expect(plan).toBe("ess");
  });

  it("sin bajada programada, quien arregló la tarjeta puede subir enseguida", async () => {
    reiniciar("progrupo", { plan: "progrupo" });
    tarjetaRechaza = true;
    expect(await subir("wealth")).toMatchObject({ ok: false });
    tarjetaRechaza = false;
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA]);
  });
});

it("sin bajada programada, dos veces a la vez también cobra una sola", async () => {
  for (const orden of ordenes(3)) {
    reiniciar("progrupo", { plan: "progrupo" });
    const [a, b] = await aLaVez(orden);
    expect(cobros, orden).toEqual([SOLO_LA_DIFERENCIA]);
    expect([a.ok, b.ok], orden).toEqual([true, true]);
    expect(perfil(), orden).toMatchObject({ plan: "wealth" });
  }
});

describe("una subida que ya terminó no se mete en las siguientes", () => {
  it("subir, programar otra bajada y volver a subir el mismo día", async () => {
    reiniciar("ess", conBajada("essplus"));
    expect(await subir("progrupo")).toMatchObject({ ok: true });
    expect(await subir("essplus")).toMatchObject({ ok: true });
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([PRECIO.progrupo! - PRECIO.essplus!, SOLO_LA_DIFERENCIA]);
  });

  it("sin bajada al principio: subir, volver a programar y subir a otro plan", async () => {
    // Con la misma última factura todo el tiempo, como puede pasar en la prueba gratis.
    reiniciar("ess", { plan: "ess" });
    expect(await subir("progrupo")).toMatchObject({ ok: true });
    expect(await subir("ess")).toMatchObject({ ok: true });
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([PRECIO.progrupo! - PRECIO.ess!, SOLO_LA_DIFERENCIA]);
  });

  it("un rechazo en un período posterior no repone una bajada vieja", async () => {
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(await subir("progrupo")).toMatchObject({ ok: true });
    // Renovó en Pro, sin nada pendiente.
    fin += 30 * 86_400;
    Object.assign(perfil(), { plan: "progrupo", plan_pending: null, plan_effective_at: null });
    tarjetaRechaza = true;
    expect(await subir("wealth")).toMatchObject({ ok: false });
    expect(plan).toBe("progrupo");
    expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
  });

  it("el mismo destino otra vez, después de renovar, se cobra de verdad", async () => {
    expect(await subir("wealth")).toMatchObject({ ok: true });
    fin += 30 * 86_400;
    // Otro canal (el panel de Stripe) lo dejó en Pro sin pasar por acá: la marca sigue puesta.
    plan = "progrupo";
    Object.assign(perfil(), { plan: "progrupo", plan_pending: null, plan_effective_at: null });
    expect(await subir("wealth")).toMatchObject({ ok: true });
    expect(cobros).toEqual([SOLO_LA_DIFERENCIA, SOLO_LA_DIFERENCIA]);
  });

  it.each(["elegir el plan actual", "deshacer la bajada"])(
    "%s descarta una subida a medio hacer",
    async (como) => {
      const real = st.update.getMockImplementation()!;
      st.update
        .mockImplementationOnce(real)
        .mockRejectedValueOnce(new Error("ECONNRESET"))
        .mockRejectedValueOnce(new Error("ECONNRESET"));
      await subir("wealth");
      expect(plan).toBe("progrupo");
      const r =
        como === "elegir el plan actual"
          ? await subir("progrupo")
          : await deshacerBajadaStripe({
              userId: "u1",
              subscriptionId: "sub_1",
              planActual: "progrupo",
            });
      expect(r).toMatchObject({ ok: true });
      tarjetaRechaza = true;
      expect(await subir("wealth")).toMatchObject({ ok: false });
      // Se quedó en Pro: el rechazo no le repone la bajada a Essential.
      expect(plan).toBe("progrupo");
      expect(perfil()).toMatchObject({ plan: "progrupo", plan_pending: null });
    },
  );
});
