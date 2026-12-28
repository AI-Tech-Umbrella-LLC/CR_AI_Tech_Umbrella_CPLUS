/**
 * Las insignias de la barra, el aviso del ritmo y la foto del widget se piden por GET y no con
 * acciones de servidor.
 *
 * El defecto que fija: Next pone las acciones en la cola de la navegación. Con la de las insignias en
 * vuelo, una ficha de Protección no respondía al toque; con la del aviso, o la de la foto (que solo
 * pide la app nativa), entrar a Cuenta dejaba «Hoy» marcado en la barra. El comportamiento en un
 * navegador lo cubren «Protección v2…» y «Cuenta v2…» de `tests/a11y/barra-inferior-movil.spec.ts`.
 *
 * Las rutas corren con sus lectores de verdad: lo único falso es la frontera (Supabase y `fetch`).
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  /** Consultas a la base y salidas a la red. */
  trabajo: [] as string[],
  /** Lo programado con `after()`: los eventos de producto. */
  eventos: [] as unknown[],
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
vi.mock("@/lib/product-events", async (real) => ({
  ...(await real<object>()),
  programarEventoDeSesion: (e: unknown) => f.eventos.push(e),
}));

import { GET as insignias } from "@/app/api/insignias/route";
import { GET as ritmo } from "@/app/api/ritmo/route";
import { GET as widget } from "@/app/api/widget/route";
import { contarInsignias } from "@/app/(mobile)/m/lib/insignias";
import { CABECERA_PROPIA, leerPropio } from "@/lib/lectura-propia";

const RUTAS = [
  ["/api/insignias", insignias],
  ["/api/ritmo", ritmo],
  ["/api/widget", widget],
] as const;

const pedir = (ruta: string, propia = true) =>
  new Request(`https://app.ejemplo.test${ruta}`, {
    headers: propia ? { [CABECERA_PROPIA]: "1" } : {},
  });

