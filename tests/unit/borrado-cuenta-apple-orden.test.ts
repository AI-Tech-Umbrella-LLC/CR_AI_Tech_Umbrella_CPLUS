/**
 * `deleteAccountAction` con Sign in with Apple (TN3194): la revocación va DESPUÉS del OTP (un
 * código inválido no revoca nada) y ANTES del borrado; si falla, el borrado sigue igual.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: () => {}, get: () => undefined }) }));

const estado = vi.hoisted(() => ({
  orden: [] as string[],
  otpOk: true,
  identities: [] as { provider: string; id: string; identity_data?: Record<string, unknown> }[],
}));
const orden = estado.orden;

vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u-1", identities: estado.identities }),
  requireUser: async () => ({ id: "u-1", identities: estado.identities }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signOut: async () => ({}) } }),
}));
vi.mock("@/modules/account/services/account-otp-service", () => ({
  issueDeletionOtp: vi.fn(),
  verifyDeletionOtp: vi.fn(async () => {
    estado.orden.push("otp");
    return estado.otpOk;
  }),
}));
const { deleteAccountCore, revocarAppleAlBorrar } = vi.hoisted(() => ({
  deleteAccountCore: vi.fn(async () => {
    estado.orden.push("borrar");
    return { role: "solo", cleanup: [] };
  }),
  revocarAppleAlBorrar: vi.fn(async (_i: { subApple: string | null; code: string | null }) => {
    estado.orden.push("revocar");
    return { ok: false as const, motivo: "revocacion_fallo" as const };
  }),
}));
vi.mock("@/modules/account/services/account-deletion-service", () => ({ deleteAccountCore }));
vi.mock("@/modules/account/services/apple-revocacion", async (orig) => ({
  ...(await orig<typeof import("@/modules/account/services/apple-revocacion")>()),
  revocarAppleAlBorrar,
}));

import { deleteAccountAction } from "@/modules/account/api/actions";

const APPLE = [{ provider: "apple", id: "sub-1", identity_data: { sub: "sub-1" } }];

beforeEach(() => {
  orden.length = 0;
  estado.otpOk = true;
  estado.identities = APPLE;
  vi.clearAllMocks();
});

describe("deleteAccountAction + Apple", () => {
  it("OTP → revocar (con el código y el sub) → borrar", async () => {
    const r = await deleteAccountAction({
      confirmText: "BORRAR",
      otp: "123456",
      appleAuthorizationCode: "code-1",
    });
    expect(r.ok).toBe(true);
    expect(orden).toEqual(["otp", "revocar", "borrar"]);
    expect(revocarAppleAlBorrar).toHaveBeenCalledWith({ subApple: "sub-1", code: "code-1" });
  });

  it("la revocación falla → el borrado sigue igual", async () => {
    const r = await deleteAccountAction({
      confirmText: "BORRAR",
      otp: "123456",
      appleAuthorizationCode: "code-1",
    });
    expect(r.ok).toBe(true);
    expect(deleteAccountCore).toHaveBeenCalledTimes(1);
  });

  it("OTP inválido → ni revoca ni borra", async () => {
    estado.otpOk = false;
    const r = await deleteAccountAction({
      confirmText: "BORRAR",
      otp: "000000",
      appleAuthorizationCode: "code-1",
    });
    expect(r.ok).toBe(false);
    expect(orden).toEqual(["otp"]);
  });

  it("sin código (web/Android) → se llama con code null (registra) y borra", async () => {
    const r = await deleteAccountAction({ confirmText: "BORRAR", otp: "123456" });
    expect(r.ok).toBe(true);
    expect(revocarAppleAlBorrar).toHaveBeenCalledWith({ subApple: "sub-1", code: null });
    expect(orden).toEqual(["otp", "revocar", "borrar"]);
  });

  it("cuenta sin Apple → subApple null", async () => {
    estado.identities = [{ provider: "email", id: "x" }];
    await deleteAccountAction({ confirmText: "BORRAR", otp: "123456" });
    expect(revocarAppleAlBorrar).toHaveBeenCalledWith({ subApple: null, code: null });
  });
});
