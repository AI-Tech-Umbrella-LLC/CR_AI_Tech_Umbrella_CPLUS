/**
 * /auth/confirm: los enlaces de correo para restablecer la contraseña y para confirmar el alta.
 *
 * Lo que se protege: abrir la página (lo que hace un lector de correo) NO gasta el enlace; solo lo
 * canjea el POST de «Continuar», con `token_hash`, que no depende del navegador que pidió el correo.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

const { verifyOtp, rateLimit, completarAlta, getUser } = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  rateLimit: vi.fn(),
  completarAlta: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({ auth: { verifyOtp } })),
}));
vi.mock("@/lib/auth/completar-alta", () => ({ completarAlta }));
vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  getUser,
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
  completarAlta.mockResolvedValue(undefined);
  getUser.mockResolvedValue(null);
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
    ["otro type", { token_hash: "abc", type: "email_change" }],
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
    { token_hash: "abc", type: "email_change" },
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

describe("el alta por correo", () => {
  const RETORNO = "https://carteraplus.test/auth/callback?next=%2Fm";

  it("abrir el enlace muestra «Continuar» y no lo gasta", async () => {
    const html = await abrir({ token_hash: "abc", type: "signup", next: RETORNO });
    expect(html).toContain("activar tu cuenta");
    expect(html).toContain('name="next" value="/m"');
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("«Continuar» abre la cuenta, completa el alta y va al destino que pidió", async () => {
    await expect(continuar({ token_hash: "abc", type: "signup", next: RETORNO })).rejects.toThrow(
      /^REDIRECT \/m$/,
    );
    expect(verifyOtp).toHaveBeenCalledExactlyOnceWith({ type: "signup", token_hash: "abc" });
    expect(completarAlta).toHaveBeenCalledOnce();
  });

  it("restablecer la contraseña no pasa por el alta", async () => {
    await expect(continuar({ token_hash: "abc", type: "recovery" })).rejects.toThrow(/REDIRECT/);
    expect(completarAlta).not.toHaveBeenCalled();
  });

  it.each([
    "https://evil.com",
    "https://evil.com/auth/callback?next=https%3A%2F%2Fevil.com",
    "https://evil.com/auth/callback?next=%2F%5Cevil.com",
    "https://carteraplus.test/auth/callback",
    "https://",
    undefined,
  ])("`next` %j cae en /bienvenida", async (next) => {
    const campos: Record<string, string> = { token_hash: "abc", type: "signup" };
    if (next) campos.next = next;
    await expect(continuar(campos)).rejects.toThrow(/^REDIRECT \/bienvenida$/);
  });

  it("vencido o usado: manda a iniciar sesión, no a cambiar la contraseña", async () => {
    verifyOtp.mockResolvedValue({ error: { code: "otp_expired", status: 403 } });
    await expect(continuar({ token_hash: "abc", type: "signup" })).rejects.toThrow(
      /^REDIRECT \/auth\/confirm\?error=vencido&type=signup$/,
    );
    expect(completarAlta).not.toHaveBeenCalled();
    const html = await abrir({ error: "vencido", type: "signup" });
    expect(html).toContain("Este enlace venció o ya se usó");
    expect(html).toContain('href="/login"');
    expect(html).not.toContain('href="/reset-password"');
  });
});

describe("el enlace abierto en otro navegador", () => {
  it("sin otra cuenta: explica y lleva a iniciar sesión", async () => {
    const html = await abrir({ error: "otro-navegador" });
    expect(html).toContain("ya quedó confirmado");
    expect(html).toContain('href="/login"');
    expect(html).not.toContain("otra cuenta abierta");
  });

  it("con otra cuenta abierta: lo dice y ofrece cerrarla", async () => {
    getUser.mockResolvedValue({ id: "otra" });
    const html = await abrir({ error: "otro-navegador" });
    expect(html).toContain("hay otra cuenta abierta");
    expect(html).toContain("Cerrar esa cuenta y entrar con la mía");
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

  it("la recuperación y el alta usan TokenHash; las otras plantillas, no", () => {
    const leer = (n: string) => readFileSync(`supabase/templates/${n}.html`, "utf8");
    const base = "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}";
    const enlaces = {
      recuperacion: `${base}&type=recovery&next=/reset-password/nueva`,
      confirmacion: `${base}&type=signup&next={{ .RedirectTo }}`,
    };
    for (const [plantilla, enlace] of Object.entries(enlaces)) {
      expect(leer(plantilla).split(`href="${enlace}"`), plantilla).toHaveLength(3);
      expect(leer(plantilla), plantilla).not.toContain("ConfirmationURL");
    }
    for (const otra of ["cambio_correo", "enlace_magico"]) {
      expect(leer(otra), otra).toContain("{{ .ConfirmationURL }}");
      expect(leer(otra), otra).not.toContain("TokenHash");
    }
  });
});
