/**
 * M5 · El código de referido como descuento: validar lo que alguien escribe, guardarlo en la
 * cookie y saber si una cuenta paga con código. Ante la duda, no hay descuento.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

let resuelto: string | null = "ref_1";
let rpcError: unknown = null;
let fila: { status: string } | null = null;
const rpc = vi.fn(async (_n: string, _a: unknown) => ({ data: resuelto, error: rpcError }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    rpc: (n: string, a: unknown) => rpc(n, a),
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: fila, error: null }),
      };
      return q;
    },
  }),
}));
let usuario: { id: string } | null = { id: "u1" };
vi.mock("@/lib/auth/session", () => ({ getUser: async () => usuario }));

const jar = { set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar }));

import { referidoVigente, validarCodigoReferido } from "@/lib/referrals/aplicar";
import { guardarCodigoReferidoAction } from "@/lib/referrals/acciones";

beforeEach(() => {
  resuelto = "ref_1";
  rpcError = null;
  fila = null;
  usuario = { id: "u1" };
  rpc.mockClear();
  jar.set.mockClear();
});

describe("validarCodigoReferido", () => {
  it("acepta un código que existe y no es propio, en minúsculas o con espacios", async () => {
    expect(await validarCodigoReferido(" abcd2345 ")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("resolve_referral_code", { p_code: "ABCD2345" });
  });

  it("descarta la basura sin consultar la base", async () => {
    expect(await validarCodigoReferido("O0I1")).toBe(false);
    expect(await validarCodigoReferido("")).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rechaza un código que no existe, el propio y un error de la base", async () => {
    resuelto = null;
    expect(await validarCodigoReferido("ABCD2345")).toBe(false);
    resuelto = "u1";
    expect(await validarCodigoReferido("ABCD2345")).toBe(false);
    resuelto = "ref_1";
    rpcError = { message: "caída" };
    expect(await validarCodigoReferido("ABCD2345")).toBe(false);
  });

  it("sin sesión alcanza con que exista", async () => {
    usuario = null;
    expect(await validarCodigoReferido("ABCD2345")).toBe(true);
  });
});

describe("guardarCodigoReferidoAction", () => {
  it("guarda el código normalizado en la cookie ca_ref si es válido", async () => {
    expect(await guardarCodigoReferidoAction("abcd2345")).toEqual({ ok: true });
    expect(jar.set).toHaveBeenCalledWith(
      "ca_ref",
      "ABCD2345",
      expect.objectContaining({ path: "/" }),
    );
  });

  it("no toca la cookie si el código no vale", async () => {
    resuelto = null;
    const r = await guardarCodigoReferidoAction("ABCD2345");
    expect(r.ok).toBe(false);
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe("referidoVigente", () => {
  it("da el precio con código solo a «registrado» y «activo»", async () => {
    for (const [status, esperado] of [
      ["registrado", true],
      ["activo", true],
      ["anulado", false],
      ["otro", false],
    ] as const) {
      fila = { status };
      expect(await referidoVigente("u1")).toBe(esperado);
    }
    fila = null;
    expect(await referidoVigente("u1")).toBe(false);
  });
});