beforeEach(() => {
  f.usuario = null;
  f.trabajo.length = 0;
  f.eventos.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-sintetica");
  vi.stubGlobal("fetch", async (url: unknown) => {
    f.trabajo.push(`red:${new URL(String(url)).host}`);
    return new Response("{}", { status: 503 });
  });
  for (const m of ["error", "warn", "log"] as const)
    vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(RUTAS)("GET %s", (ruta, GET) => {
  it("sin sesión: 401, sin leer la base ni salir a la red", async () => {
    const r = await GET(pedir(`${ruta}?desde=m`));
    expect(r.status).toBe(401);
    expect(f.trabajo).toEqual([]);
    expect(f.eventos).toEqual([]);
  });

  it("sin la cabecera propia: 403, aunque haya sesión (un enlace de otro sitio)", async () => {
    f.usuario = { id: "usuario-sintetico" };
    const r = await GET(pedir(`${ruta}?desde=m`, false));
    expect(r.status).toBe(403);
    expect(f.trabajo).toEqual([]);
    expect(f.eventos).toEqual([]);
  });

  it("con sesión: lee y contesta, privado y sin guardar", async () => {
    f.usuario = { id: "usuario-sintetico" };
    const r = await GET(pedir(ruta));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(f.trabajo.length).toBeGreaterThan(0);
  });
});

describe("cuando la ruta contesta que no", () => {
  it("se lee igual: un cuerpo sin leer deja el pedido abierto en el navegador", async () => {
    const no = Response.json({ error: "RATE_LIMITED" }, { status: 429 });
    vi.stubGlobal("fetch", async () => no);
    expect(await leerPropio("/api/ritmo")).toBeNull();
    expect(no.bodyUsed).toBe(true);
  });

  it("abrir muchas pantallas en un minuto no agota el cupo", async () => {
    f.usuario = { id: "usuario-que-navega-mucho" };
    const estados = new Set<number>();
    for (let i = 0; i < 200; i++) estados.add((await insignias(pedir("/api/insignias"))).status);
    expect([...estados]).toEqual([200]);
  });
});

describe("lo que contesta cada una", () => {
  it("las insignias: los tres números", async () => {
    f.usuario = { id: "usuario-sintetico" };
    const cuerpo = await (await insignias(pedir("/api/insignias"))).json();
    expect(Object.keys(cuerpo).sort()).toEqual(["acciones", "metasRiesgo", "porRevisar"]);
  });

  it("el ritmo: el mismo estado que la acción que queda para las hojas de Gastos", async () => {
    f.usuario = { id: "usuario-sintetico" };
    const { getRhythmStateAction } = await import("@/lib/rhythm/actions");
    const porRuta = await (await ritmo(pedir("/api/ritmo"))).json();
    expect(porRuta.state).not.toBeNull();
    expect(porRuta).toEqual(await getRhythmStateAction());
  });

  it("volver a la app cuenta como día activo, y abrirla no", async () => {
    f.usuario = { id: "usuario-sintetico" };
    const activo = () =>
      f.eventos.filter((e) => (e as { kind: string }).kind === "dia_activo") as object[];
    await ritmo(pedir("/api/ritmo"));
    expect(activo()).toEqual([]);
    await ritmo(pedir("/api/ritmo?desde=otra"));
    expect(activo()).toEqual([]);
    await ritmo(pedir("/api/ritmo?desde=m"));
    expect(activo()).toEqual([{ kind: "dia_activo", superficie: "m" }]);
  });
});

describe("la foto del widget lleva el patrimonio", () => {
  const PATRIMONIO = 987_654_321;

  /** Todo lo que se escribió en los registros, con sus argumentos. */
  const registros = () =>
    JSON.stringify(
      (["error", "warn", "log", "info", "debug"] as const).flatMap(
        (m) => (vi.isMockFunction(console[m]) ? vi.mocked(console[m]).mock.calls : []) as unknown[],
      ),
    );

  beforeEach(() => {
    for (const m of ["info", "debug"] as const) vi.spyOn(console, m).mockImplementation(() => {});
    vi.doMock("@/modules/rich-life/services/rich-life-service", () => ({
      getRichLifeSummary: async () => ({
        currency: "CRC",
        snapshot: { indicators: { netWorth: PATRIMONIO, wealthVelocity: null } },
      }),
      aggregateNetWorth: async () => {
        throw new Error("sin base");
      },
    }));
    vi.resetModules();
  });
  afterEach(() => {
    vi.doUnmock("@/modules/rich-life/services/rich-life-service");
    vi.resetModules();
  });
  const abrir = async (propia = true) =>
    (await import("@/app/api/widget/route")).GET(pedir("/api/widget", propia));

  it("con sesión la devuelve, sin caché, y no la escribe en los registros", async () => {
    f.usuario = { id: "usuario-sintetico" };
    const r = await abrir();
    expect(await r.json()).toMatchObject({ patrimonioNeto: PATRIMONIO, currency: "CRC" });
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    // Hubo algo que registrar (una lectura falló), y el monto no está ahí.
    expect(registros()).toContain("sin base");
    expect(registros()).not.toContain(String(PATRIMONIO));
  });

  it("sin sesión, o pedida desde otro sitio, no devuelve ni un dato", async () => {
    for (const [usuario, propia] of [
      [null, true],
      [{ id: "usuario-sintetico" }, false],
    ] as const) {
      f.usuario = usuario;
      const cuerpo = await (await abrir(propia)).text();
      expect(Object.keys(JSON.parse(cuerpo))).toEqual(["error"]);
      expect(cuerpo).not.toContain(String(PATRIMONIO));
      expect(f.trabajo).toEqual([]);
    }
  });

  it("ya no hay una acción de servidor que la entregue", async () => {
    expect(readFileSync("src/modules/rich-life/api/actions.ts", "utf8")).not.toMatch(/widget/i);
  });
});

describe("del lado de la pantalla", () => {
  it("con la sesión vencida o un error, no hay insignias y nada falla", async () => {
    for (const status of [401, 429, 500]) {
      vi.stubGlobal("fetch", async () => new Response("{}", { status }));
      expect(await contarInsignias()).toEqual({
        acciones: null,
        porRevisar: null,
        metasRiesgo: null,
      });
      expect(await leerPropio("/api/ritmo")).toBeNull();
    }
  });

  it("navegar con un pedido en vuelo no lanza otro", async () => {
    let pedidos = 0;
    let soltar = () => {};
    vi.stubGlobal("fetch", async () => {
      pedidos += 1;
      await new Promise<void>((ok) => (soltar = ok));
      return Response.json({ acciones: 1, porRevisar: 0, metasRiesgo: 0 });
    });
    const dos = [contarInsignias(), contarInsignias()];
    soltar();
    expect(await Promise.all(dos)).toEqual([
      { acciones: 1, porRevisar: 0, metasRiesgo: 0 },
      { acciones: 1, porRevisar: 0, metasRiesgo: 0 },
    ]);
    expect(pedidos).toBe(1);
    const otro = contarInsignias();
    soltar();
    await otro;
    expect(pedidos).toBe(2);
  });

  it("sin red, el pedido falla y el siguiente vuelve a salir", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("sin red")));
    await expect(contarInsignias()).rejects.toThrow("sin red");
    vi.stubGlobal("fetch", async () => Response.json({ acciones: 2 }));
    expect(await contarInsignias()).toEqual({ acciones: 2 });
  });

  it("ni la barra, ni el aviso, ni el widget piden nada con una acción al pintarse", () => {
    const barra = readFileSync("src/app/(mobile)/m/components/barra-inferior-movil.tsx", "utf8");
    const aviso = readFileSync("src/lib/rhythm/use-aviso-ritmo.ts", "utf8");
    const insigniasDelCliente = readFileSync("src/app/(mobile)/m/lib/insignias.ts", "utf8");
    const foto = readFileSync("src/app/(mobile)/m/components/widget-snapshot-writer.tsx", "utf8");
    for (const src of [barra, aviso, insigniasDelCliente, foto]) {
      expect(src).not.toMatch(/^"use server"/m);
      // Los tipos se borran al compilar; un valor importado de ahí sería una acción.
      expect(src).not.toMatch(/import \{(?! *type)[^}]*\} from "[^"]*(\/actions|-accion(es)?)"/);
    }
  });
});
