/**
 * La oferta de subir de plan antes de pagar (/empezar/mejorar) y el alta con los planes nuevos:
 *
 *  1. A quién se le muestra: Essential y Essential+, con la bandera, una sola vez por compra.
 *  2. Los montos salen de `precioPara` y el ahorro nunca supera el real.
 *  3. El precio con código solo se ve si el checkout lo va a cobrar.
 *  4. La respuesta lleva a pagar el plan y el período correctos, y se registra sin datos personales.
 *  5. empezarAction acepta solo lo que hoy se vende, con la bandera y sin ella.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DomUtils, parseDocument } from "htmlparser2";

const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);
const info = vi.hoisted(() => vi.fn());
const getUser = vi.hoisted(() => vi.fn());
const estado = vi.hoisted(() => vi.fn());
const crearCheckout = vi.hoisted(() => vi.fn());
const atribuir = vi.hoisted(() => vi.fn());
const referidoVigente = vi.hoisted(() => vi.fn());
const createUser = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect, RedirectType: { replace: "replace" } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info } }));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));
vi.mock("@/lib/auth/session", () => ({ getUser }));
vi.mock("@/lib/referrals/service", () => ({ attributeReferralFromCookie: atribuir }));
vi.mock("@/lib/referrals/aplicar", () => ({ referidoVigente }));
vi.mock("@/modules/account/services/subscription-service", () => ({
  getEstadoSuscripcion: estado,
}));
vi.mock("@/modules/account/services/checkout-service", () => ({
  crearCheckout,
  fechaPrimerCobro: () => "5 de enero",
}));
vi.mock("@/lib/legal/aceptacion", () => ({ registrarAceptacionConServicio: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { signInWithPassword: async () => ({ data: {}, error: null }) },
  }),
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ auth: { admin: { createUser } } }),
}));

import MejorarPage from "@/app/empezar/mejorar/page";
import PagarPage from "@/app/empezar/pagar/page";
import { empezarAction } from "@/lib/auth/actions";
import { PAID_PLANS, PERIODOS, planesEnVenta, precioPara } from "@/lib/plan";
import { responderOfertaAction } from "@/lib/planes/acciones";
import { diferenciaDePrecio, montoUsd, ofertaAntesDePagar } from "@/lib/planes/oferta-web";

type Params = { plan?: string; periodo?: string; oferta?: string };

/** A dónde redirigió, o undefined si no redirigió. */
async function destinoDe(correr: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await correr();
    return undefined;
  } catch (e) {
    const m = /^REDIRECT:(.*)$/.exec((e as Error).message);
    if (!m) throw e;
    return m[1];
  }
}
const pagar = (p: Params) => destinoDe(() => PagarPage({ searchParams: Promise.resolve(p) }));
const mejorar = (p: Params) => destinoDe(() => MejorarPage({ searchParams: Promise.resolve(p) }));
/** La pantalla, como documento HTML parseado. */
async function documento(p: Params) {
  return parseDocument(
    renderToStaticMarkup(await MejorarPage({ searchParams: Promise.resolve(p) })),
  );
}
/** El texto de la pantalla. */
async function pantalla(p: Params): Promise<string> {
  return DomUtils.textContent(await documento(p)).replace(/\s+/g, " ");
}

const SIN_PLAN = { plan: "ninguno", origen: null, finDePrueba: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1");
  getUser.mockResolvedValue({ id: "u1", email: "vos@correo.com" });
  estado.mockResolvedValue(SIN_PLAN);
  crearCheckout.mockResolvedValue({ ok: true, url: "https://pago" });
  referidoVigente.mockResolvedValue(false);
  createUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("a quién se le ofrece", () => {
  it("con la bandera, solo Essential y Essential+; apagada, a nadie", () => {
    for (const p of PAID_PLANS) {
      const esperado = p === "ess" ? "essplus" : p === "essplus" ? "progrupo" : null;
      expect(ofertaAntesDePagar(p, true), p).toBe(esperado);
      expect(ofertaAntesDePagar(p, false), p).toBeNull();
    }
  });

  it("/empezar/pagar desvía a la oferta sin abrir el pago", async () => {
    expect(await pagar({ plan: "ess", periodo: "anual" })).toBe(
      "/empezar/mejorar?plan=ess&periodo=anual",
    );
    expect(await pagar({ plan: "essplus" })).toBe("/empezar/mejorar?plan=essplus&periodo=mensual");
    expect(crearCheckout).not.toHaveBeenCalled();
  });

  it("con oferta=vista, o con Pro o Max, abre el pago del plan elegido", async () => {
    for (const p of [
      { plan: "ess", oferta: "vista" },
      { plan: "essplus", oferta: "vista" },
      { plan: "progrupo" },
      { plan: "wealth" },
    ]) {
      expect(await pagar(p)).toBe("https://pago");
      expect(crearCheckout.mock.lastCall![0]).toMatchObject({ plan: p.plan, origen: "empezar" });
    }
  });

  it("bandera apagada: directo al pago, y /empezar/mejorar no muestra nada", async () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "");
    expect(await pagar({ plan: "esencial" })).toBe("https://pago");
    expect(await mejorar({ plan: "ess" })).toBe(
      "/empezar/pagar?plan=pro&periodo=mensual&oferta=vista",
    );
  });

  it("sin sesión vuelve a /empezar; con plan vivo o de tienda, al panel", async () => {
    getUser.mockResolvedValue(null);
    expect(await mejorar({ plan: "ess", periodo: "anual" })).toBe(
      "/empezar?plan=ess&periodo=anual",
    );
    getUser.mockResolvedValue({ id: "u1" });
    for (const e of [
      { ...SIN_PLAN, plan: "ess" },
      { ...SIN_PLAN, origen: "store" },
    ]) {
      estado.mockResolvedValue(e);
      expect(await mejorar({ plan: "ess" })).toBe("/dashboard");
      expect(await pagar({ plan: "ess" })).toBe("/dashboard");
    }
  });
});

