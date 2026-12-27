/**
 * Las páginas de `/m` sin sesión no ponen a trabajar a la app.
 *
 * Se ejecuta la página DE VERDAD con sus cargadores de verdad: lo único falso es la frontera —el
 * cliente de Supabase, el de service role y `fetch`—, que anota cada consulta y cada salida. Así la
 * prueba no depende de conocer por dentro qué cargadores usa cada página: uno nuevo que se lance
 * antes de comprobar la sesión también la rompe.
 */
import { Suspense, isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  /** Consultas a la base y salidas a la red, en orden. */
  trabajo: [] as string[],
}));

/** Un cliente que anota la tabla (o la RPC) y responde vacío a cualquier cadena de filtros. */
function clienteFalso() {
  const consulta: unknown = new Proxy(() => {}, {
    get: (_t, clave) =>
      clave === "then"
        ? (ok: (r: unknown) => void) => ok({ data: null, error: null, count: 0 })
        : () => consulta,
  });
  const anotar = (tipo: string) => (nombre: string) => {
    f.trabajo.push(`${tipo}:${nombre}`);
    return consulta;
  };
  return {
    auth: { getUser: async () => ({ data: { user: f.usuario } }) },
    from: anotar("tabla"),
    rpc: anotar("rpc"),
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => clienteFalso(),
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => clienteFalso() }));

type Pagina = (props: {
  params: Promise<{ wizard: string }>;
  searchParams: Promise<Record<string, string>>;
}) => Promise<unknown>;
type Caso = {
  ruta: string;
  cargar: () => Promise<{ default: unknown }>;
  consulta?: Record<string, string>;
  shell: "0" | "1";
};

const inicio = () => import("@/app/(mobile)/m/(app)/page");
const acciones = () => import("@/app/(mobile)/m/(app)/mis-acciones/page");
const asesor = () => import("@/app/(mobile)/m/(app)/asesor/page");
const deudas = () => import("@/app/(mobile)/m/(app)/deudas/page");
const indicadores = () => import("@/app/(mobile)/m/(app)/indicadores/page");
const transacciones = () => import("@/app/(mobile)/m/(app)/transacciones/page");
const configurar = () => import("@/app/(mobile)/m/(app)/configurar/page");
const asistente = () => import("@/app/(mobile)/m/(app)/configurar/[wizard]/page");

/** Cada cargador de estas páginas: el del shell v2 y el de la pantalla anterior. */
const CASOS: Caso[] = [
  { ruta: "/m", cargar: inicio, shell: "1" },
  { ruta: "/m", cargar: inicio, shell: "0" },
  { ruta: "/m/mis-acciones", cargar: acciones, shell: "1" },
  { ruta: "/m/mis-acciones", cargar: acciones, consulta: { tab: "progreso" }, shell: "1" },
  { ruta: "/m/mis-acciones", cargar: acciones, shell: "0" },
  { ruta: "/m/asesor", cargar: asesor, shell: "1" },
  { ruta: "/m/deudas", cargar: deudas, shell: "1" },
  { ruta: "/m/deudas", cargar: deudas, consulta: { administrar: "1" }, shell: "1" },
  { ruta: "/m/indicadores", cargar: indicadores, shell: "1" },
  { ruta: "/m/indicadores", cargar: indicadores, consulta: { administrar: "1" }, shell: "1" },
  // Transacciones v2 la frena `loadBaseView` (su prueba: base-view-sin-sesion). Esta es la otra.
  { ruta: "/m/transacciones", cargar: transacciones, consulta: { administrar: "1" }, shell: "1" },
  { ruta: "/m/transacciones", cargar: transacciones, shell: "0" },
  { ruta: "/m/configurar", cargar: configurar, shell: "1" },
  { ruta: "/m/configurar/presupuesto", cargar: asistente, shell: "1" },
];
const nombre = (c: Caso) =>
  `${c.ruta}${c.consulta ? `?${new URLSearchParams(c.consulta)}` : ""} (shell ${c.shell === "1" ? "v2" : "anterior"})`;

/**
 * Una página puede dejar su carga en un componente de servidor propio, con o sin `<Suspense>`
 * alrededor (Transacciones · administrar). Next lo ejecuta después; acá se ejecuta a mano.
 */
async function ejecutarCarga(salida: unknown): Promise<void> {
  if (!isValidElement(salida)) return;
  const el = salida as ReactElement<{ children?: unknown }>;
  if (el.type === Suspense) return ejecutarCarga(el.props.children);
  const esAsincrono = typeof el.type === "function" && el.type.constructor.name === "AsyncFunction";
  if (esAsincrono) await (el.type as unknown as (p: unknown) => Promise<unknown>)(el.props);
}

/** Ejecuta la página y devuelve la excepción con la que terminó, si hubo. */
async function abrir(c: Caso): Promise<{ digest?: string } | null> {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", c.shell);
  const pagina = (await c.cargar()).default as Pagina;
  try {
    const salida = await pagina({
      params: Promise.resolve({ wizard: "presupuesto" }),
      searchParams: Promise.resolve(c.consulta ?? {}),
    });
    await ejecutarCarga(salida);
    return null;
  } catch (err) {
    return err as { digest?: string };
  } finally {
    // Lo que haya quedado huérfano en paralelo también tiene que alcanzar a anotarse.
    await new Promise((listo) => setTimeout(listo, 20));
  }
}

beforeEach(() => {
  f.usuario = null;
  f.trabajo.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-sintetica");
  vi.stubEnv("MOBILE_DEMO_PREVIEW", "");
  vi.stubGlobal("fetch", async (url: unknown) => {
    f.trabajo.push(`red:${new URL(String(url)).host}`);
    return new Response("{}", { status: 503 });
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sin sesión: a la entrada, sin consultas ni salidas", () => {
  it.each(CASOS.map((c) => [nombre(c), c] as const))("%s", async (_n, c) => {
    const err = await abrir(c);
    expect(f.trabajo).toEqual([]);
    expect(err?.digest).toMatch(/^NEXT_REDIRECT;.*;\/m\/login;/);
  });
});

describe("con sesión la guarda deja pasar", () => {
  it.each(CASOS.map((c) => [nombre(c), c] as const))("%s", async (_n, c) => {
    f.usuario = { id: "usuario-sintetico" };
    const err = await abrir(c);
    expect(f.trabajo.length).toBeGreaterThan(0);
    expect(err?.digest ?? "").not.toMatch(/NEXT_REDIRECT/);
  });
});

describe("modo demo: la guarda no mira la sesión", () => {
  it("/m arma la vista de ejemplo", async () => {
    vi.stubEnv("MOBILE_DEMO_PREVIEW", "1");
    expect(await abrir(CASOS[0]!)).toBeNull();
  });

  it.each(CASOS.slice(2).map((c) => [nombre(c), c] as const))(
    "%s: nunca es esta guarda la que manda a /m/login",
    async (_n, c) => {
      vi.stubEnv("MOBILE_DEMO_PREVIEW", "1");
      expect((await abrir(c))?.digest ?? "").not.toContain("/m/login");
    },
  );
});
