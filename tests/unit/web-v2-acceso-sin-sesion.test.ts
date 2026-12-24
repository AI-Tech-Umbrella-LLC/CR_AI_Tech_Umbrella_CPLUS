/**
 * Web v2 sin sesión: la entrada es el Acceso de `/m` (el mockup), no el `/login` de la web
 * anterior. Con la bandera apagada todo sigue como antes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { accesoWebV2, entradaWebV2 } from "@/lib/routing/ruta-web-a-movil";
import { destinoDelAcceso } from "@/app/(mobile)/m/lib/destino-del-acceso";

const estado = vi.hoisted(() => ({ user: null as { id: string } | null }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: estado.user } }) },
    rpc: async () => ({ data: "max", error: null }),
  }),
}));

import { updateSession } from "@/lib/supabase/middleware";

const pedir = (path: string) => updateSession(new NextRequest(`http://localhost${path}`));
const destino = (res: Response) => {
  const loc = res.headers.get("location");
  if (!loc) return null;
  const u = new URL(loc);
  return `${u.pathname}${u.search}`;
};

function conWebV2(encendida: boolean) {
  vi.stubEnv("NEXT_PUBLIC_WEB_V2", encendida ? "1" : "");
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  estado.user = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("las rutas de entrada de la web anterior", () => {
  it("/login y /reset-password tienen su par en /m y conservan la consulta", () => {
    expect(entradaWebV2("/login")).toBe("/m/login");
    expect(entradaWebV2("/login/", "?next=%2Finvitacion%2Faceptar")).toBe(
      "/m/login?next=%2Finvitacion%2Faceptar",
    );
    expect(entradaWebV2("/reset-password")).toBe("/m/reset-password");
  });

  it("/signup (invitaciones, firewall) y /reset-password/nueva (sesión de recuperación) no se tocan", () => {
    expect(entradaWebV2("/signup")).toBeNull();
    expect(entradaWebV2("/reset-password/nueva")).toBeNull();
    expect(entradaWebV2("/empezar")).toBeNull();
  });

  it("una pantalla con sesión pedida sin ella lleva al Acceso con next a la pantalla nueva", () => {
    expect(accesoWebV2("/gastos", "?mes=2026-11")).toBe(
      `/m/login?next=${encodeURIComponent("/m/gastos?mes=2026-11")}`,
    );
    expect(accesoWebV2("/suscripcion")).toBe(`/m/login?next=${encodeURIComponent("/suscripcion")}`);
  });
});

describe("a dónde va quien entra por el Acceso", () => {
  it("acepta rutas internas y descarta lo demás", () => {
    expect(destinoDelAcceso(undefined)).toBe("/m");
    expect(destinoDelAcceso("/m/gastos?mes=2026-11")).toBe("/m/gastos?mes=2026-11");
    expect(destinoDelAcceso("/invitacion/aceptar?t=abc")).toBe("/invitacion/aceptar?t=abc");
    expect(destinoDelAcceso("https://otro.example/x")).toBe("/m");
    expect(destinoDelAcceso("/\\otro.example")).toBe("/m");
  });

  it("nunca vuelve a una pantalla de entrada", () => {
    for (const p of ["/login", "/m/login?x=1", "/signup", "/m/reset-password"]) {
      expect(destinoDelAcceso(p), p).toBe("/m");
    }
  });
});

describe("middleware sin sesión", () => {
  it("con web v2: /dashboard lleva al Acceso de /m con next=/m", async () => {
    conWebV2(true);
    expect(destino(await pedir("/dashboard"))).toBe(`/m/login?next=${encodeURIComponent("/m")}`);
  });

  it("con web v2: /login y /reset-password llevan a /m", async () => {
    conWebV2(true);
    expect(destino(await pedir("/login?next=%2Finvitacion%2Faceptar"))).toBe(
      "/m/login?next=%2Finvitacion%2Faceptar",
    );
    expect(destino(await pedir("/reset-password"))).toBe("/m/reset-password");
  });

  it("con web v2: /signup, la landing y /m/login no se redirigen", async () => {
    conWebV2(true);
    for (const p of ["/signup?next=%2Finvitacion%2Faceptar", "/", "/m/login", "/faqs"]) {
      expect(destino(await pedir(p)), p).toBeNull();
    }
  });

  it("sin web v2: todo sigue como antes", async () => {
    conWebV2(false);
    expect(destino(await pedir("/dashboard"))).toBe("/login?next=%2Fdashboard");
    expect(destino(await pedir("/login"))).toBeNull();
  });
});

describe("middleware con sesión en una pantalla de entrada", () => {
  it("con web v2 va directo a /m; sin ella, a /dashboard", async () => {
    estado.user = { id: "u1" };
    conWebV2(true);
    expect(destino(await pedir("/login"))).toBe("/m");
    conWebV2(false);
    expect(destino(await pedir("/login"))).toBe("/dashboard");
  });
});
