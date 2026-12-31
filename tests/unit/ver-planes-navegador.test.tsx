/**
 * «Ver planes» y «Plan y facturación»: el camino al plan de la web desde `/m`, con plan o sin él.
 * En un navegador aparece; dentro de la app nunca (Apple 3.1.1), y el HTML del servidor no lo lleva
 * en ningún caso.
 */
import { readdirSync, readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  shellV2: false,
  /** Dónde corre: `null` es el servidor (los efectos no corren). */
  cliente: null as "web" | "ios" | "android" | null,
  /** Los efectos que ya corrieron en este render: con `[]`, cada uno corre una sola vez. */
  efectos: new Set<string>(),
  plan: "ess",
  heredadoDe: null as { titular: string | null } | null,
  perfil: {} as Record<string, unknown>,
  /** Qué lectura falla: la del plan (efectivo) o la de la fila de `profiles`. */
  falla: null as "plan" | "perfil" | null,
}));
const nada = vi.hoisted(() => () => null);

// Sin jsdom: «montar» es correr el efecto durante el render; React repite el render con el estado
// nuevo, que es lo que se vería después de montar.
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  const useEffect: typeof real.useEffect = (efecto, deps) => {
    if (estado.cliente === null) return real.useEffect(efecto, deps);
    const clave = efecto.toString();
    if (estado.efectos.has(clave)) return;
    estado.efectos.add(clave);
    efecto();
  };
  return { ...real, useEffect };
});
vi.mock("@/lib/capacitor/native", async (original) => ({
  ...(await original<typeof import("@/lib/capacitor/native")>()),
  isCapacitor: () => estado.cliente === "ios" || estado.cliente === "android",
  capacitorPlatform: () => estado.cliente ?? "web",
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/m/perfil",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  mShellV2Enabled: () => estado.shellV2,
  altasAbiertas: () => true,
}));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const q = {
      from: () => q,
      select: () => q,
      eq: () => q,
      maybeSingle: async () =>
        estado.falla === "perfil"
          ? { data: null, error: { message: "caída" } }
          : { data: { plan: estado.plan, ...estado.perfil } },
      rpc: async () =>
        estado.falla === "plan"
          ? { data: null, error: { message: "caída" } }
          : { data: estado.plan, error: null },
    };
    return q;
  },
}));
vi.mock("@/modules/account/services/account-service", () => ({
  // Si no puede leer el plan no lanza: dice «ninguno», igual que en una cuenta sin plan.
  getAccountInfo: async () => ({
    email: "ana@example.com",
    name: "Ana",
    plan: estado.heredadoDe || estado.falla === "plan" ? "ninguno" : estado.plan,
    planEfectivo: estado.falla === "plan" ? "ninguno" : estado.plan,
    heredadoDe: estado.falla === "plan" ? null : estado.heredadoDe,
    tokensUsed: 0,
    tokenLimit: 100,
    currency: "USD",
    notifications: { inApp: true, email: true },
    configured: true,
  }),
  textoPlanHeredado: () => "Incluido en tu hogar",
}));

