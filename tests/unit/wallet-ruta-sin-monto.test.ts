import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria } from "../stubs/base-en-memoria";

/** La ruta de Wallet con un pago sin monto: qué fila deja y contra qué compara. */

const h = vi.hoisted(() => ({ base: null as unknown, warn: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => h.base }));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "hogar-1",
  householdMemberIds: async () => ["u-1", "u-2"],
}));
vi.mock("@/lib/auth/effective-plan", () => ({ readEffectivePlan: async () => "pro" }));
vi.mock("@/lib/plan", async (original) => ({
  ...(await original<typeof import("@/lib/plan")>()),
  can: () => true,
}));
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: h.warn, error: vi.fn(), debug: vi.fn() },
}));

import { POST } from "@/app/api/ingest/wallet/route";
import { generarTokenWallet, hashTokenWallet } from "@/lib/ingestion/wallet/token";

const TOKEN = generarTokenWallet();
let base: BaseEnMemoria;

async function mandar(cuerpo: unknown) {
  const res = await POST(
    new Request("https://app.test/api/ingest/wallet", {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
    }),
  );
  return { status: res.status, body: (await res.json()) as { estado: string; mensaje: string } };
}

const avisoDelBanco = (over: Record<string, unknown> = {}) => ({
  id: "a-1",
  user_id: "u-2",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 100,
  merchant: "CAFE PRUEBA",
  source_kind: "bank_notification",
  status: "pending",
  created_at: new Date().toISOString(),
  occurred_on: new Date().toISOString().slice(0, 10),
  ...over,
});

beforeEach(() => {
  h.warn.mockClear();
  base = baseEnMemoria({
    wallet_ingest_tokens: [
      { id: "tok", user_id: "u-1", token_hash: hashTokenWallet(TOKEN), revoked_at: null },
    ],
    user_settings: [{ user_id: "u-1", wallet_import_enabled: true, primary_currency: "USD" }],
    ingest_proposals: [],
  });
  h.base = base;
});

describe("POST /api/ingest/wallet sin monto", () => {
  it("guarda la fila con su hogar, sin monto y en la moneda principal", async () => {
    const r = await mandar({ comercio: "Café Prueba", tarjeta: "Visa •• 1234" });
    expect(r).toMatchObject({ status: 200, body: { estado: "monto-pendiente" } });
    expect(base.tablas.ingest_proposals).toEqual([
      expect.objectContaining({
        user_id: "u-1",
        household_id: "hogar-1",
        kind: "gasto",
        amount: null,
        currency: "USD",
        merchant: "Café Prueba",
        card_last4: "1234",
        source_kind: "apple_wallet",
        status: "sin_monto",
      }),
    ]);
  });

  it("un aviso reciente del banco de otra persona del hogar evita el duplicado", async () => {
    base.tablas.ingest_proposals!.push(avisoDelBanco());
    expect((await mandar({ comercio: "Café Prueba" })).body.estado).toBe("duplicado");
    expect(base.tablas.ingest_proposals).toHaveLength(1);
  });

  it.each([
    ["ya unido a otro pago", { status: "merged" }],
    ["de hace más de 30 minutos", { created_at: new Date(Date.now() - 31 * 60_000).toISOString() }],
    ["viejo que se reenvió recién", { occurred_on: "2020-01-15" }],
    ["de otro comercio", { merchant: "LIBRERIA EJEMPLO" }],
  ])("un aviso %s no cuenta: el pago queda anotado", async (_n, over) => {
    base.tablas.ingest_proposals!.push(avisoDelBanco(over));
    const r = await mandar({ comercio: "Café Prueba" });
    expect(r.body.estado).toBe("monto-pendiente");
    expect(r.body.mensaje).toContain("se completa solo");
  });

  it("si la base lo rechaza: 200, mensaje claro y nada sensible en el registro", async () => {
    base.fallar = (_t, op) =>
      op === "insert" ? { code: "23514", message: "Failing row (Café Prueba, 1234)" } : null;
    const r = await mandar({ comercio: "Café Prueba", tarjeta: "Visa •• 1234" });
    expect(r).toEqual({
      status: 200,
      body: {
        estado: "sin-monto",
        mensaje: "No pudimos anotar tu pago en Café Prueba. Registralo en CARTERA+.",
      },
    });
    expect(h.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.warn.mock.calls)).not.toMatch(/Prueba|1234/);
  });
});
