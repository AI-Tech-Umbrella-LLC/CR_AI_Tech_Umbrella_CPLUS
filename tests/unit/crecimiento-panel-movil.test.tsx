/**
 * El bloqueo de Crecimiento en `/m`, renderizado: qué se ve, qué NO se carga, quién ve un botón de
 * compra y dónde van los candados.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  crecimiento: false,
  shellV2: false,
  heredadoDe: null as { titular: string | null } | null,
  perfil: {} as Record<string, unknown>,
  ruta: "/m/proteccion",
}));
const espias = vi.hoisted(() => ({
  getWealthSummary: vi.fn(),
  getPatrimonioProteccionV2: vi.fn(),
  getDefenseFundsReport: vi.fn(),
  listDebts: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => estado.ruta,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  mShellV2Enabled: () => estado.shellV2,
}));
vi.mock("@/lib/auth/crecimiento", () => ({ tieneCrecimiento: async () => estado.crecimiento }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
}));
vi.mock("@/modules/account/services/account-service", () => ({
  getAccountInfo: async () => ({
    plan: estado.heredadoDe ? "ninguno" : "ess",
    planEfectivo: "ess",
    heredadoDe: estado.heredadoDe,
  }),
  textoPlanHeredado: () => "Incluido en tu hogar",
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const q = {
      from: () => q,
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: { plan: "ess", ...estado.perfil } }),
    };
    return q;
  },
}));
vi.mock("@/modules/wealth", () => ({
  getWealthSummary: espias.getWealthSummary,
  getDefenseFundsReport: espias.getDefenseFundsReport,
  detectLongTermObligation: () => false,
}));
vi.mock("@/modules/control", () => ({ listDebts: espias.listDebts }));
vi.mock("@/modules/wealth/api/actions", () => ({ setPeaceMonthsAction: async () => {} }));
vi.mock("@/modules/control/api/actions", () => ({
  convertGoalToEmergencyFundAction: async () => {},
}));
const nada = vi.hoisted(() => () => null);
vi.mock("@/app/(mobile)/m/(app)/proteccion/proteccion-manager", () => ({
  ProteccionManager: nada,
}));
vi.mock("@/app/(mobile)/m/components/home-add-launcher", () => ({ HomeAddLauncher: nada }));
vi.mock("@/app/(mobile)/m/components/mobile-header", () => ({
  MobileHeader: ({ title }: { title: string }) => <header>{title}</header>,
}));
vi.mock("@/app/(mobile)/m/components/v2/patrimonio-proteccion-v2", () => ({
  PatrimonioProteccionV2: nada,
}));
vi.mock("@/app/(mobile)/m/lib/patrimonio-proteccion-datos", () => ({
  getPatrimonioProteccionV2: espias.getPatrimonioProteccionV2,
}));
vi.mock("@/app/(mobile)/m/lib/inicial-v2", () => ({ inicialDeLaCuenta: async () => "A" }));

import MobileProteccion from "@/app/(mobile)/m/(app)/proteccion/page";
import { CrecimientoBloqueadoProvider } from "@/app/(mobile)/m/components/crecimiento-context";
import { MPanelBloqueado } from "@/app/(mobile)/m/components/m-panel-bloqueado";
import { NucleoTabsMovil } from "@/app/(mobile)/m/components/nucleo-tabs-movil";
import { VistasNavV2 } from "@/app/(mobile)/m/components/v2/vistas-nav-v2";
import { vistasDe } from "@/app/(mobile)/m/components/v2/vistas-v2";
import { gruposDrawerV2, requiereCrecimiento } from "@/app/(mobile)/m/lib/nav-v2-movil";
import { quienPaga } from "@/app/(mobile)/m/lib/quien-paga";
import { BLOQUEO_CRECIMIENTO } from "@/lib/planes/bloqueo-crecimiento";

const FONDO = {
  current: 100,
  target: 1000,
  gap: 900,
  progressPct: 0.1,
  recommendedMonthly: 75,
  covered: false,
  months: 3,
  blockedByEmergency: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  estado.crecimiento = false;
  estado.shellV2 = false;
  estado.heredadoDe = null;
  estado.perfil = {};
  estado.ruta = "/m/proteccion";
  espias.getDefenseFundsReport.mockResolvedValue({
    emergency: FONDO,
    peace: FONDO,
    currency: "USD",
    emergencyCandidate: null,
  });
  espias.listDebts.mockResolvedValue([]);
});

/** Resuelve los componentes de servidor async, que `renderToStaticMarkup` no espera. */
async function panel(cual: "inversiones" | "defensa" | "patrimonio") {
  return renderToStaticMarkup(await MPanelBloqueado({ panel: cual }));
}

/** La página de Protección con el panel async ya resuelto a su marcado. */
async function proteccion(administrar?: string) {
  const { renderToReadableStream } = await import("react-dom/server.edge");
  const el = await MobileProteccion({ searchParams: Promise.resolve({ administrar }) });
  const flujo = await renderToReadableStream(el);
  await flujo.allReady;
  return new Response(flujo).text();
}

