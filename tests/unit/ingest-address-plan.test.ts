/**
 * La dirección de ingesta (reenviar correos del banco) es de Pro+ (`email_ingest`), con el plan
 * EFECTIVO. Sin ese plan no se crea una dirección nueva ni se muestra la que ya existía: el
 * poller descarta lo que llegue a nombre de esa cuenta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  plan: "pro" as string,
  existente: null as string | null,
  inserts: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ INGEST_ADDRESS_DOMAIN: "in.test" }) }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/auth/feature-gate", () => ({ getEffectivePlan: async () => h.plan }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}) }));
vi.mock("@/lib/household/active", () => ({ getActiveHouseholdId: async () => null }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn() } }));
vi.mock("@/lib/supabase/service-role", () => {
  const consulta = {
    select: () => consulta,
    is: () => consulta,
    eq: () => consulta,
    maybeSingle: async () => ({ data: h.existente ? { address: h.existente } : null }),
    insert: async () => {
      h.inserts++;
      return { error: null };
    },
  };
  return { createServiceRoleClient: () => ({ from: () => consulta }) };
});

import { getOrCreateIngestAddress } from "@/modules/account/services/ingest-address-service";

beforeEach(() => {
  h.plan = "pro";
  h.existente = null;
  h.inserts = 0;
});

describe("getOrCreateIngestAddress y el plan", () => {
  it("Pro+ sin dirección todavía: la crea", async () => {
    expect(await getOrCreateIngestAddress()).toMatch(/@in\.test$/);
    expect(h.inserts).toBe(1);
  });

  it("heredero del hogar con plan efectivo Max+: la ve", async () => {
    h.plan = "max";
    h.existente = "uabc@in.test";
    expect(await getOrCreateIngestAddress()).toBe("uabc@in.test");
  });

  it.each(["ninguno", "esencial"])(
    "con plan %s: null, ni crea ni muestra la existente",
    async (plan) => {
      h.plan = plan;
      h.existente = "uabc@in.test";
      expect(await getOrCreateIngestAddress()).toBeNull();
      h.existente = null;
      expect(await getOrCreateIngestAddress()).toBeNull();
      expect(h.inserts).toBe(0);
    },
  );
});
