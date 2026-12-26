/**
 * Restablecer la contraseña cuando la cuenta entra con Google o Apple.
 *
 *  · Las pantallas públicas (web y móvil) ayudan igual a todo el mundo: con un correo que existe,
 *    con uno que no y con el límite de intentos agotado, el resultado es idéntico.
 *  · `/reset-password/nueva`, ya con sesión, sí dice con qué entra la cuenta.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const m = vi.hoisted(() => ({
  user: null as null | { id: string; identities?: { provider: string }[] },
  cuentas: new Set<string>(),
  limite: false,
  /** Lo que devuelve `useActionState`: sin navegador, así se ve la pantalla después de enviar. */
  estadoForm: null as unknown,
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return {
    ...react,
    useActionState: (_accion: unknown, inicial: unknown) => [
      m.estadoForm ?? inicial,
      () => {},
      false,
    ],
  };
});
vi.mock("@/lib/auth/session", () => ({ getUser: async () => m.user }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      // Como GoTrue: a un correo sin cuenta también responde sin error.
      resetPasswordForEmail: async (correo: string) => ({
        data: m.cuentas.has(correo) ? { enviado: true } : {},
        error: null,
      }),
      signInWithPassword: async () => ({
        data: {},
        error: { code: "invalid_credentials", status: 400 },
      }),
    },
  }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/rate-limit")>()),
  rateLimit: async () => ({ ok: !m.limite }),
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { MobileResetForm } from "@/app/(mobile)/m/components/mobile-reset-form";
import NuevaContrasenaPage from "@/app/(auth)/reset-password/nueva/page";
import { RequestResetForm } from "@/components/auth/reset-form";
import { requestPasswordResetAction, signInAction } from "@/lib/auth/actions";

const EXISTE = "con-cuenta@correo.test";
const NO_EXISTE = "sin-cuenta@correo.test";