describe("/m/proteccion sin Crecimiento", () => {
  it.each([
    [false, undefined],
    [false, "1"],
    [true, undefined],
    [true, "1"],
  ])("shell v2 %s, administrar %s: bloqueo y fondos, sin pólizas", async (shell, administrar) => {
    estado.shellV2 = shell;
    const html = await proteccion(administrar);
    expect(html).toContain('data-panel-bloqueado="defensa"');
    expect(html).toContain('id="fondos"');
    expect(html).toContain("Tus fondos de defensa");
    expect(html.indexOf("data-panel-bloqueado")).toBeLessThan(html.indexOf('id="fondos"'));
    expect(espias.getDefenseFundsReport).toHaveBeenCalledTimes(1);
    expect(espias.listDebts).toHaveBeenCalledTimes(1);
    expect(espias.getWealthSummary).not.toHaveBeenCalled();
    expect(espias.getPatrimonioProteccionV2).not.toHaveBeenCalled();
  });

  it("si los fondos fallan, el bloqueo se ve igual", async () => {
    espias.getDefenseFundsReport.mockRejectedValue(new Error("x"));
    expect(await proteccion()).toContain('data-panel-bloqueado="defensa"');
  });

  it("con Crecimiento sí carga las pólizas", async () => {
    estado.crecimiento = true;
    espias.getWealthSummary.mockRejectedValue(new Error("llegó"));
    await expect(proteccion()).rejects.toThrow("llegó");
  });
});

describe("MPanelBloqueado", () => {
  it.each(["inversiones", "defensa", "patrimonio"] as const)("%s: textos tal cual", async (p) => {
    const html = await panel(p);
    const { nombre, para, beneficios } = BLOQUEO_CRECIMIENTO[p];
    for (const t of [nombre, para, ...beneficios]) expect(html).toContain(t);
  });

  it("paga por Stripe: solo el texto, sin enlace y sin nombrar dónde se paga", async () => {
    estado.perfil = { stripe_subscription_id: "sub_1" };
    const html = await panel("inversiones");
    expect(html).toContain("Tu plan está activo");
    expect(html).not.toContain("href=");
    expect(html).not.toMatch(/stripe|\$|web/i);
  });

  it("hereda el plan: el texto del hogar, aunque tenga una compra propia en la tienda", async () => {
    estado.heredadoDe = { titular: null };
    estado.perfil = { store_subscription_active: true, store_platform: "ios" };
    const html = await panel("inversiones");
    expect(html).toContain("Incluido en tu hogar");
    expect(html).not.toContain("href=");
  });

  it("paga en la tienda con su propio plan: ofrece ver los planes en esa plataforma", async () => {
    estado.perfil = { store_subscription_active: true, store_platform: "android" };
    expect(await quienPaga()).toEqual({ tipo: "tienda", plataforma: "android" });
    // Antes de saber el dispositivo (y fuera de la app) no hay botón de compra.
    expect(await panel("inversiones")).not.toContain("href=");
  });
});

describe("candados de la navegación", () => {
  const CANDADO = "no incluido en tu plan";
  const con = (value: boolean, hijo: React.ReactNode) =>
    renderToStaticMarkup(
      <CrecimientoBloqueadoProvider value={value}>{hijo}</CrecimientoBloqueadoProvider>,
    );
  const cuantos = (html: string) => html.split(CANDADO).length - 1;

  it("el dato sale del modelo: cuatro destinos, y Fondos e Indicadores quedan sin candado", () => {
    for (const h of ["/m/inversiones", "/m/proteccion", "/m/patrimonio", "/m/libertad"])
      expect(requiereCrecimiento(h), h).toBe(true);
    for (const h of ["/m/proteccion#fondos", "/m/fondos", "/m/indicadores", "/m", "/m/gastos"])
      expect(requiereCrecimiento(h), h).toBe(false);
    const conCandado = gruposDrawerV2().flatMap((g) =>
      g.items.filter((i) => requiereCrecimiento(i.hrefM)).map((i) => i.id),
    );
    expect(conCandado).toEqual(["resumen", "inversiones", "proteccion"]);
  });

  it("pestañas del núcleo: con candado solo para quien no tiene Crecimiento", () => {
    expect(cuantos(con(true, <NucleoTabsMovil />))).toBe(3);
    expect(cuantos(con(false, <NucleoTabsMovil />))).toBe(0);
  });

  it("vistas del shell v2: las cuatro de Patrimonio; Planes ninguna", () => {
    const vistas = vistasDe("patrimonio", "resumen");
    expect(cuantos(con(true, <VistasNavV2 vistas={vistas} />))).toBe(4);
    expect(cuantos(con(false, <VistasNavV2 vistas={vistas} />))).toBe(0);
    expect(cuantos(con(true, <VistasNavV2 vistas={vistasDe("planes", "fondos")} />))).toBe(0);
  });
});
