/**
 * Contraseña filtrada o débil. Con "Prevent use of leaked passwords" activo, GoTrue responde
 * `weak_password` en signUp y en updateUser. Antes caía en la rama genérica: el registro decía
 * «te enviamos un enlace» (que nunca llegaba) y el cambio de contraseña, «el enlace pudo expirar».
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  updateUser: vi.fn(),
}));
const aceptar = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  RedirectType: { push: "push", replace: "replace" },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth }),
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ ok: true }),
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/legal/aceptacion", () => ({ registrarAceptacionConServicio: aceptar }));

import { signUpAction, updatePasswordAction } from "@/lib/auth/actions";

const FILTRADA = /filtraciones públicas/;
const debil = { code: "weak_password", message: "Password is known to be weak" };

function formRegistro(): FormData {
  const fd = new FormData();
  fd.set("displayName", "Memo");
  fd.set("email", "memo@correo.test");
  fd.set("password", "password123");
  fd.set("confirm", "password123");
  fd.set("acepta_terminos", "on");
  return fd;
}

function formNueva(): FormData {
  const fd = new FormData();
  fd.set("password", "password123");
  fd.set("confirm", "password123");
  return fd;
}

beforeEach(() => {
  auth.signUp.mockReset();
  auth.updateUser.mockReset();
  aceptar.mockReset();
});

describe("signUpAction", () => {
  it("weak_password: avisa, con ok=false, y devuelve lo escrito salvo la contraseña", async () => {
    auth.signUp.mockResolvedValue({ data: { user: null }, error: debil });
    const r = await signUpAction({ ok: false }, formRegistro());
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(FILTRADA);
    expect(r.values).toEqual({
      displayName: "Memo",
      email: "memo@correo.test",
      acepta_terminos: "on",
    });
    expect(JSON.stringify(r)).not.toContain("password123");
    expect(aceptar).not.toHaveBeenCalled();
  });

  it("otro error sigue en la respuesta genérica (no revela si el correo existe)", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null },
      error: { code: "user_already_exists", message: "User already registered" },
    });
    const r = await signUpAction({ ok: false }, formRegistro());
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/^Si el correo es válido/);
  });
});

describe("updatePasswordAction", () => {
  it("weak_password: avisa en vez de «el enlace pudo expirar»", async () => {
    auth.updateUser.mockResolvedValue({ data: { user: null }, error: debil });
    const r = await updatePasswordAction({ ok: false }, formNueva());
    expect(r).toEqual({ ok: false, message: expect.stringMatching(FILTRADA) });
  });

  it("same_password: dice que ya es su contraseña, no que el enlace expiró", async () => {
    auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { code: "same_password", message: "New password should be different" },
    });
    const r = await updatePasswordAction({ ok: false }, formNueva());
    expect(r).toEqual({ ok: false, message: "Esa ya es tu contraseña. Elegí una distinta." });
  });

  it("sin sesión (el cliente no la encuentra): el enlace pudo expirar", async () => {
    auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { name: "AuthSessionMissingError", message: "Auth session missing!" },
    });
    const r = await updatePasswordAction({ ok: false }, formNueva());
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/enlace pudo expirar/);
  });

  it("sin sesión (GoTrue no la reconoce): el enlace pudo expirar", async () => {
    auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { code: "session_not_found", message: "Session not found" },
    });
    const r = await updatePasswordAction({ ok: false }, formNueva());
    expect(r.message).toMatch(/enlace pudo expirar/);
  });

  it("otro error: respuesta genérica, sin culpar al enlace", async () => {
    auth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { code: "unexpected_failure", message: "Internal error" },
    });
    const r = await updatePasswordAction({ ok: false }, formNueva());
    expect(r).toEqual({
      ok: false,
      message: "No pudimos actualizar la contraseña. Intentá de nuevo.",
    });
  });
});
