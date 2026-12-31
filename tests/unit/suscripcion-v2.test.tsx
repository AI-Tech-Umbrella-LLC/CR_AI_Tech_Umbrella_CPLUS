/**
 * `/suscripcion` con y sin la web v2. Apagada: la página de siempre, y `/suscripcion-v2` es 404.
 * Encendida: el armazón de `/m` (nunca el AppShell), con los mismos estados y los mismos textos.
 */
import { readFileSync } from "node:fs";

import { DomUtils, parseDocument } from "htmlparser2";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EstadoSuscripcion } from "@/modules/account/services/subscription-service";

const BASE: EstadoSuscripcion = {
  plan: "ess",
  planPendiente: null,
  cambiaEl: null,
  finDePeriodo: "2027-01-15T12:00:00Z",
  finDePrueba: null,
  enPrueba: false,
  origen: "stripe",
  tienda: null,
};

const db = vi.hoisted(() => ({
  estado: null as unknown,
  efectivo: "ess" as string | null,
  user: { id: "u1" } as { id: string } | null,
  stripe: true,
}));
const nada = vi.hoisted(() => () => null);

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
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => false,
  getUser: async () => db.user,
  requireUser: async () => db.user,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: async () => ({ data: db.efectivo, error: null }),
  }),
}));
vi.mock("@/modules/account/services/subscription-service", () => ({
  getEstadoSuscripcion: async () => db.estado,
}));
vi.mock("@/lib/billing/stripe", () => ({ stripeConfigurado: () => db.stripe }));
vi.mock("@/modules/account/api/subscription-actions", () => ({
  elegirPlanAction: vi.fn(),
  abrirFacturacionAction: vi.fn(),
  cancelarBajadaAction: vi.fn(),
}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("@/lib/legal/aceptacion", () => ({ motivoAceptacion: async () => null }));
vi.mock("@/modules/financial-base", () => ({
  getPrimaryCurrency: async () => "USD",
  getDisplayCurrency: async () => "USD",
}));
vi.mock("@/lib/time/user-time", () => ({
  getUserTimezone: async () => null,
  knownUserTz: async () => null,
}));
vi.mock("@/components/legal/aceptar-terminos-banner", () => ({ AceptarTerminosBanner: nada }));
vi.mock("@/components/tz/timezone-sync", () => ({ TimezoneSync: nada }));
vi.mock("@/app/(mobile)/m/components/mobile-intro", () => ({ MobileIntro: nada }));
vi.mock("@/app/(mobile)/m/components/android-back-handler", () => ({ AndroidBackHandler: nada }));
vi.mock("@/app/(mobile)/m/components/app-lock-overlay", () => ({ AppLockOverlay: nada }));
vi.mock("@/app/(mobile)/m/components/widget-snapshot-writer", () => ({
  WidgetSnapshotWriter: nada,
}));
vi.mock("@/app/(mobile)/m/components/mobile-rhythm-nudge", () => ({ MobileRhythmNudge: nada }));
vi.mock("@/app/(mobile)/m/components/purchases-bootstrap", () => ({ PurchasesBootstrap: nada }));

import PaginaAnterior from "@/app/(dashboard)/suscripcion/page";
import LayoutV2 from "@/app/(web-v2)/suscripcion-v2/layout";
import { debeRedirigirSinPlan } from "@/app/(mobile)/m/lib/plan-guard";
import PaginaV2 from "@/app/(web-v2)/suscripcion-v2/page";
import { reescriturasWebV2 } from "@/lib/routing/reescrituras-web-v2";
import { destinoWebV2 } from "@/lib/routing/ruta-web-a-movil";

async function html(nodo: ReactNode): Promise<string> {
  const stream = await renderToReadableStream(nodo);
  await stream.allReady;
  return new Response(stream).text();
}
const consulta = (plan?: string) => ({ searchParams: Promise.resolve({ plan }) });
const anterior = async (plan?: string) => html(await PaginaAnterior(consulta(plan)));
const pagina = async (plan?: string) => html(await PaginaV2(consulta(plan)));
const completa = async (plan?: string) =>
  html(await LayoutV2({ children: await PaginaV2(consulta(plan)) }));

const texto = (nodo: Parameters<typeof DomUtils.textContent>[0]) =>
  DomUtils.textContent(nodo).replace(/\s+/g, " ").trim();
const elementos = (h: string, etiquetas: string[]) =>
  DomUtils.getElementsByTagName((n) => etiquetas.includes(n), parseDocument(h));
/** Los textos que se leen: cada párrafo, título, viñeta y botón. */
const textos = (h: string) =>
  elementos(h, ["p", "h1", "h2", "h3", "li", "button"]).map(texto).filter(Boolean);

const web = (encendida: boolean, tiers = true) => {
  vi.stubEnv("NEXT_PUBLIC_WEB_V2", encendida ? "1" : "");
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", encendida ? "1" : "");
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", tiers ? "1" : "");
  vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
};
const poner = (e: Partial<EstadoSuscripcion>, efectivo?: string | null) => {
  db.estado = { ...BASE, ...e };
  db.efectivo = efectivo === undefined ? (e.plan ?? BASE.plan) : efectivo;
};
const SIN_PLAN = { plan: "ninguno", origen: "ninguna", finDePeriodo: null } as const;

beforeEach(() => {
  db.user = { id: "u1" };
  db.stripe = true;
  poner({});
  web(true);
});
afterEach(() => vi.unstubAllEnvs());

/** Los estados de la página: nombre, estado, `?plan=` y qué tiene que decir. */
const ESTADOS: [string, Partial<EstadoSuscripcion>, string | undefined, string[]][] = [
  ["sin plan", SIN_PLAN, undefined, ["Elegí tu plan para seguir", "Pasar a Essential"]],
  ["plan preelegido", SIN_PLAN, "essplus", ["Ya casi", "Tu elección", "Continuar al pago"]],
  ["próximo cobro", {}, undefined, ["Estás en Essential · próximo cobro el "]],
  [
    "en prueba",
    { enPrueba: true, finDePrueba: "2027-01-02T12:00:00Z" },
    undefined,
    ["en prueba hasta el "],
  ],
  [
    "cambio programado",
    { plan: "progrupo", planPendiente: "ess", cambiaEl: "2027-01-15T12:00:00Z" },
    undefined,
    ["Programado: pasás a Essential", "Seguir en Pro", "Facturación y método de pago"],
  ],
  [
    "suscripción de tienda",
    { origen: "store", tienda: { plataforma: "ios", finDePeriodo: "2027-01-15T12:00:00Z" } },
    undefined,
    ["se gestiona desde la app", "tu cuenta de Apple", "se renueva el "],
  ],
  [
    "canceló en la prueba",
    {
      plan: "essplus",
      planPendiente: "ninguno",
      cambiaEl: "2027-01-08T12:00:00Z",
      enPrueba: true,
      finDePrueba: "2027-01-08T12:00:00Z",
    },
    undefined,
    [
      "Estás en Essential+",
      "Cancelaste tu plan: lo conservás hasta el 8 de enero de 2027. Si cambiás de idea, reactivalo en «Facturación y método de pago».",
    ],
  ],
  [
    "canceló y falta la fecha",
    { planPendiente: "ninguno" },
    undefined,
    ["Cancelaste tu plan: lo conservás hasta que termine tu período actual."],
  ],
  [
    "canceló en la tienda",
    {
      origen: "store",
      planPendiente: "ninguno",
      cambiaEl: "2027-01-15T12:00:00Z",
      tienda: { plataforma: "ios", finDePeriodo: "2027-01-15T12:00:00Z" },
    },
    undefined,
    [
      "Tu plan no se renueva: lo conservás hasta el 15 de enero de 2027.",
      "Estás en Essential. Para reactivarlo o cambiar de plan, entrá a las suscripciones de tu cuenta de Apple.",
    ],
  ],
];

describe("bandera apagada", () => {
  it("/suscripcion no se reescribe y su HTML es el de hoy", async () => {
    web(false, false);
    expect(reescriturasWebV2(false)).toEqual([]);
    poner({ plan: "pro" });
    expect(await anterior()).toMatchSnapshot("con plan");
    poner(SIN_PLAN);
    expect(await anterior("pro")).toMatchSnapshot("preelegido");
  });

  it("/suscripcion-v2 responde 404: el layout y la página", async () => {
    web(false);
    await expect(LayoutV2({ children: null })).rejects.toThrow("404");
    await expect(PaginaV2(consulta())).rejects.toThrow("404");
  });

  it("la página y el layout de siempre no importan nada del UI nuevo", () => {
    for (const f of ["suscripcion/page.tsx", "layout.tsx"])
      expect(readFileSync(`src/app/(dashboard)/${f}`, "utf8")).not.toMatch(/\(mobile\)|web-v2/);
  });
});

describe("suscripciones cerradas", () => {
  it("sin plan no ve planes: va a la pantalla de espera; con plan, su página de siempre", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "");
    poner(SIN_PLAN);
    await expect(PaginaV2(consulta())).rejects.toThrow("redirect /m/sin-plan");
    poner({});
    await expect(PaginaV2(consulta())).resolves.toBeTruthy();
  });
});