describe("los montos", () => {
  it("la diferencia es la resta de los dos precios, exacta al centavo", () => {
    expect(diferenciaDePrecio("ess", "essplus", "mensual", false)).toBe(10);
    expect(diferenciaDePrecio("ess", "essplus", "anual", false)).toBe(100);
    expect(diferenciaDePrecio("essplus", "progrupo", "mensual", false)).toBe(75);
    expect(diferenciaDePrecio("essplus", "progrupo", "anual", false)).toBe(550);
    expect(montoUsd(diferenciaDePrecio("ess", "essplus", "mensual", true))).toBe("$9");
    // 89.99 − 22.49: con coma flotante daría 67.49999999999999.
    expect(montoUsd(diferenciaDePrecio("essplus", "progrupo", "mensual", true))).toBe("$67.50");
  });

  it("Essential → Essential+: precio, diferencia, cuentas y cupos del período elegido", async () => {
    const t = await pantalla({ plan: "ess", periodo: "mensual" });
    expect(t).toContain("¿Son más de dos? Llevá hasta 6 cuentas");
    expect(t).toContain("$10 más al mes que Essential");
    expect(t).toContain("Hasta 6 personas en tu hogar: 4 cuentas más");
    expect(t).toContain("Unas 120 consultas");
    expect(t).toContain("250 escaneos");
    expect(t).toContain("Subir a Essential+ · $24.99/mes");
    expect(t).toContain("Seguir con Essential");
    expect(t).not.toContain("/año");
    expect(t).not.toMatch(/separad|cada una con su cuenta/);
  });

  it("la tarjeta de Essential+ no repite cuentas, consultas ni escaneos", async () => {
    const tarjeta = DomUtils.findOne(
      (e) => e.attribs["aria-labelledby"] === "emp-op-ofertado",
      (await documento({ plan: "ess" })).children,
    );
    const renglones = DomUtils.getElementsByTagName("li", tarjeta!).map((li) =>
      DomUtils.textContent(li),
    );
    for (const tema of [/cuentas/i, /consultas/i, /escaneos/i]) {
      expect(
        renglones.filter((r) => tema.test(r)),
        String(tema),
      ).toHaveLength(1);
    }
    // Lo que los cupos no dicen, sigue.
    expect(renglones).toContain("Un presupuesto y unos sobres que comparte todo el hogar");
  });

  it("Essential+ → Pro: las dos formas de pagarlo y Crecimiento para las 6 cuentas", async () => {
    const t = await pantalla({ plan: "essplus", periodo: "mensual" });
    expect(t).toContain("Se nota que cuidás cada dólar. Ponelo a crecer");
    expect(t).toContain("$99.99/mes");
    expect(t).toContain("$799.99/año");
    expect(t).toContain("Crecimiento completo para las 6 cuentas");
    expect(t).toContain("Unas 300 consultas al mes por persona");
    expect(t).toContain("400 escaneos");
  });

  it.each([false, true])(
    "el ahorro mostrado nunca supera el real (con código: %s)",
    async (cod) => {
      referidoVigente.mockResolvedValue(cod);
      const t = await pantalla({ plan: "essplus", periodo: "anual" });
      const pct = Number(/ahorrás\s(\d+)\s%/.exec(t)![1]);
      const real =
        (1 - precioPara("progrupo", "anual", cod) / (12 * precioPara("progrupo", "mensual", cod))) *
        100;
      expect(pct).toBeLessThanOrEqual(real);
      expect(pct).toBeGreaterThan(real - 1);
    },
  );

  it("el precio con código sale solo con un referido vigente, después de atribuir", async () => {
    const lista = await pantalla({ plan: "ess" });
    expect(lista).toContain("$24.99/mes");
    expect(lista).not.toContain("$22.49");

    referidoVigente.mockResolvedValue(true);
    const conCodigo = await pantalla({ plan: "ess" });
    expect(conCodigo).toContain("$22.49/mes");
    expect(conCodigo).toContain("$9 más al mes");
    expect(atribuir.mock.invocationCallOrder[0]!).toBeLessThan(
      referidoVigente.mock.invocationCallOrder[0]!,
    );
  });

  it("«Hoy no pagás nada» solo a quien todavía tiene la prueba", async () => {
    expect(await pantalla({ plan: "ess" })).toContain(
      "Hoy no pagás nada y podés cancelar cuando querás.",
    );
    estado.mockResolvedValue({ ...SIN_PLAN, finDePrueba: "2026-10-01T00:00:00Z" });
    const t = await pantalla({ plan: "ess" });
    expect(t).not.toContain("Hoy no pagás nada");
    expect(t).toContain("el primer cobro es hoy");
  });
});

