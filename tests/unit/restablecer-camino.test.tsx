/**
 * Restablecer la contraseña de punta a punta, con un Supabase simulado que guarda estado: pedir el
 * enlace, canjearlo en /auth/confirm, intentar la misma contraseña, poner una nueva y a dónde
 * lleva al terminar (con la web nueva, /m, tenga o no plan la cuenta). También lo que pasa sin
 * sesión: la página de la contraseña nueva y el «Cambiar contraseña» de Cuenta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/** Un Supabase de juguete: una cuenta, su contraseña, el último enlace y si hay sesión. */
const sb = vi.hoisted(() => {
  const estado = {
    password: "vieja-segura-1",
    plan: "ninguno" as string,
    tokenVigente: null as string | null,
    sesion: false,
    falloEnvio: null as null | { code: string; status: number },
  };
  const auth = {
    resetPasswordForEmail: vi.fn(async (_email: string, _o: unknown) => {
      if (estado.falloEnvio) return { data: null, error: estado.falloEnvio };
      estado.tokenVigente = "hash-del-correo";
      return { data: {}, error: null };
    }),
    verifyOtp: vi.fn(async ({ token_hash }: { token_hash: string }) => {
      if (!estado.tokenVigente || token_hash !== estado.tokenVigente) {
        return { data: {}, error: { code: "otp_expired", status: 403 } };
      }
      estado.tokenVigente = null; // de un solo uso
      estado.sesion = true;
      return { data: {}, error: null };
    }),
    updateUser: vi.fn(async ({ password }: { password: string }) => {
      if (!estado.sesion) {
        return { data: { user: null }, error: { name: "AuthSessionMissingError" } };
      }
      if (password === estado.password) {
        return { data: { user: null }, error: { code: "same_password", status: 422 } };
      }
      estado.password = password;
      return { data: { user: { id: "u1" } }, error: null };
    }),
    getUser: vi.fn(async () => ({
      data: { user: estado.sesion ? { id: "u1", user_metadata: { plan: estado.plan } } : null },
    })),
  };
  return { estado, auth };
});
const logger = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: sb.auth }),
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ ok: true }),
}));
vi.mock("@/lib/logger", () => ({ logger }));

import {
  confirmarEnlaceAction,
  requestPasswordResetAction,
  updatePasswordAction,
} from "@/lib/auth/actions";
import NuevaContrasenaPage from "@/app/(auth)/reset-password/nueva/page";

const CORREO = "persona@correo.test";

function form(campos: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

const pedir = () => requestPasswordResetAction({ ok: false }, form({ email: CORREO }));
const confirmar = (token_hash: string) =>
  confirmarEnlaceAction(
    { ok: false },
    form({ type: "recovery", token_hash, next: "/reset-password/nueva" }),
  );
const guardar = (password: string, extra: Record<string, string> = {}) =>
  updatePasswordAction({ ok: false }, form({ password, confirm: password, ...extra }));

/** Corre una acción que termina en redirect y devuelve el destino. */
async function destino(p: Promise<unknown>): Promise<string> {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  const m = err instanceof Error ? /^REDIRECT (.+)$/.exec(err.message) : null;
  if (!m) throw new Error(`no redirigió: ${String(err)}`);
  return m[1]!;
}

function webNueva(encendida: boolean) {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", encendida ? "1" : "0");
  vi.stubEnv("NEXT_PUBLIC_WEB_V2", encendida ? "1" : "0");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  Object.assign(sb.estado, {
    password: "vieja-segura-1",
    plan: "ninguno",
    tokenVigente: null,
    sesion: false,
    falloEnvio: null,
  });
  webNueva(true);
  // Valores de juguete: `getUser` solo pregunta a Supabase si cree que está configurado.
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-de-prueba");
});

describe("el camino completo", () => {
  for (const plan of ["ninguno", "progrupo"]) {
    it(`pedir, confirmar, repetir la de siempre, poner una nueva → /m (plan ${plan})`, async () => {
      sb.estado.plan = plan;

      // 1. Pedir: respuesta genérica y el correo «sale».
      const pedido = await pedir();
      expect(pedido.ok).toBe(true);
      expect(pedido.message).toMatch(/^Si existe una cuenta con ese correo/);
      expect(sb.estado.tokenVigente).not.toBeNull();

      // 2. Confirmar el enlace: abre la sesión y lleva a la contraseña nueva.
      expect(await destino(confirmar(sb.estado.tokenVigente!))).toBe("/reset-password/nueva");
      expect(sb.estado.sesion).toBe(true);

      // 3. La misma contraseña: se dice, y no se culpa al enlace.
      expect(await guardar("vieja-segura-1")).toEqual({
        ok: false,
        message: "Esa ya es tu contraseña. Elegí una distinta.",
      });

      // 4. Una nueva: se guarda y lleva a /m, no a /dashboard (que rebotaba a /empezar).
      expect(await destino(guardar("nueva-segura-2"))).toBe("/m");
      expect(sb.estado.password).toBe("nueva-segura-2");
    });
  }

  it("con la web anterior, el destino sigue siendo /dashboard", async () => {
    webNueva(false);
    sb.estado.sesion = true;
    expect(await destino(guardar("nueva-segura-2"))).toBe("/dashboard");
  });

  it("con `next` explícito, va a `next` aunque la web nueva esté encendida", async () => {
    sb.estado.sesion = true;
    expect(await destino(guardar("nueva-segura-2", { next: "/m/perfil" }))).toBe("/m/perfil");
  });

  it("el enlace es de un solo uso: el segundo canje va a «venció o ya se usó»", async () => {
    await pedir();
    const token = sb.estado.tokenVigente!;
    await destino(confirmar(token));
    expect(await destino(confirmar(token))).toBe("/auth/confirm?error=vencido");
  });
});

describe("pedir el enlace", () => {
  it("si Supabase falla, se registra con código y estado (sin el correo) y la respuesta no cambia", async () => {
    sb.estado.falloEnvio = { code: "over_email_send_rate_limit", status: 429 };
    const r = await pedir();
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/^Si existe una cuenta con ese correo/);
    expect(logger.error).toHaveBeenCalledWith("resetPasswordForEmail fallido", {
      code: "over_email_send_rate_limit",
      status: 429,
    });
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(CORREO);
  });

  it("si sale bien, no registra ningún error", async () => {
    await pedir();
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe("sin sesión", () => {
  it("la página de la contraseña nueva no muestra el formulario: ofrece pedir otro enlace", async () => {
    const html = renderToStaticMarkup(await NuevaContrasenaPage());
    expect(html).toContain("Este enlace venció o ya se usó");
    expect(html).toContain("Pedir otro enlace");
    expect(html).toContain('href="/reset-password"');
    expect(html).not.toContain('name="password"');
  });

  it("con sesión, la página muestra el formulario", async () => {
    sb.estado.sesion = true;
    const html = renderToStaticMarkup(await NuevaContrasenaPage());
    expect(html).toContain('name="password"');
    expect(html).not.toContain("Este enlace venció");
  });

  it("si la sesión se pierde al guardar, el formulario recibe `sin_sesion` (y el botón)", async () => {
    expect(await guardar("nueva-segura-2")).toEqual({
      ok: false,
      motivo: "sin_sesion",
      message: "No pudimos actualizar la contraseña. El enlace pudo expirar.",
    });
  });

  it("desde Cuenta no hay enlace: «Tu sesión venció. Volvé a entrar.»", async () => {
    expect(await guardar("nueva-segura-2", { origen: "cuenta", next: "/m/perfil" })).toEqual({
      ok: false,
      message: "Tu sesión venció. Volvé a entrar.",
    });
  });
});