describe("bandera encendida: la dirección", () => {
  it("se reescribe sin cambiarla, y nunca lleva a /m (Apple 3.1.1)", () => {
    expect(reescriturasWebV2(true)).toEqual([
      { source: "/suscripcion", destination: "/suscripcion-v2" },
    ]);
    expect(destinoWebV2("/suscripcion")).toBeNull();
    expect(readFileSync("next.config.ts", "utf8")).toContain(
      "beforeFiles: reescriturasWebV2(webV2Enabled())",
    );
  });
});

describe("bandera encendida: el armazón", () => {
  it("es el de /m, con su barra y la flecha a Cuenta, y no el AppShell", async () => {
    const h = await completa();
    expect(h).toContain('<div class="m-shell" data-mobile="true" data-web-v2="">');
    expect(h).toContain('class="ms2-barra"');
    expect(h.match(/class="ms2-item"/g)).toHaveLength(5);
    expect(h).toContain('aria-label="Volver a Cuenta"');
    expect(h).toContain("data-pantalla-v2");
    expect(h).not.toContain("Cerrar sesión");
    expect(readFileSync("src/app/(web-v2)/suscripcion-v2/layout.tsx", "utf8")).not.toMatch(
      /from "[^"]*app-shell/,
    );
  });

  it("sin plan: sin barra; quedan la flecha a Cuenta (abre sin plan) y «Cerrar sesión»", async () => {
    poner(SIN_PLAN);
    const h = await completa();
    expect(h).not.toMatch(/ms2-barra|ms2-cuenta/);
    // El único enlace es el que sí abre: el muro de `/m` deja pasar a Cuenta.
    expect(elementos(h, ["a"]).map((a) => a.attribs.href)).toEqual(["/m/perfil"]);
    expect(debeRedirigirSinPlan("ninguno", "/m/perfil")).toBe(false);
    expect(h).toContain("Cerrar sesión");
  });

  it.each([
    ["hereda el plan del hogar", "progrupo"],
    ["el plan no se pudo leer", null],
  ])("sin plan propio pero %s: conserva la navegación", async (_n, efectivo) => {
    poner(SIN_PLAN, efectivo);
    const h = await completa();
    expect(h).toContain('class="ms2-barra"');
    expect(h).toContain("Volver a Cuenta");
    expect(h).not.toContain("Cerrar sesión");
  });

  it("sin sesión va al login y vuelve", async () => {
    db.user = null;
    await expect(LayoutV2({ children: null })).rejects.toThrow("redirect /login?next=/suscripcion");
  });
});

