/**
 * `/suscripcion`: el precio que se ve es el que se cobra. Se pinta la página, se elige cada plan con
 * la acción de verdad y se compara el precio de la tarjeta con el que se le pide a Stripe. Lo único
 * simulado es Stripe y la base.
 *
 *  · Paga por la web: el precio de SU período, con su condición de código.
 *  · No paga (o su suscripción ya murió): el mensual, que es lo que abre el checkout.
 *  · Paga en la tienda, o no se pudo leer: nada nuevo.
 */
import { DomUtils, parseDocument } from "htmlparser2";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stripe = vi.hoisted(() => ({
  retrieve: vi.fn(),
  update: vi.fn(),
  pago: vi.fn(async (_p: unknown) => ({ id: "cs_1", url: "https://pago" })),
}));
vi.mock("stripe", () => ({
  default: class {
    prices = {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
        data: lookup_keys.map((k) => ({ id: `price_${k}` })),
      }),
    };
    subscriptions = {
      retrieve: stripe.retrieve,
      update: stripe.update,
      list: async () => ({ data: [], has_more: false }),
    };
    checkout = {
      sessions: { create: stripe.pago, list: async () => ({ data: [], has_more: false }) },
    };
  },
}));

const db = vi.hoisted(() => ({
  perfil: {} as Record<string, unknown>,
  referido: null as string | null,
}));
const cliente = vi.hoisted(() => ({
  from: (tabla: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({
        data:
          tabla === "profiles" ? { ...db.perfil } : db.referido ? { status: db.referido } : null,
        error: null,
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    };
    return q;
  },
  rpc: async () => ({ data: db.perfil.plan, error: null }),
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => cliente }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => cliente }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
  requireUser: async () => ({ id: "u1", email: "persona@example.com" }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("@/modules/account/services/stripe-fulfillment", () => ({ manejarSuscripcion: vi.fn() }));

import PaginaAnterior from "@/app/(dashboard)/suscripcion/page";
import PaginaV2 from "@/app/(web-v2)/suscripcion-v2/page";
import {
  LOOKUP_KEY,
  LOOKUP_KEY_REFERIDO,
  lookupKeyDe,
  periodoDeSuscripcion,
  planDeSuscripcion,
} from "@/lib/billing/stripe";
import {
  PLAN_LABEL,
  planesEnVenta,
  precioPara,
  type PaidPlan,
  type Periodo,
  type Plan,
} from "@/lib/plan";
import { elegirPlanAction } from "@/modules/account/api/subscription-actions";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

const PAGINAS = [
  ["la de siempre", PaginaAnterior],
  ["la v2", PaginaV2],
] as const;
type Pagina = (typeof PAGINAS)[number][1];

const FIN = 1_800_000_000;
function sub(plan: PaidPlan, periodo: Periodo, conCodigo = false, extra: object = {}) {
  return {
    id: "sub_1",
    status: "active",
    items: {
      data: [
        {
          id: "si_1",
          current_period_end: FIN,
          price: {
            id: `price_${lookupKeyDe(plan, periodo, conCodigo)}`,
            lookup_key: lookupKeyDe(plan, periodo, conCodigo),
            unit_amount: Math.round(precioPara(plan, periodo, conCodigo) * 100),
            recurring: { interval: periodo === "anual" ? "year" : "month" },
          },
        },
      ],
    },
    ...extra,
  };
}

/** La cuenta paga por la web con esta suscripción. */
function pagaPorLaWeb(plan: Plan, s: object) {
  db.perfil = { ...db.perfil, plan, stripe_subscription_id: "sub_1" };
  stripe.retrieve.mockImplementation(async () => s);
  stripe.update.mockImplementation(async () => s);
}

const texto = (h: string) => DomUtils.textContent(parseDocument(h)).replace(/\s+/g, " ").trim();

async function ver(Pagina: Pagina, plan?: string): Promise<string> {
  const nodo: ReactNode = await Pagina({ searchParams: Promise.resolve({ plan }) });
  expect(isValidElement(nodo)).toBe(true);
  return renderToStaticMarkup(nodo as ReactElement);
}

/** Lo que dice cada tarjeta: { ess: "$14.99 / mes", … }. */
function tarjetas(h: string): Partial<Record<PaidPlan, string>> {
  const v2 = process.env.NEXT_PUBLIC_TIERS_V2 === "1";
  const titulos = DomUtils.getElementsByTagName((n) => n === "h2" || n === "h3", parseDocument(h));
  return Object.fromEntries(
    planesEnVenta(v2).flatMap((p) => {
      const de = titulos
        .filter((t) => DomUtils.textContent(t) === PLAN_LABEL[p])
        .flatMap((t) => [t.parent, t.parent?.parent])
        .map((n) => /\$[\d.]+ \/ (?:mes|año)/.exec(n ? texto(DomUtils.getOuterHTML(n)) : "")?.[0])
        .find(Boolean);
      return de ? [[p, de]] : [];
    }),
  );
}

const KEYS = (Object.keys(LOOKUP_KEY) as PaidPlan[]).flatMap((plan) =>
  (["mensual", "anual"] as const).flatMap((periodo) => [
    { key: LOOKUP_KEY[plan][periodo], plan, periodo, codigo: false },
    ...(plan in LOOKUP_KEY_REFERIDO
      ? [{ key: lookupKeyDe(plan, periodo, true), plan, periodo, codigo: true }]
      : []),
  ]),
);

/** Elige el plan de verdad y devuelve el precio que se le pidió a Stripe, escrito como en pantalla. */
async function loQueSeCobra(plan: PaidPlan): Promise<string> {
  stripe.update.mockClear();
  stripe.pago.mockClear();
  const r = await elegirPlanAction(plan);
  expect(r).toMatchObject({ ok: true });
  const pedido =
    stripe.update.mock.calls.at(-1)?.[1].items[0].price ??
    (stripe.pago.mock.calls.at(-1)?.[0] as { line_items: { price: string }[] }).line_items[0]!
      .price;
  const k = KEYS.find((x) => `price_${x.key}` === pedido)!;
  expect(k.plan).toBe(plan);
  return `$${precioPara(k.plan, k.periodo, k.codigo)} / ${k.periodo === "anual" ? "año" : "mes"}`;
}

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  vi.stubEnv("NEXT_PUBLIC_WEB_V2", "1");
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
  vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
  stripe.retrieve.mockReset();
  stripe.update.mockReset();
  db.referido = null;
  db.perfil = { plan: "ninguno", stripe_customer_id: "cus_1", period_end: "2027-01-15T12:00:00Z" };
});
afterEach(() => vi.unstubAllEnvs());

describe.each(PAGINAS)("%s: la tarjeta dice lo que se cobra", (_n, Pagina) => {
  describe.each([
    ["mensual", false],
    ["mensual", true],
    ["anual", false],
    ["anual", true],
  ] as [Periodo, boolean][])("paga %s, con código: %s", (periodo, codigo) => {
    it("cada plan nuevo, al subir y al bajar", async () => {
      db.referido = codigo ? "activo" : null;
      pagaPorLaWeb("essplus", sub("essplus", periodo, codigo));
      const vistas = tarjetas(await ver(Pagina));
      expect(Object.keys(vistas)).toEqual([...planesEnVenta(true)]);
      for (const p of planesEnVenta(true)) {
        if (p !== "essplus") expect(vistas[p]).toBe(await loQueSeCobra(p));
      }
      // El suyo: lo que Stripe le cobra hoy.
      expect(vistas.essplus).toBe(
        `$${precioPara("essplus", periodo, codigo)} / ${periodo === "anual" ? "año" : "mes"}`,
      );
    });
  });

  it("sin suscripción: el mensual del checkout, con código y sin él", async () => {
    for (const estado of [null, "registrado", "anulado"]) {
      db.referido = estado;
      const vistas = tarjetas(await ver(Pagina));
      for (const p of planesEnVenta(true)) expect(vistas[p]).toBe(await loQueSeCobra(p));
      expect(vistas.essplus).toBe(
        `$${precioPara("essplus", "mensual", estado === "registrado")} / mes`,
      );
    }
    expect(stripe.retrieve).not.toHaveBeenCalled();
  });

  it("su plan va con el precio que paga, aunque el código ya no valga (o llegue después)", async () => {
    db.referido = "anulado";
    pagaPorLaWeb("essplus", sub("essplus", "anual", true));
    let vistas = tarjetas(await ver(Pagina));
    expect(vistas.essplus).toBe(`$${precioPara("essplus", "anual", true)} / año`);
    expect(vistas.progrupo).toBe(`$${precioPara("progrupo", "anual", false)} / año`);

    db.referido = "activo";
    pagaPorLaWeb("essplus", sub("essplus", "anual", false));
    vistas = tarjetas(await ver(Pagina));
    expect(vistas.essplus).toBe(`$${precioPara("essplus", "anual", false)} / año`);
    expect(vistas.progrupo).toBe(`$${precioPara("progrupo", "anual", true)} / año`);
  });

  it("con una bajada programada, su plan no toma el precio del que sigue", async () => {
    db.perfil = { ...db.perfil, plan_pending: "ess", plan_effective_at: "2027-01-15T12:00:00Z" };
    pagaPorLaWeb("progrupo", sub("ess", "anual"));
    const vistas = tarjetas(await ver(Pagina));
    expect(vistas.progrupo).toBe(`$${precioPara("progrupo", "anual", false)} / año`);
    expect(vistas.ess).toBe(`$${precioPara("ess", "anual", false)} / año`);
  });

  it("una suscripción anual que ya no da acceso: el cambio abre un checkout mensual", async () => {
    pagaPorLaWeb("ess", sub("ess", "anual", false, { status: "canceled" }));
    // Al encontrarla muerta, la acción pone la cuenta al día antes de abrir el pago.
    vi.mocked(manejarSuscripcion).mockImplementationOnce(async () => {
      db.perfil = { ...db.perfil, plan: "ninguno" };
    });
    const vistas = tarjetas(await ver(Pagina));
    expect(vistas.progrupo).toBe(await loQueSeCobra("progrupo"));
    expect(vistas.progrupo).toContain("/ mes");
  });

  it("al bajar, dice «el año» solo si paga anual", async () => {
    pagaPorLaWeb("essplus", sub("essplus", "anual"));
    expect(texto(await ver(Pagina))).toContain("hasta que venza el año que ya pagaste");
    pagaPorLaWeb("essplus", sub("essplus", "mensual"));
    expect(texto(await ver(Pagina))).toContain("hasta que venza el mes que ya pagaste");
  });

  it("Stripe no responde: la página abre igual que hoy", async () => {
    pagaPorLaWeb("essplus", sub("essplus", "mensual"));
    const hoy = await ver(Pagina);
    stripe.retrieve.mockRejectedValue(new Error("sin red"));
    expect(await ver(Pagina)).toBe(hoy);
  });

  it("un monto con un solo decimal se escribe con dos", async () => {
    const s = sub("essplus", "mensual");
    s.items.data[0]!.price.unit_amount = 2490;
    pagaPorLaWeb("essplus", s);
    expect(tarjetas(await ver(Pagina)).essplus).toBe("$24.90 / mes");
  });

  it("«No se cobra hasta el día 15» no le sale a quien ya paga, y a los demás sí", async () => {
    const PIE = "14 días de prueba · No se cobra hasta el día 15 · Cancelás cuando querás";
    const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

    // Sin plan y sin haber usado la prueba; con plan pero sin suscripción (la cuenta de QA).
    expect(texto(await ver(Pagina))).toContain(PIE);
    db.perfil = { ...db.perfil, plan: "progrupo" };
    expect(texto(await ver(Pagina))).toContain(PIE);

    for (const periodo of ["mensual", "anual"] as const) {
      pagaPorLaWeb("essplus", sub("essplus", periodo));
      // En la prueba todavía no paga: subir de plan no cobra nada hasta que termine.
      db.perfil = { ...db.perfil, trial_ends_at: dia(5) };
      expect(texto(await ver(Pagina))).toContain(PIE);
      for (const fin of [dia(-5), null]) {
        db.perfil = { ...db.perfil, trial_ends_at: fin };
        const t = texto(await ver(Pagina));
        expect(t).not.toMatch(/días de prueba|No se cobra hasta|Ya usaste la prueba/);
        expect(t).toContain("se cobra la diferencia");
      }
    }
  });

  it("paga en la tienda: no hay precios y no se consulta Stripe", async () => {
    db.perfil = {
      ...db.perfil,
      plan: "essplus",
      stripe_subscription_id: "sub_1",
      store_subscription_active: true,
      store_platform: "ios",
    };
    const h = await ver(Pagina);
    expect(texto(h)).toContain("se gestiona desde la app");
    expect(texto(h)).not.toMatch(/\$\d/);
    expect(stripe.retrieve).not.toHaveBeenCalled();
  });

  it("plan elegido afuera: el mismo precio y la misma prueba que el checkout", async () => {
    const abrio = () => stripe.pago.mock.calls.at(-1)![0] as { subscription_data: object };

    db.referido = "registrado";
    let t = texto(await ver(Pagina, "essplus"));
    expect(t).toContain(`$${precioPara("essplus", "mensual", true)} al mes · 14 días sin cobro`);
    await loQueSeCobra("essplus");
    expect(abrio().subscription_data).toHaveProperty("trial_period_days", 14);

    // Ya tuvo la prueba: se cobra hoy, y ningún texto promete días gratis.
    db.referido = null;
    db.perfil = { ...db.perfil, trial_ends_at: "2026-06-01T12:00:00Z" };
    t = texto(await ver(Pagina, "essplus"));
    expect(t).toContain(`$${precioPara("essplus", "mensual", false)} al mes. Se cobra hoy`);
    expect(t).not.toMatch(/días sin cobro|durante la prueba|No se cobra hasta/);
    await loQueSeCobra("essplus");
    expect(abrio().subscription_data).not.toHaveProperty("trial_period_days");
  });
});

describe.each(PAGINAS)("%s, bandera de planes apagada", (_n, Pagina) => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_TIERS_V2", ""));

  it("mensual: los precios de siempre, aunque haya un código", async () => {
    db.referido = "activo";
    pagaPorLaWeb("pro", sub("pro", "mensual"));
    const h = await ver(Pagina);
    expect(tarjetas(h)).toEqual({
      esencial: "$16.99 / mes",
      pro: "$33.99 / mes",
      max: "$46.99 / mes",
    });
    expect(texto(h)).toContain("Solo $13 más que Pro+");
  });

  it("anual: los del año, y Max+ dice la diferencia del año", async () => {
    pagaPorLaWeb("pro", sub("pro", "anual"));
    const h = await ver(Pagina);
    const vistas = tarjetas(h);
    expect(vistas.pro).toBe("$319.99 / año");
    for (const p of ["esencial", "max"] as const) expect(vistas[p]).toBe(await loQueSeCobra(p));
    expect(texto(h)).toContain("Solo $130 más que Pro+");
    expect(texto(h)).not.toContain("Solo $13 más");
  });
});

it("la suscripción sintética se lee como una de verdad", () => {
  const s = sub("wealth", "anual", true) as never;
  expect([planDeSuscripcion(s), periodoDeSuscripcion(s)]).toEqual(["wealth", "anual"]);
});
