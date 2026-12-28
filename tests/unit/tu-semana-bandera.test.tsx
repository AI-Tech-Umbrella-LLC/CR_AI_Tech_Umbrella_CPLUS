/**
 * «Tu semana» (H-06) detrás de `NEXT_PUBLIC_TU_SEMANA`: apagada, Flujo · Resumen escribe el mismo
 * HTML de siempre, no se importa nada de la hoja y la API responde 404 sin leer la sesión.
 */
import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  sesion: 0,
  datos: 0,
  fila: 0,
  cerrado: false,
  usuario: { id: "u1" } as { id: string } | null,
}));

vi.mock("@/modules/financial-base/services/materializar-mes", () => ({
  materializarMes: async () => true,
}));
vi.mock("@/modules/financial-base/services/liquidity-service", () => ({
  getLiquidityBalance: async () => ({ balance: 1_000, currency: "CRC", hasOpening: true }),
}));
vi.mock("../../src/app/(mobile)/m/lib/flujo-resumen-datos", async () => {
  const { flujoResumenV2, selectorDeMes } =
    await import("../../src/app/(mobile)/m/lib/flujo-resumen-v2");
  return {
    getFlujoResumenV2: async () => ({
      moneda: "CRC",
      selector: selectorDeMes("2026-12", "2026-12", "/m/mi-base-financiera"),
      vm: flujoResumenV2(
        {
          mes: h.cerrado ? "2026-11" : "2026-12",
          enCurso: !h.cerrado,
          ingresoReal: 900_000,
          ingresoEsperado: 1_000_000,
          gasto: 400_000,
          presupuestoGasto: 800_000,
          hoy: 23,
          diasDelMes: 31,
          historia: [],
          compromisos: [],
          fechas: new Map(),
        },
        String,
      ),
    }),
  };
});
vi.mock("../../src/app/(mobile)/m/components/home-add-launcher", () => ({
  HomeAddLauncher: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/v2/ajustar-liquidez-v2", () => ({
  AjustarLiquidezV2: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/v2/selector-de-mes-v2", () => ({
  SelectorDeMesV2: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/v2/vistas-nav-v2", () => ({
  VistasNavV2: () => null,
}));
vi.mock("../../src/app/(mobile)/m/(app)/mi-base-financiera/liquidity-manager", () => ({
  LiquidityManager: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: () => null }));
vi.mock("../../src/app/(mobile)/m/components/v2/tu-semana-v2", async (original) => {
  h.fila++;
  return original<object>();
});
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => "2026-12-23" }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => {
    h.sesion++;
    return h.usuario;
  },
}));
vi.mock("@/lib/auth/feature-gate", () => ({ assertPlanActivo: async () => {} }));
vi.mock("@/app/(mobile)/m/lib/tu-semana-datos", () => ({
  getTuSemanaV2: async () => {
    h.datos++;
    return { nueva: null };
  },
}));

const M = "src/app/(mobile)/m";
const leer = (ruta: string) => readFileSync(ruta, "utf8");

async function pantalla(): Promise<string> {
  const { default: Pagina } =
    await import("../../src/app/(mobile)/m/(app)/mi-base-financiera/page");
  return renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve({}) }));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
  Object.assign(h, { sesion: 0, datos: 0, cerrado: false, usuario: { id: "u1" } });
});
afterEach(() => vi.unstubAllEnvs());

describe("la bandera apagada", () => {
  // Va primero: comprueba que el módulo de la fila ni siquiera se importó.
  it.each(["", "0", "true", " 1"])("con «%s», ni la fila ni su módulo", async (valor) => {
    vi.stubEnv("NEXT_PUBLIC_TU_SEMANA", valor);
    const html = await pantalla();
    expect(html).toContain("Balance del mes a hoy");
    expect(html).not.toContain("semana");
    expect(h.fila).toBe(0);
  });

  it("la pantalla es la misma que con la bandera encendida, menos la fila", async () => {
    vi.stubEnv("NEXT_PUBLIC_TU_SEMANA", "");
    const apagada = await pantalla();
    vi.stubEnv("NEXT_PUBLIC_TU_SEMANA", "1");
    const encendida = await pantalla();
    expect(encendida.replace(/<button[^>]*data-tu-semana.*?<\/button>/s, "")).toBe(apagada);
  });

  it("la API responde 404 sin mirar la sesión ni los datos", async () => {
    vi.stubEnv("NEXT_PUBLIC_TU_SEMANA", "");
    const { GET } = await import("@/app/api/tu-semana/route");
    expect((await GET()).status).toBe(404);
    expect(h).toMatchObject({ sesion: 0, datos: 0 });
  });

  it("nada la importa de entrada: la página trae la fila, y la fila la hoja, con import dinámico", () => {
    const pagina = leer(`${M}/(app)/mi-base-financiera/page.tsx`);
    const fila = leer(`${M}/components/v2/tu-semana-v2.tsx`);
    expect(pagina).not.toMatch(/^import [^;]*tu-semana/m);
    expect(fila).not.toMatch(/^import [^;]*tu-semana/m);
    expect(leer(`${M}/components/v2/flujo-resumen-v2.tsx`)).not.toContain("tu-semana");
    // Producción no la enciende sola.
    expect(leer("src/lib/banderas-de-produccion.ts")).not.toContain("TU_SEMANA");
  });
});

describe("la bandera encendida", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_TU_SEMANA", "1"));

  it("muestra la fila con la semana pasada, y no pide los datos hasta abrirla", async () => {
    const html = await pantalla();
    expect(html).toContain("Cómo te fue del 14 al 20 de diciembre");
    expect(h.datos).toBe(0);
  });

  it("mirando un mes cerrado no hay fila", async () => {
    h.cerrado = true;
    expect(await pantalla()).not.toContain("Tu semana");
  });

  it("la API pide sesión y no se guarda en ningún caché", async () => {
    const { GET } = await import("@/app/api/tu-semana/route");
    const bien = await GET();
    expect(bien.status).toBe(200);
    expect(bien.headers.get("Cache-Control")).toBe("private, no-store");
    h.usuario = null;
    expect((await GET()).status).toBe(401);
    expect(h.datos).toBe(1);
  });
});

describe("la hoja", () => {
  const hoja = leer(`${M}/components/v2/tu-semana-hoja-v2.tsx`);
  const fila = leer(`${M}/components/v2/tu-semana-v2.tsx`);

  it("solo usa clases del mockup y ninguna escritura", () => {
    for (const src of [hoja, fila]) {
      expect(src).not.toMatch(/className="(?!mk[sv]?-)/);
      expect(src).not.toMatch(/className=\{[^}]*"(?!mk[sv]?-)[a-z]/);
      expect(src).not.toMatch(/Action\(/);
    }
  });

  it("los datos son de solo lectura y con la sesión de la persona", () => {
    const datos = leer(`${M}/lib/tu-semana-datos.ts`);
    expect(datos).toContain('import "server-only"');
    expect(datos).not.toMatch(/service-role|createServiceRole|\.insert\(|\.update\(|\.upsert\(/);
  });
});
