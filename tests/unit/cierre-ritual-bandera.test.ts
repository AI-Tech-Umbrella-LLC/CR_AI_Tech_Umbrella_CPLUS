/**
 * El ritual de cierre va detrás de `NEXT_PUBLIC_RITUAL_CIERRE`. Apagada, la app es la de siempre:
 * la página no pinta la fila ni importa su código, y las acciones no consultan nada. Encendida, los
 * datos salen de los servicios de siempre.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { entrada, cargarEntrada, requireUser, getRitualDeCierre, programarEventoDeSesion } =
  vi.hoisted(() => ({
    entrada: vi.fn(async () => "FILA-DE-CIERRE"),
    cargarEntrada: vi.fn(),
    requireUser: vi.fn(async () => ({ id: "u1" })),
    getRitualDeCierre: vi.fn(),
    programarEventoDeSesion: vi.fn(),
  }));
vi.mock("server-only", () => ({}));

vi.mock("@/app/(mobile)/m/components/v2/cierre-del-mes-entrada-v2", () => {
  cargarEntrada();
  return { entradaDelCierre: entrada };
});
vi.mock("@/app/(mobile)/m/lib/hoy-progreso-datos", () => ({ getHoyProgresoV2: async () => ({}) }));
vi.mock("@/app/(mobile)/m/lib/inicial-v2", () => ({ inicialDeLaCuenta: async () => "A" }));
vi.mock("@/app/(mobile)/m/components/v2/hoy-progreso-v2", () => ({
  HoyProgresoV2: ({ cierre }: { cierre?: unknown }) => `progreso:${String(cierre)}`,
}));
vi.mock("@/app/(mobile)/m/components/home-add-launcher", () => ({ HomeAddLauncher: () => null }));
vi.mock("@/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: () => null }));
vi.mock("@/app/(mobile)/m/components/v2/accion-v2", () => ({ AccionV2: () => null }));
vi.mock("@/app/(mobile)/m/components/v2/hoy-acciones-v2", () => ({ HoyAccionesV2: () => null }));
vi.mock("@/app/(mobile)/m/(app)/mis-acciones/acciones-manager", () => ({
  AccionesManager: () => null,
}));
vi.mock("@/modules/actions", () => ({}));
vi.mock("@/modules/wealth", () => ({ SurplusDecision: () => null }));

vi.mock("@/lib/auth/session", () => ({
  requireUser,
  // La página comprueba la sesión antes de cargar (`exigirSesionMovil`, R-3).
  getUser: async () => ({ id: "u1" }),
}));
vi.mock("@/app/(mobile)/m/lib/cierre-del-mes-datos", () => ({ getRitualDeCierre }));
vi.mock("@/lib/product-events", () => ({ programarEventoDeSesion }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import MisAcciones from "@/app/(mobile)/m/(app)/mis-acciones/page";
import {
  cargarRitualDeCierre,
  terminarRitualDeCierre,
} from "@/app/(mobile)/m/lib/cierre-del-mes-acciones";
import { ritualCierreEnabled } from "@/lib/flags";

const leer = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const progreso = async () =>
  renderToStaticMarkup(
    (await MisAcciones({ searchParams: Promise.resolve({ tab: "progreso" }) })) as ReactElement,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
});
afterEach(() => vi.unstubAllEnvs());

describe("la bandera es estricta", () => {
  it.each(["", "0", "true", "si", " 1"])("«%s» no enciende nada", async (valor) => {
    vi.stubEnv("NEXT_PUBLIC_RITUAL_CIERRE", valor);
    expect(ritualCierreEnabled()).toBe(false);
    expect(await progreso()).toContain("progreso:undefined");
    expect(cargarEntrada).not.toHaveBeenCalled();
    expect(entrada).not.toHaveBeenCalled();
  });
});

describe("apagada, ni una consulta", () => {
  it("las dos acciones vuelven sin tocar la sesión, los datos ni los eventos", async () => {
    vi.stubEnv("NEXT_PUBLIC_RITUAL_CIERRE", "");
    expect(await cargarRitualDeCierre()).toEqual({ ok: false });
    await terminarRitualDeCierre();
    expect(requireUser).not.toHaveBeenCalled();
    expect(getRitualDeCierre).not.toHaveBeenCalled();
    expect(programarEventoDeSesion).not.toHaveBeenCalled();
  });

  it("la página compara la variable literal y el build la declara, así la rama se descarta", () => {
    const pagina = leer("src/app/(mobile)/m/(app)/mis-acciones/page.tsx");
    expect(pagina).toContain('process.env.NEXT_PUBLIC_RITUAL_CIERRE === "1"');
    // Un import estático le sumaría el JS a la ruta con la bandera apagada.
    expect(pagina).not.toMatch(/^import .*cierre-del-mes/m);
    expect(leer("next.config.ts")).toContain('"NEXT_PUBLIC_RITUAL_CIERRE"');
    expect(leer("src/lib/banderas-de-produccion.ts")).not.toContain("RITUAL_CIERRE");
  });
});

describe("encendida", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_RITUAL_CIERRE", "1"));

  it("la página pide la fila", async () => {
    expect(await progreso()).toContain("progreso:FILA-DE-CIERRE");
  });

  it("la carga exige sesión; fuera de fecha o con un fallo devuelve ok: false, sin lanzar", async () => {
    getRitualDeCierre.mockResolvedValueOnce({ tipo: "completo" });
    expect(await cargarRitualDeCierre()).toEqual({ ok: true, ritual: { tipo: "completo" } });
    getRitualDeCierre.mockResolvedValueOnce(null);
    expect(await cargarRitualDeCierre()).toEqual({ ok: false });
    getRitualDeCierre.mockRejectedValueOnce(new Error("sin red"));
    expect(await cargarRitualDeCierre()).toEqual({ ok: false });
    requireUser.mockRejectedValueOnce(new Error("sin sesión"));
    getRitualDeCierre.mockClear();
    expect(await cargarRitualDeCierre()).toEqual({ ok: false });
    expect(getRitualDeCierre).not.toHaveBeenCalled();
  });

  it("«Listo» anota que se terminó, sin nada del contenido", async () => {
    await terminarRitualDeCierre();
    expect(programarEventoDeSesion.mock.calls).toEqual([[{ kind: "cierre_terminado" }]]);
  });
});

describe("la hoja", () => {
  const fila = leer("src/app/(mobile)/m/components/v2/cierre-del-mes-v2.tsx");
  const hoja = leer("src/app/(mobile)/m/components/v2/cierre-del-mes-hoja-v2.tsx");

  it("solo usa clases del kit v2", () => {
    for (const src of [fila, hoja]) {
      expect(src).not.toMatch(/className="(?!mkv?-)/);
      expect(src).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
    }
  });

  it("se importa aparte y lee el ritual recién al abrirse", () => {
    expect(fila).toContain('() => import("./cierre-del-mes-hoja-v2")');
    expect(fila).not.toMatch(/cierre-del-mes-(datos|acciones)/);
    expect(hoja).toMatch(/if \(!abierta\) return;[\s\S]{0,120}cargarRitualDeCierre\(\)/);
  });
});