describe("bandera encendida: los estados", () => {
  it.each(ESTADOS)("%s: pinta lo que le toca", async (_n, estado, plan, dice) => {
    poner(estado);
    const h = await pagina(plan);
    for (const t of dice) expect(texto(parseDocument(h))).toContain(t);
    expect(h.includes("data-plan=")).toBe(estado.origen !== "store");
    expect(h.includes("Facturación y método de pago")).toBe(
      estado.plan !== "ninguno" && estado.origen !== "store",
    );
  });

  it.each(ESTADOS.filter(([n]) => n.startsWith("canceló")))(
    "%s: no anuncia una prueba, un cobro ni un «cambio», ni ofrece deshacerlo acá",
    async (_n, estado) => {
      poner(estado);
      for (const h of [await pagina(), await anterior()]) {
        const t = texto(parseDocument(h));
        expect(t).not.toMatch(/en prueba hasta|próximo cobro|se renueva el|Programado|Sin plan/);
        expect(t).not.toMatch(/deshacer/i);
        expect(t.includes("reactivalo")).toBe(estado.origen !== "store");
        expect(t.includes("Cancelaste")).toBe(estado.origen !== "store");
        expect(t).not.toContain("cambiar de plan o cancelar");
      }
    },
  );

  it("«Seguir en…» sale solo con un cambio a otro plan pagado por la web", async () => {
    const cambio = { planPendiente: "ess", cambiaEl: "2027-01-15T12:00:00Z" } as const;
    for (const [estado, sale] of [
      [{ plan: "progrupo", ...cambio }, true],
      [{ plan: "progrupo" }, false],
      [{ plan: "progrupo", ...cambio, planPendiente: "ninguno" }, false],
      [{ plan: "progrupo", ...cambio, origen: "store" }, false],
    ] as [Partial<EstadoSuscripcion>, boolean][]) {
      poner(estado);
      for (const h of [await pagina(), await anterior()])
        expect(h.includes("Seguir en Pro")).toBe(sale);
    }
  });

  // Las dos páginas conviven mientras exista la bandera: que no se separen.
  it.each(ESTADOS)("%s: dice todo lo que dice la página de siempre", async (_n, e, plan) => {
    for (const tiers of [true, false]) {
      web(true, tiers);
      poner(e);
      const nuevos = textos(await pagina(plan));
      for (const t of textos(await anterior(plan))) expect(nuevos).toContain(t);
    }
  });

  it("cobro no habilitado: lo dice y no ofrece planes", async () => {
    db.stripe = false;
    const h = await pagina();
    expect(h).toContain("El cobro todavía no está habilitado");
    expect(h).not.toContain("data-plan=");
  });

  it("un `?plan=` que no se vende, o de quien ya paga, no preelige", async () => {
    poner(SIN_PLAN);
    expect(await pagina("max")).not.toContain("Tu elección");
    poner({});
    expect(await pagina("progrupo")).not.toContain("Tu elección");
  });

  it("marca el plan actual, destaca el recomendado y aclara quién no trae Crecimiento", async () => {
    const tarjetas = (await pagina()).split('data-plan="').slice(1);
    const de = (p: string) => tarjetas.find((t) => t.startsWith(`${p}"`))!;
    expect(de("ess")).toMatch(/data-actual=""[\s\S]*disabled=""[^>]*>Tu plan actual</);
    expect(de("essplus")).toMatch(/data-destacado=""[\s\S]*Recomendado/);
    for (const p of ["ess", "essplus"]) expect(de(p)).toContain("No incluye Crecimiento");
    expect(de("progrupo")).not.toContain("No incluye Crecimiento");
  });
});