// El resto de la Cuenta, que acá no se mira.
vi.mock("@/modules/account/services/subscription-detail", () => ({
  getDetalleSuscripcion: async () => null,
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
vi.mock("@/modules/personal-profile/services/household-members-service", () => ({
  listHouseholdMembers: async () => null,
}));
vi.mock("@/modules/assistant/services/memory-service", () => ({
  listMyMemory: async () => [],
}));
vi.mock("@/lib/referrals/service", () => ({ getMyReferral: async () => null }));
vi.mock("@/lib/time/user-time", () => ({ getUserTimezone: async () => null }));
vi.mock("@/lib/email/send", () => ({ isEmailConfigured: () => false }));
vi.mock("@/components/referrals/referral-card", () => ({ ReferralCard: nada }));
vi.mock("@/lib/ai/permiso/servicio", () => ({
  miPermisoIAParaAjustes: async () => ({ estado: "sin_decidir", nota: "" }),
}));
vi.mock("@/app/(mobile)/m/components/permiso-ia-aparte", () => ({
  InterruptorIA: nada,
  MemoryPanel: nada,
}));
vi.mock("@/components/memory/memory-panel", () => ({ MemoryPanel: nada }));
vi.mock("@/app/(mobile)/m/(app)/perfil/configuracion-manager", () => ({
  ConfiguracionManager: nada,
}));
vi.mock("@/app/(mobile)/m/(app)/perfil/build-identity", () => ({ BuildIdentity: nada }));
vi.mock("@/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: nada }));
vi.mock("@/app/(mobile)/m/components/home-add-launcher", () => ({ HomeAddLauncher: nada }));
vi.mock("@/app/(mobile)/m/components/cerrar-sesion-form", () => ({ CerrarSesionForm: nada }));
vi.mock("@/app/(mobile)/m/components/v2/cuenta-ajustes-v2", () => ({
  DatosDeCuentaV2: nada,
  PreferenciasDeCuentaV2: nada,
  SeguridadDeCuentaV2: nada,
}));

// En la app hay tienda; en el servidor y en un navegador, no.
vi.mock("@/app/(mobile)/m/(app)/sin-plan/usar-compra-de-tienda", () => ({
  useCompraDeTienda: () => ({
    fase: estado.cliente === "ios" || estado.cliente === "android" ? "cargando" : "oculto",
    ofertas: [],
    ocupado: false,
  }),
}));
vi.mock("@/app/(mobile)/m/lib/inicial-v2", async (original) => ({
  ...(await original<typeof import("@/app/(mobile)/m/lib/inicial-v2")>()),
  nombreDePilaDeLaCuenta: async () => "Ana",
}));

import MobilePerfil from "@/app/(mobile)/m/(app)/perfil/page";
import MobileSinPlan from "@/app/(mobile)/m/(app)/sin-plan/page";
import { MPanelBloqueado } from "@/app/(mobile)/m/components/m-panel-bloqueado";
import { quienPaga } from "@/app/(mobile)/m/lib/quien-paga";

type Cliente = typeof estado.cliente;

function pintar(el: React.ReactNode, cliente: Cliente) {
  estado.cliente = cliente;
  estado.efectos.clear();
  try {
    return renderToStaticMarkup(el);
  } finally {
    estado.cliente = null;
  }
}
const panel = async (cliente: Cliente) =>
  pintar(await MPanelBloqueado({ panel: "inversiones" }), cliente);
const cuenta = async (cliente: Cliente, administrar?: string) =>
  pintar(await MobilePerfil({ searchParams: Promise.resolve({ administrar }) }), cliente);

const sinPlan = async (cliente: Cliente) => pintar(await MobileSinPlan(), cliente);

const STRIPE = { stripe_subscription_id: "sub_1" };
const TIENDA = { store_subscription_active: true, store_platform: "ios" };
const TIENDA_RARA = { store_subscription_active: true, store_platform: null };
const HOGAR = { titular: null };

/**
 * Quién paga, si en un navegador se le ofrecen los planes de la web, y si Cuenta lo lleva a su
 * suscripción: también a quien paga en la tienda, que ahí ve dónde se cancela.
 */
const CUENTAS = [
  ["paga por la web", STRIPE, null, true, true],
  ["sin pago", {}, null, true, true],
  ["hereda el plan", {}, HOGAR, false, false],
  ["hereda el plan y además paga el suyo", STRIPE, HOGAR, false, false],
  ["paga en la tienda", TIENDA, null, false, true],
  ["paga por la web y en la tienda", { ...STRIPE, ...TIENDA }, null, false, true],
  ["paga en una tienda que no se reconoce", TIENDA_RARA, null, false, false],
] as const;

beforeEach(() => {
  estado.shellV2 = false;
  estado.plan = "ess";
  estado.heredadoDe = null;
  estado.perfil = {};
  estado.falla = null;
});

/** Cuenta, en sus tres formas: la de siempre, la v2 y la v2 con «Más opciones». */
const CUENTAS_PINTADAS = [
  ["la de siempre", false, undefined],
  ["v2", true, undefined],
  ["v2, más opciones", true, "1"],
] as const;

describe.each(CUENTAS)("%s", (_quien, perfil, heredadoDe, conCamino, conFila) => {
  beforeEach(() => {
    estado.perfil = perfil;
    estado.heredadoDe = heredadoDe;
  });

  it("quienPaga() lo distingue", async () => {
    expect((await quienPaga())?.tipo === "web").toBe(conCamino);
  });

  it.each([null, "ios", "android"] as const)(
    "ni el servidor ni la app llevan el enlace (%s)",
    async (cliente) => {
      expect(await panel(cliente)).not.toContain("/suscripcion");
      for (const shell of [false, true]) {
        estado.shellV2 = shell;
        for (const administrar of [undefined, "1"]) {
          const html = await cuenta(cliente, administrar);
          expect(html).toContain("Ana");
          expect(html).not.toContain("/suscripcion");
          expect(html).not.toContain("Plan y facturación");
        }
      }
    },
  );

  it("en un navegador, el panel", async () => {
    const html = await panel("web");
    expect(html.includes('href="/suscripcion"')).toBe(conCamino);
    expect(html.includes("Ver planes")).toBe(conCamino);
    expect(html.includes("Tu plan está activo")).toBe(!conCamino && heredadoDe === null);
    expect(html.includes("Incluido en tu hogar")).toBe(heredadoDe !== null);
  });

  it.each(CUENTAS_PINTADAS)("en un navegador, Cuenta %s", async (_cual, shell, administrar) => {
    estado.shellV2 = shell;
    const html = await cuenta("web", administrar);
    expect(html.includes("data-cuenta-v2")).toBe(shell && !administrar);
    expect(html.split('href="/suscripcion"').length - 1).toBe(conFila ? 1 : 0);
    expect(html.includes("Plan y facturación")).toBe(conFila);
  });
});

describe("dentro de la app", () => {
  it("nada de /m nombra las dos suscripciones: la frase es solo de la web", () => {
    const archivos = readdirSync("src/app/(mobile)", { recursive: true, encoding: "utf8" });
    const nombran = archivos
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /dos-?suscripciones/i.test(readFileSync(`src/app/(mobile)/${f}`, "utf8")));
    expect(archivos.length).toBeGreaterThan(100);
    expect(nombran).toEqual([]);
  });

  it.each([
    ["paga por la web", STRIPE],
    ["sin pago", {}],
  ])("%s: queda «Tu plan está activo», sin enlaces", async (_quien, perfil) => {
    estado.perfil = perfil;
    const html = await panel("ios");
    expect(html).toContain("Tu plan está activo");
    expect(html).not.toContain("href=");
  });

  it("paga en la tienda: los planes, solo en un dispositivo de esa tienda", async () => {
    estado.perfil = TIENDA;
    expect(await panel("ios")).toContain('href="/m/perfil/plan"');
    expect(await panel("android")).not.toContain("href=");
    expect(await panel("web")).not.toContain("href=");
  });
});

/** Sin plan: canceló, nunca pagó, o la tienda ya cobró y el plan todavía no llegó. */
const SIN_PLAN = [
  ["nunca pagó", {}, true],
  ["canceló en la web", STRIPE, true],
  ["canceló en la tienda", { store_subscription_active: false, store_platform: "ios" }, true],
  ["con una suscripción de tienda activa", TIENDA, false],
  ["con una suscripción activa de una tienda que no se reconoce", TIENDA_RARA, false],
] as const;

describe.each(SIN_PLAN)("sin plan, %s", (_quien, perfil, conCamino) => {
  beforeEach(() => {
    estado.plan = "ninguno";
    estado.perfil = perfil;
  });

  it("quienPaga(): la web, o nada", async () => {
    expect(await quienPaga()).toEqual(conCamino ? { tipo: "web" } : null);
  });

  it("en un navegador, /m/sin-plan", async () => {
    const html = await sinPlan("web");
    expect(html).toContain("Tu cuenta está lista, Ana");
    expect(html.split('href="/suscripcion"').length - 1).toBe(conCamino ? 1 : 0);
    expect(html.includes("Ver planes")).toBe(conCamino);
  });

  it.each(CUENTAS_PINTADAS)("en un navegador, Cuenta %s", async (_cual, shell, administrar) => {
    estado.shellV2 = shell;
    const html = await cuenta("web", administrar);
    expect(html.split('href="/suscripcion"').length - 1).toBe(conCamino ? 1 : 0);
    expect(html.includes("Plan y facturación")).toBe(conCamino);
  });

  it.each([null, "ios", "android"] as const)(
    "ni el servidor ni la app llevan el enlace ni un texto nuevo (%s)",
    async (cliente) => {
      const html = await sinPlan(cliente);
      expect(html).toContain("data-elegir-plan");
      expect(html.includes("Restaurar compras")).toBe(cliente !== null);
      expect(html).not.toMatch(/suscripcion|ver planes|stripe|web/i);
      // Lo mismo, letra por letra, que cuando no hay nada que ofrecer.
      estado.falla = "perfil";
      expect(html).toBe(await sinPlan(cliente));
      estado.falla = null;

      for (const [, shell, administrar] of CUENTAS_PINTADAS) {
        estado.shellV2 = shell;
        const deCuenta = await cuenta(cliente, administrar);
        expect(deCuenta).toContain("Ana");
        expect(deCuenta).not.toContain("/suscripcion");
        expect(deCuenta).not.toContain("Plan y facturación");
      }
    },
  );
});

describe.each([
  ["el plan, de quien lo hereda del hogar", "plan", "ess", HOGAR],
  ["el plan, de quien paga", "plan", "ess", null],
  ["la suscripción, de quien no tiene plan", "perfil", "ninguno", null],
  ["la suscripción, de quien paga", "perfil", "ess", null],
] as const)("si no se pudo leer %s", (_que, falla, plan, heredadoDe) => {
  it("no se ofrece nada en ningún lado", async () => {
    estado.falla = falla;
    estado.plan = plan;
    estado.heredadoDe = heredadoDe;
    expect(await quienPaga()).toBeNull();
    expect(await panel("web")).not.toContain("href=");
    expect(await sinPlan("web")).not.toContain("/suscripcion");
    for (const [, shell, administrar] of CUENTAS_PINTADAS) {
      estado.shellV2 = shell;
      expect(await cuenta("web", administrar)).not.toContain("/suscripcion");
    }
  });
});
