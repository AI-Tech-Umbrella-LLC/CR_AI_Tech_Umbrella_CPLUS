/**
 * /auth/confirm: el enlace del correo de restablecer contraseña.
 *
 * Lo que se protege: abrir la página (lo que hace un lector de correo) NO gasta el enlace; solo lo
 * canjea el POST de «Continuar», con `token_hash`, que no depende del navegador que pidió el correo.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

const { verifyOtp, rateLimit } = vi.hoisted(() => ({ verifyOtp: vi.fn(), rateLimit: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({ auth: { verifyOtp } })),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/rate-limit")>()),
  rateLimit,
}));

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { confirmarEnlaceAction } from "@/lib/auth/actions";
import { updateSession } from "@/lib/supabase/middleware";
import ConfirmarEnlacePage from "@/app/auth/confirm/page";

const NUEVA = "/reset-password/nueva";

async function abrir(params: Record<string, string | string[]>) {
  return renderToStaticMarkup(await ConfirmarEnlacePage({ searchParams: Promise.resolve(params) }));
}

function continuar(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return confirmarEnlaceAction({ ok: false }, fd);
}

beforeEach(() => {
  vi.clearAllMocks();
  verifyOtp.mockResolvedValue({ data: {}, error: null });
  rateLimit.mockResolvedValue({ ok: true });
});

describe("abrir el enlace (GET)", () => {
  it("muestra «Continuar» y no habla con Supabase", async () => {
    const html = await abrir({ token_hash: "abc", type: "recovery", next: NUEVA });
    expect(html).toContain("Continuar");
    expect(html).toContain('name="token_hash" value="abc"');
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it.each([
    ["otro type", { token_hash: "abc", type: "signup" }],
    ["un type heredado de Object", { token_hash: "abc", type: "toString" }],
    ["sin type", { token_hash: "abc" }],
    ["sin token_hash", { type: "recovery" }],
    ["token_hash repetido", { token_hash: ["a", "b"], type: "recovery" }],
  ])("%s: enlace inválido, sin botón de canje", async (_caso, params) => {
    const html = await abrir(params as Record<string, string | string[]>);
    expect(html).toContain("Este enlace no es válido");
    expect(html).toContain('href="/reset-password"');
    expect(html).not.toContain("<form");
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("enlace vencido: lo dice y ofrece pedir otro", async () => {
    const html = await abrir({ error: "vencido" });
    expect(html).toContain("Este enlace venció o ya se usó");
    expect(html).toContain('href="/reset-password"');
  });
});

describe("tocar «Continuar» (POST)", () => {
  it("canjea con type recovery y va a `next`", async () => {
    await expect(
      continuar({ token_hash: "abc", type: "recovery", next: "/m/perfil?tab=plan" }),
    ).rejects.toThrow(/^REDIRECT \/m\/perfil\?tab=plan$/);
    expect(verifyOtp).toHaveBeenCalledExactlyOnceWith({ type: "recovery", token_hash: "abc" });
  });

  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", ""])(
    "`next` %j cae en la contraseña nueva",
    async (next) => {
      await expect(continuar({ token_hash: "abc", type: "recovery", next })).rejects.toThrow(
        /^REDIRECT \/reset-password\/nueva$/,
      );
    },
  );

  it.each([
    { token_hash: "abc", type: "signup" },
    { token_hash: "", type: "recovery" },
    { type: "recovery" },
  ])("%j: a la página de enlace inválido, sin llamar a Supabase", async (campos) => {
    await expect(continuar(campos as Record<string, string>)).rejects.toThrow(
      /^REDIRECT \/auth\/confirm$/,
    );
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("vencido o usado: a su propio mensaje, no a /login", async () => {
    verifyOtp.mockResolvedValue({ error: { code: "otp_expired", status: 403 } });
    await expect(continuar({ token_hash: "abc", type: "recovery" })).rejects.toThrow(
      /^REDIRECT \/auth\/confirm\?error=vencido$/,
    );
  });

  it.each([429, 500, 0, undefined])(
    "fallo pasajero (status %s): deja reintentar sin dar el enlace por vencido",
    async (status) => {
      verifyOtp.mockResolvedValue({ error: { status } });
      const r = await continuar({ token_hash: "abc", type: "recovery" });
      expect(r).toEqual({ ok: false, message: expect.stringContaining("intentá de nuevo") });
    },
  );

  it("con el límite por IP excedido no llama a Supabase", async () => {
    rateLimit.mockResolvedValue({ ok: false });
    const r = await continuar({ token_hash: "abc", type: "recovery" });
    expect(r.message).toContain("Demasiados intentos");
    expect(rateLimit).toHaveBeenCalledWith("auth-confirm:ip:203.0.113.7", expect.anything());
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });
});

describe("alrededor", () => {
  it("la ruta se abre sin sesión", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave");
    try {
      const pedir = (p: string) => updateSession(new NextRequest(`http://localhost${p}`));
      const publica = await pedir("/auth/confirm?token_hash=abc&type=recovery");
      expect(publica.headers.get("location")).toBeNull();
      // Control: una ruta privada sí redirige, así que el muro estaba activo.
      expect((await pedir("/dashboard")).headers.get("location")).toContain("/login");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("solo la plantilla de recuperación usa TokenHash", () => {
    const leer = (n: string) => readFileSync(`supabase/templates/${n}.html`, "utf8");
    const enlace =
      "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password/nueva";
    const recuperacion = leer("recuperacion");
    expect(recuperacion.split(`href="${enlace}"`)).toHaveLength(3);
    expect(recuperacion).not.toContain("ConfirmationURL");
    for (const otra of ["confirmacion", "cambio_correo", "enlace_magico"]) {
      expect(leer(otra), otra).toContain("{{ .ConfirmationURL }}");
      expect(leer(otra), otra).not.toContain("TokenHash");
    }
  });
});