describe("la respuesta", () => {
  function responder(campos: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(campos)) fd.set(k, v);
    return destinoDe(() => responderOfertaAction(fd));
  }

  it("aceptada: al pago del plan de arriba", async () => {
    expect(await responder({ de: "ess", periodoElegido: "anual", resultado: "aceptada" })).toBe(
      "/empezar/pagar?plan=essplus&periodo=anual&oferta=vista",
    );
    expect(info.mock.calls).toEqual([
      ["oferta al pagar", { de: "ess", a: "essplus", resultado: "aceptada" }],
    ]);
  });

  it("Pro se paga en el período marcado en la oferta", async () => {
    const base = { de: "essplus", periodoElegido: "mensual", resultado: "aceptada" };
    for (const periodo of PERIODOS) {
      expect(await responder({ ...base, periodo })).toBe(
        `/empezar/pagar?plan=progrupo&periodo=${periodo}&oferta=vista`,
      );
    }
  });

  it("rechazada: sigue con su plan y SU período, aunque haya mirado el anual de Pro", async () => {
    expect(
      await responder({
        de: "essplus",
        periodoElegido: "mensual",
        periodo: "anual",
        resultado: "rechazada",
      }),
    ).toBe("/empezar/pagar?plan=essplus&periodo=mensual&oferta=vista");
    expect(info.mock.calls).toEqual([
      ["oferta al pagar", { de: "essplus", a: "progrupo", resultado: "rechazada" }],
    ]);
  });

  it("un formulario alterado nunca sube de plan ni registra nada raro", async () => {
    expect(await responder({ de: "max", resultado: "aceptada" })).toBe("/empezar");
    expect(await responder({ de: "wealth", resultado: "aceptada" })).toBe(
      "/empezar/pagar?plan=wealth&periodo=mensual&oferta=vista",
    );
    expect(await responder({ de: "progrupo", resultado: "aceptada" })).toBe(
      "/empezar/pagar?plan=progrupo&periodo=mensual&oferta=vista",
    );
    expect(info).not.toHaveBeenCalled();
    expect(await responder({ de: "ess" })).toBe(
      "/empezar/pagar?plan=ess&periodo=mensual&oferta=vista",
    );
  });
});

describe("empezarAction · planes a la venta", () => {
  function alta(plan: string) {
    const fd = new FormData();
    fd.set("email", "vos@correo.com");
    fd.set("password", "Sandbox123!");
    fd.set("plan", plan);
    fd.set("periodo", "mensual");
    fd.set("acepta_terminos", "on");
    return empezarAction({ ok: false }, fd);
  }

  it.each([true, false])("bandera %s: crea la cuenta solo con un plan en venta", async (v2) => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", v2 ? "1" : "");
    for (const p of planesEnVenta(v2)) {
      expect(await destinoDe(() => alta(p))).toBe(`/empezar/pagar?plan=${p}&periodo=mensual`);
    }
    createUser.mockClear();
    for (const p of PAID_PLANS.filter((x) => !planesEnVenta(v2).includes(x))) {
      expect((await alta(p)).fieldErrors?.plan, p).toBe("Elegí un plan");
    }
    expect(createUser).not.toHaveBeenCalled();
  });
});
