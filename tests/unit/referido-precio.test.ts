/**
 * M5 · Precio con código de referido en la web, mensual y anual:
 *
 *  1. Las 8 keys `_ref` existen y dan su plan y período (el webhook las reconoce).
 *  2. Checkout: con un referido vigente cobra la key `_ref` del período elegido; sin él, la de
 *     lista. La atribución corre ANTES de elegir el precio. Si el precio con código no existe,
 *     no cae al de lista: falla. Con la bandera apagada no hay precio con código. Y siempre se
 *     cobra en dólares (`adaptive_pricing` apagado), con código o sin él.
 *  3. El correo de bienvenida dice el monto real que cobra Stripe (el del precio con código).
 *  4. `my_referrals()`: SECURITY DEFINER, search_path vacío, sin EXECUTE para anon, el correo
 *     sale enmascarado desde SQL y nunca el id.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const list = vi.hoisted(() =>
  vi.fn(async (_p: { lookup_keys: string[] }) => ({ data: [] as { id: string }[] })),
);
const sessionsCreate = vi.hoisted(() => vi.fn(async (_p: unknown) => ({ url: "https://pago" })));
vi.mock("stripe", () => ({
  default: class {
    prices = { list };
    checkout = {
      sessions: {
        create: sessionsCreate,
        list: async () => ({ data: [], has_more: false }),
      },
    };
    customers = { create: async () => ({ id: "cus_nuevo" }) };
    subscriptions = { list: async () => ({ data: [], has_more: false }) };
  },
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => {
      const q = {
        select: () => q,
        update: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { stripe_customer_id: "cus_1" } }),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/auth/session", () => ({
  getUser: async () => ({ id: "u1", email: "vos@correo.com" }),
}));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));
vi.mock("@/modules/account/services/subscription-service", () => ({
  getEstadoSuscripcion: async () => ({ plan: "ninguno", origen: null, finDePrueba: null }),
}));

const orden: string[] = [];
const atribuir = vi.hoisted(() => vi.fn(async () => "atribuido"));
vi.mock("@/lib/referrals/service", () => ({
  attributeReferralFromCookie: async () => {
    orden.push("atribuir");
    return atribuir();
  },
}));
let vigente = false;
vi.mock("@/lib/referrals/aplicar", () => ({
  referidoVigente: async () => {
    orden.push("vigente");
    return vigente;
  },
}));

const sendEmail = vi.hoisted(() =>
  vi.fn(async (_p: { to: string; subject: string; html: string }) => ({ ok: true })),
);
vi.mock("@/lib/email/send", () => ({
  sendEmail: (p: { to: string; subject: string; html: string }) => sendEmail(p),
  isEmailConfigured: () => true,
}));
vi.mock("@/lib/security/idempotency", () => ({ alreadyProcessed: async () => false }));

import {
  LOOKUP_KEY,
  LOOKUP_KEY_REFERIDO,
  esPrecioReferido,
  lookupKeyDe,
  periodoDeSuscripcion,
  planDeSuscripcion,
} from "@/lib/billing/stripe";
import { crearCheckout } from "@/modules/account/services/checkout-service";
import { enviarBienvenidaUnaVez } from "@/modules/account/services/correo-bienvenida";

const NUEVOS = ["ess", "essplus", "progrupo", "wealth"] as const;
const BASE = {
  userId: "u1",
  email: "vos@correo.com",
  yaUsoPrueba: false,
  baseUrl: "https://app.test",
};

function subDe(key: string, centavos: number, interval: "month" | "year") {
  return {
    id: "sub_1",
    status: "trialing",
    trial_end: Math.floor(new Date("2027-01-04T12:00:00Z").getTime() / 1000),
    items: {
      data: [
        {
          price: {
            lookup_key: key,
            unit_amount: centavos,
            currency: "usd",
            recurring: { interval },
          },
        },
      ],
    },
  } as never;
}

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_falsa");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  list.mockReset();
  list.mockImplementation(async ({ lookup_keys }) => ({
    data: lookup_keys.map((k) => ({ id: `price_${k}` })),
  }));
  sessionsCreate.mockClear();
  atribuir.mockClear();
  sendEmail.mockClear();
  orden.length = 0;
  vigente = false;
});

describe("las 8 keys con código de referido", () => {
  it("son la key de lista con `_ref`, y el webhook les da plan y período", () => {
    const keys = NUEVOS.flatMap((p) => (["mensual", "anual"] as const).map((per) => [p, per]));
    expect(keys).toHaveLength(8);
    for (const [plan, periodo] of keys as [(typeof NUEVOS)[number], "mensual" | "anual"][]) {
      const key = LOOKUP_KEY_REFERIDO[plan][periodo];
      expect(key).toBe(`${LOOKUP_KEY[plan][periodo]}_ref`);
      const sub = subDe(key, 100, periodo === "anual" ? "year" : "month");
      expect(planDeSuscripcion(sub)).toBe(plan);
      expect(periodoDeSuscripcion(sub)).toBe(periodo);
      expect(esPrecioReferido(sub)).toBe(true);
    }
  });

  it("los planes de antes no tienen precio con código: se cobra el de lista", () => {
    expect(lookupKeyDe("pro", "anual", true)).toBe(LOOKUP_KEY.pro.anual);
    expect(esPrecioReferido(subDe(LOOKUP_KEY.pro.anual, 100, "year"))).toBe(false);
  });
});

describe("checkout con código de referido", () => {
  for (const periodo of ["mensual", "anual"] as const) {
    it(`con referido vigente, Essential+ ${periodo} cobra la key _ref`, async () => {
      vigente = true;
      const r = await crearCheckout({ ...BASE, plan: "essplus", periodo });
      expect(r).toMatchObject({ ok: true });
      expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual([
        `carteraplus_essplus_${periodo}_ref`,
      ]);
      expect(sessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [{ price: `price_carteraplus_essplus_${periodo}_ref`, quantity: 1 }],
          subscription_data: expect.objectContaining({
            metadata: expect.objectContaining({ plan: "essplus", periodo, referido: "1" }),
          }),
        }),
        { idempotencyKey: expect.any(String) },
      );
    });

    it(`sin referido, Essential+ ${periodo} cobra el precio de lista`, async () => {
      const r = await crearCheckout({ ...BASE, plan: "essplus", periodo });
      expect(r).toMatchObject({ ok: true });
      expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual([
        `carteraplus_essplus_${periodo}`,
      ]);
    });
  }

  it.each([
    { periodo: "mensual", codigo: false, key: "carteraplus_essplus_mensual" },
    { periodo: "mensual", codigo: true, key: "carteraplus_essplus_mensual_ref" },
    { periodo: "anual", codigo: false, key: "carteraplus_essplus_anual" },
    { periodo: "anual", codigo: true, key: "carteraplus_essplus_anual_ref" },
  ] as const)(
    "$periodo, con código: $codigo → se cobra en dólares, sin Adaptive Pricing",
    async ({ periodo, codigo, key }) => {
      vigente = codigo;
      const r = await crearCheckout({ ...BASE, plan: "essplus", periodo });
      expect(r).toMatchObject({ ok: true });
      expect(sessionsCreate).toHaveBeenCalledTimes(1);
      expect(sessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [{ price: `price_${key}`, quantity: 1 }],
          adaptive_pricing: { enabled: false },
        }),
        { idempotencyKey: expect.any(String) },
      );
    },
  );

  it.each([
    [false, "carteraplus_wealth_anual"],
    [true, "carteraplus_wealth_anual_ref"],
  ])("Max anual, con código: %s → cobra %s", async (codigo, key) => {
    vigente = codigo;
    const r = await crearCheckout({ ...BASE, plan: "wealth", periodo: "anual" });
    expect(r).toMatchObject({ ok: true });
    expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual([key]);
  });

  it("la atribución de la cookie corre antes de decidir el precio", async () => {
    vigente = true;
    await crearCheckout({ ...BASE, plan: "progrupo", periodo: "anual" });
    expect(orden).toEqual(["atribuir", "vigente"]);
  });

  it("si el precio con código no existe en Stripe, no cae al de lista", async () => {
    vigente = true;
    list.mockImplementation(async () => ({ data: [] }));
    const r = await crearCheckout({ ...BASE, plan: "essplus", periodo: "anual" });
    expect(r.ok).toBe(false);
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("con la bandera apagada no hay precio con código (ni atribución en el checkout)", async () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "");
    vigente = true;
    const r = await crearCheckout({ ...BASE, plan: "pro", periodo: "mensual" });
    expect(r).toMatchObject({ ok: true });
    expect(list.mock.calls.flatMap(([p]) => p.lookup_keys)).toEqual(["carteraplus_pro_mensual"]);
    expect(orden).toEqual([]);
  });
});

describe("correo de bienvenida con precio de referido", () => {
  it("dice el monto que cobra Stripe: $224.99 al año para Essential+ anual con código", async () => {
    const r = await enviarBienvenidaUnaVez({
      sessionId: "cs_1",
      email: "vos@correo.com",
      sub: subDe("carteraplus_essplus_anual_ref", 22499, "year"),
    });
    expect(r.enviado).toBe(true);
    const html = sendEmail.mock.calls[0]?.[0].html ?? "";
    expect(html).toContain("$224.99 al año");
    expect(html).not.toContain("249.99");
  });
});

describe("migración my_referrals()", () => {
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261221000003_my_referrals.sql"),
    "utf8",
  );

  it("SECURITY DEFINER con search_path vacío y sin EXECUTE para anon", () => {
    expect(sql).toMatch(/security\s+definer/i);
    expect(sql).toMatch(/set\s+search_path\s*=\s*''/i);
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.my_referrals\(\)\s+from\s+anon/i);
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.my_referrals\(\)\s+from\s+public/i);
    expect(sql).not.toMatch(/grant\s+execute[^;]*\banon\b/i);
  });

  it("solo filas de quien llama, correo enmascarado en SQL y nunca el id", () => {
    expect(sql).toMatch(/where\s+r\.referrer_user_id\s*=\s*auth\.uid\(\)/i);
    const cuerpo = sql.slice(sql.indexOf("returns table"), sql.indexOf("$$;"));
    const columnas = cuerpo.slice(0, cuerpo.indexOf(")\nlanguage"));
    expect(columnas).not.toMatch(/\bemail\b\s+text/i);
    expect(columnas).not.toMatch(/\bid\b/i);
    expect(cuerpo).toMatch(/left\(u\.email,\s*1\)\s*\|\|\s*'••••'/);
    // El único lugar donde aparece `u.email` es dentro del enmascarado.
    const usos = cuerpo.match(/u\.email/g) ?? [];
    expect(usos.length).toBeGreaterThan(0);
    expect(cuerpo).not.toMatch(/,\s*u\.email\s*(as|,|\n)/i);
  });
});
