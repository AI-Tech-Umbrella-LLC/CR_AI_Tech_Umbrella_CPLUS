/**
 * El aviso de una alerta de precio cumplida (campana y correo) y la tarjeta con que el Asesor la
 * propone dicen el precio con sus decimales. Datos sintéticos.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  usePathname: () => "/m/asistente",
}));
type Vela = { openTime: number; high: number; low: number; close: number };
const h = vi.hoisted(() => ({
  precio: 0,
  velas: [] as Vela[],
  alerta: {} as Record<string, unknown>,
  campana: [] as Record<string, unknown>[],
  correos: [] as { subject: string; html: string }[],
}));
vi.mock("@/lib/market-data", () => ({
  getMarketPrice: async () => ({ price: h.precio, currency: "USD", cached: false }),
}));
vi.mock("@/lib/market-data/providers", () => ({ binanceVelas1m: async () => h.velas }));
vi.mock("@/lib/household/active", () => ({ getActiveHouseholdId: async () => "hogar" }));
vi.mock("@/lib/notifications/preferences", () => ({
  getNotificationPrefs: async () => ({ inApp: true, email: true }),
}));
vi.mock("@/lib/email/send", () => ({
  isEmailConfigured: () => true,
  sendEmail: async (c: { subject: string; html: string }) => void h.correos.push(c),
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    auth: {
      admin: { getUserById: async () => ({ data: { user: { email: "persona@example.com" } } }) },
    },
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        in: async () => ({ data: [h.alerta], error: null }),
        insert: async (fila: Record<string, unknown>) => void h.campana.push(fila),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
      return q;
    },
  }),
}));

import { GET } from "@/app/api/investments/price-alerts/route";
import { PriceAlertConfirmCard } from "@/components/ai/assistant-conversation";

const alerta = (mas: object) => ({
  id: "a1",
  user_id: "u1",
  household_id: "hogar",
  kind: "price",
  holding_id: null,
  symbol: "AAA",
  asset_type: "etf",
  target_price: 60.5,
  currency: "USD",
  direction: "above",
  years_threshold: null,
  trigger_date: null,
  active: true,
  one_shot: true,
  triggered_at: null,
  updated_at: "2026-12-20T12:00:00Z",
  ...mas,
});
/** La misma frase sin sus etiquetas: el precio en negrita del final deja un espacio detrás. */
const enElCorreo = (frase: string) => frase.replace(/\)\.$/, " ).");
const barrer = async () => {
  const res = await GET(
    new Request("http://localhost/api/investments/price-alerts?kinds=price", {
      headers: { "x-cron-secret": "secreto-de-prueba" },
    }),
  );
  expect(await res.json()).toMatchObject({ ok: true, triggered: 1 });
  const correo = h.correos[0]!;
  return {
    campana: h.campana[0]!,
    asunto: correo.subject,
    correo: correo.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
  };
};

beforeEach(() => {
  h.velas = [];
  h.campana = [];
  h.correos = [];
  vi.stubEnv("CRON_SECRET", "secreto-de-prueba");
});
afterEach(() => vi.unstubAllEnvs());

describe("el aviso de una alerta cumplida", () => {
  it("dice el precio y el objetivo con sus decimales, en la campana y en el correo", async () => {
    h.alerta = alerta({});
    h.precio = 60.75;
    const { campana, asunto, correo } = await barrer();
    const hecho = "AAA alcanzó $60,75 (tu alerta: ≥ $60,50).";
    expect(campana).toMatchObject({
      title: "AAA alcanzó $60,75",
      body: `${hecho} Es información, no una recomendación.`,
    });
    expect(asunto).toBe("AAA alcanzó $60,75");
    expect(correo).toContain(enElCorreo(hecho));
  });

  it("también el precio que una cripto tocó y ya no tiene", async () => {
    h.alerta = alerta({ asset_type: "cripto", target_price: 0.1495, direction: "below" });
    const ahora = Date.now();
    h.velas = [
      { openTime: ahora - 180_000, high: 0.151, low: 0.1492, close: 0.1505 },
      { openTime: ahora - 60_000, high: 0.1523, low: 0.1501, close: 0.1521 },
    ];
    const { campana, asunto, correo } = await barrer();
    const hecho =
      "AAA tocó $0,1492 (mínimo de los últimos minutos) y ahora está en $0,1521 (tu alerta: ≤ $0,1495).";
    expect(campana.body).toContain(hecho);
    expect(asunto).toBe("AAA tocó $0,1492");
    expect(correo).toContain(enElCorreo(hecho));
  });
});

it("la tarjeta del Asesor propone la alerta con sus decimales", () => {
  const html = renderToStaticMarkup(
    <PriceAlertConfirmCard
      draft={{ symbol: "AAA", targetPrice: 60.5, assetType: "etf", currency: "USD" }}
      skin={{} as never}
    />,
  );
  expect(html).toContain("Te avisamos cuando llegue a $60,50 (");
});
