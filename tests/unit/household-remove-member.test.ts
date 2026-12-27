/**
 * Guardas de removeHouseholdMember (seguridad): un error de más deja a un adult
 * quitar gente o a alguien removerse solo; uno de menos rompe la gestión. RLS es
 * el candado final, pero estas guardas dan mensajes claros y evitan no-ops.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "ME" }) }));

// Filas de household_members por (columna→valor de filtro). Configurable por caso.
const h = vi.hoisted(() => ({
  meRows: [] as { household_id: string; role: string }[],
  targetRow: null as { role: string; status: string } | null,
  rpc: null as { name: string; args: unknown } | null,
  rpcError: null as { code: string; message: string } | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: async (name: string, args: unknown) => {
      h.rpc = { name, args };
      return { data: h.rpcError ? null : [], error: h.rpcError };
    },
    from(table: string) {
      if (table !== "household_members") throw new Error(table);
      const f: Record<string, string> = {};
      const q: Record<string, unknown> = {
        select: () => q,
        eq: (c: string, v: string) => {
          f[c] = v;
          return q;
        },
        order: () => Promise.resolve({ data: h.meRows, error: null }),
        maybeSingle: async () => ({ data: h.targetRow, error: null }),
      };
      return q;
    },
  }),
}));

import { removeHouseholdMember } from "@/modules/personal-profile/services/household-members-service";

beforeEach(() => {
  h.meRows = [{ household_id: "hh1", role: "owner" }];
  h.targetRow = { role: "adult", status: "active" };
  h.rpc = null;
  h.rpcError = null;
});

describe("removeHouseholdMember", () => {
  it("owner quita a un adult activo: membresía y filas en un solo paso de la base", async () => {
    await removeHouseholdMember("OTHER");
    expect(h.rpc).toEqual({ name: "remove_household_member", args: { p_member: "OTHER" } });
  });

  it("si la base falla, avisa: no dice que salió", async () => {
    h.rpcError = { code: "23505", message: "duplicate key value" };
    await expect(removeHouseholdMember("OTHER")).rejects.toThrow(/No cambió nada/);
  });

  it("no podés removerte a vos mismo", async () => {
    await expect(removeHouseholdMember("ME")).rejects.toThrow(/vos mismo/i);
    expect(h.rpc).toBeNull();
  });

  it("un no-owner (adult) NO puede remover", async () => {
    h.meRows = [{ household_id: "hh1", role: "adult" }];
    await expect(removeHouseholdMember("OTHER")).rejects.toThrow(/titular/i);
    expect(h.rpc).toBeNull();
  });

  it("no se puede quitar al OWNER", async () => {
    h.targetRow = { role: "owner", status: "active" };
    await expect(removeHouseholdMember("OTHER")).rejects.toThrow(/titular/i);
    expect(h.rpc).toBeNull();
  });

  it("miembro inexistente/ya removido → error, sin tocar la base", async () => {
    h.targetRow = null;
    await expect(removeHouseholdMember("GHOST")).rejects.toThrow(/no está/i);
    expect(h.rpc).toBeNull();
  });
});
