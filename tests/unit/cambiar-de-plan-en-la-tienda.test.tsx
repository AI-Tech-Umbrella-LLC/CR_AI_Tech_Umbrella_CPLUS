/**
 * `/m/perfil/plan`: con un cambio pedido en la tienda no se ofrece otro hasta que entre. Lo pendiente
 * de quien también paga por la web es el plan de allá, no un cambio pedido en la tienda.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ fila: {} as Record<string, unknown> }));
vi.mock("next/navigation", () => ({
  redirect: (d: string) => {
    throw new Error(`redirect ${d}`);
  },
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
      maybeSingle: async () => ({ data: db.fila }),
    };
    return q;
  },
}));
vi.mock("@/modules/account/services/account-service", () => ({
  getAccountInfo: async () => ({ plan: "wealth", planEfectivo: "wealth" }),
}));
vi.mock("@/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: () => null }));
vi.mock("@/app/(mobile)/m/(app)/sin-plan/paywall", () => ({ Paywall: () => "LOS PLANES" }));

import MobileCambiarPlan from "@/app/(mobile)/m/(app)/perfil/plan/page";

const BASE = {
  store_subscription_active: true,
  store_platform: "ios",
  store_product_id: "cartera_wealth_mensual",
  store_product_pending: null,
  store_period_end: "2027-01-05T18:00:00.000Z",
  stripe_subscription_id: null,
  plan_pending: null,
};

it.each([
  ["nada pendiente", {}, true],
  ["pidió bajar en la tienda", { store_product_pending: "cartera_ess_mensual" }, false],
  ["una cuenta de antes de esa columna", { plan_pending: "ess" }, false],
  [
    "canceló en la tienda y sigue con Essential por la web",
    { plan_pending: "ess", stripe_subscription_id: "sub_1" },
    true,
  ],
])("%s", async (_n, extra, ofrece) => {
  db.fila = { ...BASE, ...extra };
  const html = renderToStaticMarkup(await MobileCambiarPlan());
  expect(html.includes("LOS PLANES")).toBe(ofrece);
  expect(html.includes("Ya tenés un cambio a Essential programado")).toBe(!ofrece);
});
