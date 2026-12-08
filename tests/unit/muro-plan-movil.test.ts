/**
 * El muro de plan del móvil corre en el MIDDLEWARE, en cada pedido: carga completa (URL) y
 * navegación suave (la página pedida por RSC). Antes vivía solo en el layout de (app), que no se
 * re-renderiza al navegar entre sus páginas: de /m/sin-plan se llegaba a /m o a /m/asistente con
 * un toque, y las pantallas fuera de (app) (/m/asistente, /m/perfil-financiero) no tenían muro.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const estado = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  plan: "ninguno" as unknown,
  rpcError: null as { message: string } | null,
  llamadas: [] as { fn: string; args: unknown }[],
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: estado.user } }) },
    rpc: async (fn: string, args: unknown) => {
      estado.llamadas.push({ fn, args });
      return { data: estado.plan, error: estado.rpcError };
    },
    from: () => {
      throw new Error("el muro no lee profiles.plan directo: usa el plan efectivo (B-2)");
    },
  }),
}));

import { updateSession } from "@/lib/supabase/middleware";
import { esPantallaAppMovil } from "@/app/(mobile)/m/lib/plan-guard";

/** Carga completa: la URL tal cual. */
const porUrl = (path: string) => updateSession(new NextRequest(`http://localhost${path}`));

/** Navegación suave: el App Router pide la página por RSC, con su cabecera y `_rsc`. */
const suave = (path: string) =>
  updateSession(
    new NextRequest(`http://localhost${path}?_rsc=x1y2z`, {
      headers: { RSC: "1", "Next-Router-State-Tree": "%5B%22%22%5D", "Next-Url": path },
    }),
  );

const destino = (res: Response) => {
  const loc = res.headers.get("location");
  return loc ? new URL(loc).pathname : null;
};

/** Las pantallas de la app: todo (app) y las que cuelgan directo de /m. */
const PANTALLAS = [
  "/m",
  "/m/asistente",
  "/m/asesor",
  "/m/gastos",
  "/m/metas",
  "/m/fondos",
  "/m/patrimonio",
  "/m/transacciones",
  "/m/perfil-financiero",
  "/m/mi-perfil-financiero",
];

/** Lo que una cuenta sin plan sí alcanza: su paywall y Ajustes (exportar, borrar, gestionar y
 *  restaurar la suscripción). Los legales viven fuera de /m; las pantallas de entrada, abajo. */
const PERMITIDAS = ["/m/sin-plan", "/m/perfil", "/m/perfil/plan"];

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  estado.user = { id: "u1" };
  estado.plan = "ninguno";
  estado.rpcError = null;
  estado.llamadas = [];
});

describe("cuenta sin plan", () => {
  it.each(PANTALLAS)("%s por URL → /m/sin-plan", async (p) => {
    expect(destino(await porUrl(p))).toBe("/m/sin-plan");
  });

  it.each(PANTALLAS)("%s por navegación suave (RSC) → /m/sin-plan", async (p) => {
    expect(destino(await suave(p))).toBe("/m/sin-plan");
  });

  it.each(PERMITIDAS)("%s sigue abierta", async (p) => {
    expect(destino(await porUrl(p))).toBeNull();
    expect(destino(await suave(p))).toBeNull();
  });

  it("las pantallas de entrada con sesión van a /m (#1044), y de ahí el muro la manda a /m/sin-plan", async () => {
    for (const p of ["/m/login", "/m/signup"]) {
      expect(destino(await porUrl(p)), p).toBe("/m");
    }
    expect(destino(await porUrl("/m"))).toBe("/m/sin-plan");
  });

  it("decide con el plan EFECTIVO (RPC effective_plan), no con profiles.plan", async () => {
    await porUrl("/m");
    expect(estado.llamadas).toEqual([{ fn: "effective_plan", args: { p_user: "u1" } }]);
  });
});

describe("con acceso", () => {
  it("heredero del hogar (plan propio ninguno, efectivo max) entra a todo", async () => {
    estado.plan = "max";
    for (const p of PANTALLAS) {
      expect(destino(await porUrl(p)), p).toBeNull();
      expect(destino(await suave(p)), p).toBeNull();
    }
  });

  it.each(["esencial", "pro", "max"])("con plan %s, todo igual que antes", async (plan) => {
    estado.plan = plan;
    for (const p of PANTALLAS) expect(destino(await porUrl(p)), p).toBeNull();
  });
});

describe("falla abierto y no consulta de más", () => {
  it("si la RPC falla o no hay perfil todavía, deja pasar", async () => {
    estado.rpcError = { message: "boom" };
    expect(destino(await porUrl("/m"))).toBeNull();
    estado.rpcError = null;
    estado.plan = null;
    expect(destino(await porUrl("/m/gastos"))).toBeNull();
  });

  it("sin sesión no consulta el plan (de eso se ocupa la guarda de sesión)", async () => {
    estado.user = null;
    expect(destino(await porUrl("/m/gastos"))).toBeNull();
    expect(estado.llamadas).toHaveLength(0);
  });

  it("la web no cambia: /dashboard sin plan sigue yendo a /empezar, no a /m/sin-plan", async () => {
    const loc = (await porUrl("/dashboard")).headers.get("location");
    expect(new URL(loc!).pathname).toBe("/empezar");
  });
});

describe("esPantallaAppMovil", () => {
  it("todo /m y /m/*, menos las pantallas de entrada", () => {
    expect(esPantallaAppMovil("/m")).toBe(true);
    expect(esPantallaAppMovil("/m/asistente")).toBe(true);
    expect(esPantallaAppMovil("/m/login")).toBe(false);
    expect(esPantallaAppMovil("/m/reset-password")).toBe(false);
  });

  it("compara segmentos, no prefijos de texto", () => {
    expect(esPantallaAppMovil("/mi-perfil-financiero")).toBe(false);
    expect(esPantallaAppMovil("/m2")).toBe(false);
    expect(esPantallaAppMovil("/dashboard")).toBe(false);
  });
});
