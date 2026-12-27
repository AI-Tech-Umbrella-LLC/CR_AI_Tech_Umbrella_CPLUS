/**
 * La llave de los avisos de pago de Android convive con la del atajo de iPhone: emitir no revoca
 * ninguna, y apagar revoca solo la de ese teléfono.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "cuenta-a" }) }));
vi.mock("@/lib/auth/feature-gate", () => ({ getEffectivePlan: async () => "pro" }));
vi.mock("@/lib/household/active", () => ({ getActiveHouseholdId: async () => "hogar-1" }));
const setWalletImport = vi.hoisted(() => vi.fn(async (_on: boolean) => undefined));
vi.mock("@/modules/account/services/wallet-service", () => ({ setWalletImport }));
const apagarImportacion = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      update: (c: unknown) => ({ eq: async (_k: string, id: string) => apagarImportacion(c, id) }),
    }),
  }),
}));

type Fila = {
  id: string;
  user_id: string;
  token_hash: string;
  revoked_at: string | null;
  household_id?: string | null;
};
const base = vi.hoisted(() => ({ filas: [] as Fila[] }));

/** Lo mínimo de PostgREST que usa el servicio, sobre un arreglo. */
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => {
      let cambio: Partial<Fila> | null = null;
      let filtradas = base.filas.slice();
      const q = {
        insert(f: Omit<Fila, "id" | "revoked_at">) {
          const fila = { revoked_at: null, ...f, id: `id-${base.filas.length + 1}` };
          base.filas.push(fila);
          filtradas = [fila];
          return q;
        },
        update(c: Partial<Fila>) {
          cambio = c;
          return q;
        },
        select: () => q,
        limit: () => q,
        eq(k: keyof Fila, v: string) {
          filtradas = filtradas.filter((f) => f[k] === v);
          return q;
        },
        is(k: keyof Fila, v: null) {
          filtradas = filtradas.filter((f) => f[k] === v);
          return q;
        },
        single: async () => ({ data: filtradas[0] ?? null, error: null }),
        then(res: (r: { data: Fila[]; error: null }) => unknown) {
          if (cambio) for (const f of filtradas) Object.assign(f, cambio);
          return Promise.resolve({ data: filtradas, error: null }).then(res);
        },
      };
      return q;
    },
  }),
}));

import { hashTokenWallet, tokenDeAutorizacion } from "@/lib/ingestion/wallet/token";
import {
  emitirLlaveAvisos,
  revocarLlaveAvisos,
} from "@/modules/account/services/avisos-android-service";

const viva = (id: string) => base.filas.find((f) => f.id === id)?.revoked_at === null;

describe("la llave del Android", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    base.filas = [{ id: "iphone", user_id: "cuenta-a", token_hash: "x", revoked_at: null }];
  });

  it("se emite con el formato de siempre, sin tocar la del iPhone", async () => {
    const { llave, llaveId } = await emitirLlaveAvisos();
    expect(tokenDeAutorizacion(`Bearer ${llave}`)).toBe(llave);
    expect(base.filas.at(-1)).toMatchObject({
      id: llaveId,
      user_id: "cuenta-a",
      household_id: "hogar-1",
      token_hash: hashTokenWallet(llave),
    });
    expect(JSON.stringify(base.filas)).not.toContain(llave);
    expect(viva("iphone")).toBe(true);
    expect(setWalletImport).toHaveBeenCalledWith(true);
  });

  it("apagar el Android deja andando el iPhone", async () => {
    const { llaveId } = await emitirLlaveAvisos();
    setWalletImport.mockClear();
    await revocarLlaveAvisos(llaveId);
    expect(viva(llaveId)).toBe(false);
    expect(viva("iphone")).toBe(true);
    expect(apagarImportacion).not.toHaveBeenCalled();
  });

  it("si era la última, la importación queda apagada, sin revocar nada más", async () => {
    base.filas = [];
    const { llaveId } = await emitirLlaveAvisos();
    await revocarLlaveAvisos(llaveId);
    expect(apagarImportacion).toHaveBeenCalledWith({ wallet_import_enabled: false }, "cuenta-a");
    expect(setWalletImport).not.toHaveBeenCalledWith(false);
  });

  it("no revoca la llave de otra persona", async () => {
    base.filas.push({ id: "ajena", user_id: "cuenta-b", token_hash: "y", revoked_at: null });
    await revocarLlaveAvisos("ajena");
    expect(viva("ajena")).toBe(true);
    expect(apagarImportacion).not.toHaveBeenCalled();
  });
});