const texto = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function form(campos: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

function webNueva(encendida: boolean) {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", encendida ? "1" : "0");
  vi.stubEnv("NEXT_PUBLIC_WEB_V2", encendida ? "1" : "0");
}

beforeEach(() => {
  vi.unstubAllEnvs();
  webNueva(true);
  m.user = null;
  m.cuentas = new Set([EXISTE]);
  m.limite = false;
  m.estadoForm = null;
});

describe("pedir el enlace (pantallas públicas)", () => {
  const PANTALLAS = [
    ["web", RequestResetForm],
    ["móvil", MobileResetForm],
  ] as const;

  for (const [nombre, Pantalla] of PANTALLAS) {
    it(`${nombre}: el formulario trae la ayuda de Google`, () => {
      const html = renderToStaticMarkup(<Pantalla />);
      expect(html).toContain('name="email"');
      expect(texto(html)).toContain(
        "¿Entrás con Google? No necesitás contraseña: volvé y tocá «Continuar con Google».",
      );
    });

    it(`${nombre}: se ve igual con un correo que existe, con uno que no y sin más intentos`, async () => {
      const verDespuesDePedir = async (email: string) => {
        m.estadoForm = await requestPasswordResetAction({ ok: false }, form({ email }));
        return renderToStaticMarkup(<Pantalla />);
      };
      const existe = await verDespuesDePedir(EXISTE);
      const noExiste = await verDespuesDePedir(NO_EXISTE);
      m.limite = true;
      const sinIntentos = await verDespuesDePedir(EXISTE);

      expect(noExiste).toBe(existe);
      expect(sinIntentos).toBe(existe);
      expect(texto(existe)).toContain("Revisá tu correo");
      expect(texto(existe)).toContain("¿No te llegó? Revisá el correo no deseado.");
      expect(texto(existe)).toContain("tocá tu nombre y después «Iniciar sesión con Apple»");
      expect(existe).not.toContain(EXISTE);
    });
  }
});

describe("la contraseña nueva, según con qué entra la cuenta", () => {
  const ver = async (...proveedores: string[]) => {
    m.user = { id: "u1", identities: proveedores.map((provider) => ({ provider })) };
    return renderToStaticMarkup(await NuevaContrasenaPage());
  };
  const esLaDeSiempre = (html: string) => {
    expect(texto(html)).toContain("Creá tu nueva contraseña");
    expect(texto(html)).toContain("Elegí una contraseña segura. Después te llevamos a tu panel.");
    expect(html).toContain('name="password"');
    expect(html).not.toContain("Seguir sin contraseña");
    expect(html).toContain("Actualizar contraseña");
    expect(html).not.toContain("Crear contraseña");
    expect(texto(html)).not.toMatch(/Google|Apple/);
  };

  it("con correo: el texto de siempre", async () => {
    esLaDeSiempre(await ver("email"));
  });

  it("con correo y Google (en cualquier orden): el texto de siempre", async () => {
    esLaDeSiempre(await ver("email", "google"));
    esLaDeSiempre(await ver("google", "email"));
  });

  it("sin identidades, o con una que no conocemos: el texto de siempre", async () => {
    esLaDeSiempre(await ver());
    esLaDeSiempre(await ver("otro"));
    m.user = { id: "u1" }; // `identities` es opcional en el tipo de Supabase
    esLaDeSiempre(renderToStaticMarkup(await NuevaContrasenaPage()));
  });

  it("solo Google: explica las dos formas y deja seguir sin contraseña", async () => {
    const html = await ver("google");
    expect(texto(html)).toContain("Creá una contraseña");
    expect(texto(html)).toContain(
      "Tu cuenta entra con Google. Si creás una contraseña, vas a poder entrar de las dos formas.",
    );
    expect(html).toContain('name="password"');
    expect(html).toMatch(/<a [^>]*href="\/m"[^>]*>Seguir sin contraseña<\/a>/);
  });

  it("solo Apple: explica que sirve para entrar desde la web", async () => {
    const html = await ver("apple");
    expect(texto(html)).toContain("Creá una contraseña");
    expect(texto(html)).toContain(
      "Tu cuenta entra con Apple en el iPhone. Con una contraseña vas a poder entrar también desde la web.",
    );
    expect(html).toContain("Seguir sin contraseña");
  });

  it("solo Google o solo Apple: el botón dice «Crear contraseña», como el título", async () => {
    for (const proveedor of ["google", "apple"]) {
      const html = await ver(proveedor);
      expect(html).toMatch(/<button type="submit"[^>]*>Crear contraseña<\/button>/);
      expect(html).not.toContain("Actualizar contraseña");
    }
  });

  it("Google y Apple sin correo: gana Google, que sirve en la web y en la app", async () => {
    expect(texto(await ver("apple", "google"))).toContain("Tu cuenta entra con Google.");
  });

  it("con la web anterior, «Seguir sin contraseña» lleva a /dashboard", async () => {
    webNueva(false);
    expect(await ver("google")).toMatch(
      /<a [^>]*href="\/dashboard"[^>]*>Seguir sin contraseña<\/a>/,
    );
  });

  it("nunca afirma que la cuenta no tiene contraseña", async () => {
    // Supabase puede seguir mostrando solo Google aunque ya haya una puesta por este camino.
    for (const proveedor of ["google", "apple"]) {
      expect(texto(await ver(proveedor))).not.toMatch(/no ten[eé]s (una )?contraseña|todavía no/i);
    }
  });

  it("sin sesión: ofrece pedir otro enlace y no dice nada de la cuenta", async () => {
    const html = renderToStaticMarkup(await NuevaContrasenaPage());
    expect(html).toContain("Este enlace venció o ya se usó");
    expect(html).toContain("Pedir otro enlace");
    expect(html).not.toContain('name="password"');
    expect(texto(html)).not.toMatch(/Google|Apple/);
  });
});

describe("entrar con la contraseña equivocada", () => {
  it("da la misma ayuda para un correo que existe y uno que no", async () => {
    const entrar = (email: string) =>
      signInAction({ ok: false }, form({ email, password: "equivocada-1" }));
    const existe = await entrar(EXISTE);
    expect(existe).toEqual({
      ok: false,
      message:
        "Correo o contraseña incorrectos. Si creaste tu cuenta con Google, tocá «Continuar con Google».",
    });
    expect(await entrar(NO_EXISTE)).toEqual(existe);
  });
});
