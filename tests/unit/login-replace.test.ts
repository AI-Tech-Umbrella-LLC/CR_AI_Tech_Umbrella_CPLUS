/**
 * Después de entrar, Atrás no vuelve al login.
 *
 * Dos partes: (1) cada camino de entrada navega con `replace`, así el formulario no queda en el
 * historial; (2) red de seguridad en el middleware: con sesión, /m/login, /m/signup y
 * /m/reset-password redirigen a la app (o a un `next` interno válido).
 *
 * Lo encontró la prueba del vc6: tras «Continuar con Google» (`location.href = "/m"`), Atrás en
 * /m/sin-plan mostraba el formulario de entrada con la sesión abierta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { destinoAuthMovilConSesion } from "@/lib/auth/auth-movil-con-sesion";

const estado = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: estado.user } }) },
    rpc: async () => ({ data: "max", error: null }),
  }),
}));

import { updateSession } from "@/lib/supabase/middleware";

const leer = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

/** El cuerpo de `export async function nombre`, hasta la siguiente declaración exportada. */
function cuerpo(fuente: string, nombre: string): string {
  const inicio = fuente.indexOf(`export async function ${nombre}(`);
  expect(inicio, nombre).toBeGreaterThanOrEqual(0);
  const fin = fuente.indexOf("\nexport ", inicio + 1);
  return fuente.slice(inicio, fin === -1 ? undefined : fin);
}

describe("la regla: pantalla de entrada del móvil con sesión", () => {
  it("las tres pantallas van a /m", () => {
    for (const p of ["/m/login", "/m/signup", "/m/reset-password"]) {
      expect(destinoAuthMovilConSesion(p, null), p).toBe("/m");
    }
  });

  it("respeta un `next` interno válido, con su query", () => {
    expect(destinoAuthMovilConSesion("/m/login", "/m/gastos")).toBe("/m/gastos");
    expect(destinoAuthMovilConSesion("/m/login", "/m/perfil?tab=plan")).toBe("/m/perfil?tab=plan");
  });

  it("un `next` externo o tramposo cae a /m (safe-redirect)", () => {
    for (const n of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)"]) {
      expect(destinoAuthMovilConSesion("/m/login", n), n).toBe("/m");
    }
  });

  it("un `next` que es otra pantalla de entrada cae a /m (sin bucles)", () => {
    for (const n of ["/m/login", "/m/signup?x=1", "/m/reset-password", "/login", "/signup"]) {
      expect(destinoAuthMovilConSesion("/m/login", n), n).toBe("/m");
    }
  });

  it("el resto de las rutas no se toca (coincidencia exacta)", () => {
    for (const p of ["/m", "/m/sin-plan", "/m/login/algo", "/login", "/reset-password/nueva"]) {
      expect(destinoAuthMovilConSesion(p, null), p).toBeNull();
    }
  });
});

describe("el middleware la aplica", () => {
  const pedir = (path: string) => updateSession(new NextRequest(`http://localhost${path}`));
  const destino = (res: Response) => {
    const loc = res.headers.get("location");
    return loc ? new URL(loc).pathname + new URL(loc).search : null;
  };

  it("deja pasar una Server Action: el login nativo guarda ahí la aceptación y el nombre", async () => {
    const accion = (path: string, headers: Record<string, string>) =>
      updateSession(new NextRequest(`http://localhost${path}`, { method: "POST", headers }));
    for (const p of ["/m/login", "/m/signup", "/login"]) {
      expect(destino(await accion(p, { "next-action": "abc" })), p).toBeNull();
      // Un POST cualquiera sigue la regla de siempre.
      expect(destino(await accion(p, {})), p).not.toBeNull();
    }
  });

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    estado.user = { id: "u1" };
  });

  it("con sesión: /m/login, /m/signup y /m/reset-password redirigen", async () => {
    expect(destino(await pedir("/m/login"))).toBe("/m");
    expect(destino(await pedir("/m/signup"))).toBe("/m");
    expect(destino(await pedir("/m/reset-password"))).toBe("/m");
    expect(destino(await pedir("/m/login?next=%2Fm%2Fgastos"))).toBe("/m/gastos");
    expect(destino(await pedir("/m/login?next=https%3A%2F%2Fevil.com"))).toBe("/m");
  });

  it("sin sesión: las pantallas de entrada se muestran", async () => {
    estado.user = null;
    for (const p of ["/m/login", "/m/signup", "/m/reset-password"]) {
      expect(destino(await pedir(p)), p).toBeNull();
    }
  });

  it("la sesión de recuperación sigue viendo el formulario de la contraseña nueva", async () => {
    expect(destino(await pedir("/reset-password/nueva"))).toBeNull();
  });
});

describe("cada camino de entrada navega con replace", () => {
  const acciones = leer("src/lib/auth/actions.ts");

  it.each(["signInAction", "updatePasswordAction", "signInWithGoogleAction"])(
    "%s: todos sus redirect() son RedirectType.replace",
    (nombre) => {
      const llamadas = cuerpo(acciones, nombre).match(/\bredirect\([^;]*\);/g) ?? [];
      expect(llamadas.length, nombre).toBeGreaterThan(0);
      for (const r of llamadas) expect(r, `${nombre}: ${r}`).toContain("RedirectType.replace");
    },
  );

  it("Google nativo y su fallback por navegador usan location.replace", () => {
    const g = leer("src/app/(mobile)/m/components/mobile-google-button.tsx");
    expect(g).not.toMatch(/location\.href\s*=/);
    expect(g).not.toMatch(/location\.assign\(/);
    expect(g).toContain('window.location.replace("/m")');
    expect(g).toContain("window.location.replace(cb.toString())");
  });

  it("Apple nativo usa location.replace", () => {
    const a = leer("src/app/(mobile)/m/components/mobile-apple-button.tsx");
    expect(a).not.toMatch(/location\.href\s*=/);
    expect(a).toContain('window.location.replace("/m")');
  });

  it("los formularios de correo del móvil pasan por signInAction (que usa replace)", () => {
    for (const f of [
      "src/app/(mobile)/m/components/mobile-login-form.tsx",
      "src/app/(mobile)/m/components/v2/acceso-con-correo-v2.tsx",
    ]) {
      expect(leer(f), f).toContain("signInAction");
    }
  });

  it("/auth/callback responde con redirect HTTP (no deja entrada propia en el historial)", () => {
    const cb = leer("src/app/auth/callback/route.ts");
    expect(cb).toMatch(/NextResponse\.redirect\(/);
    expect(cb).not.toMatch(/location\.(href|assign)/);
  });
});
