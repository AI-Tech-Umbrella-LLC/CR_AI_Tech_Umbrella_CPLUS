/**
 * Con las cuentas nuevas apagadas en Supabase, entrar con Apple o Google sin tener cuenta lo dice,
 * en lugar de pedir que se intente de nuevo. Google, además, no vuelve a abrir el selector.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const login = vi.fn();
const signInWithIdToken = vi.fn();

vi.mock("@/lib/capacitor/native", () => ({
  capacitorPlatform: () => "ios",
  capacitorSocialLogin: () => ({ login, logout: async () => {}, initialize: async () => {} }),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithIdToken } }),
}));
vi.mock("@/modules/account/api/actions", () => ({ setDisplayNameFromProvider: vi.fn() }));

import { nativeAppleLogin } from "@/lib/capacitor/apple-native";
import { nativeGoogleLogin } from "@/lib/capacitor/google-native";
import { CUENTAS_NUEVAS_CERRADAS, esAltaCerrada } from "@/lib/capacitor/social-login-init";

const cerrada = Object.assign(new Error("Signups not allowed for this instance"), {
  code: "signup_disabled",
});

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  login.mockReset().mockResolvedValue({ result: { idToken: "token" } });
  signInWithIdToken.mockReset();
});

describe("esAltaCerrada", () => {
  it("por el código o por el mensaje del servidor", () => {
    expect(esAltaCerrada({ code: "signup_disabled" })).toBe(true);
    expect(esAltaCerrada(new Error("Signups not allowed for this instance"))).toBe(true);
  });

  it("otro error no lo es", () => {
    expect(esAltaCerrada({ code: "bad_jwt" })).toBe(false);
    expect(esAltaCerrada(new Error("Unacceptable audience in id_token"))).toBe(false);
    expect(esAltaCerrada(null)).toBe(false);
  });
});

describe("entrar sin cuenta con las altas cerradas", () => {
  it("Apple lo explica", async () => {
    signInWithIdToken.mockResolvedValue({ error: cerrada });
    expect(await nativeAppleLogin()).toEqual({ ok: false, error: CUENTAS_NUEVAS_CERRADAS });
  });

  it("Google lo explica y no abre el selector dos veces", async () => {
    signInWithIdToken.mockResolvedValue({ error: cerrada });
    expect(await nativeGoogleLogin()).toEqual({ ok: false, error: CUENTAS_NUEVAS_CERRADAS });
    expect(login).toHaveBeenCalledTimes(1);
  });

  it("Google sigue reintentando los demás errores", async () => {
    signInWithIdToken
      .mockResolvedValueOnce({ error: new Error("nonce mismatch") })
      .mockResolvedValueOnce({ error: null });
    expect(await nativeGoogleLogin()).toEqual({ ok: true });
    expect(login).toHaveBeenCalledTimes(2);
  });
});
