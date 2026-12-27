/**
 * Las cápsulas van detrás de `NEXT_PUBLIC_CAPSULAS`. Apagada, ninguna pantalla importa su código ni
 * pregunta nada. Encendida, la historia sale de `product_events` y, si no se puede leer, no se
 * ofrece ninguna.
 */
import { readFileSync } from "node:fs";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cargas: 0,
  consultas: 0,
  usuario: { id: "u1" } as { id: string } | null,
  filas: [] as { name: string; props: unknown; local_day: string }[],
  error: null as { message: string } | null,
  evento: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => h.usuario,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    h.consultas++;
    const q = {
      from: () => q,
      select: () => q,
      eq: () => q,
      in: async () => ({ data: h.error ? null : h.filas, error: h.error }),
    };
    return q;
  },
}));
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => "2026-12-15" }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/product-events", () => ({ programarEventoDeSesion: h.evento }));
vi.mock("@/app/(mobile)/m/components/v2/capsula-entrada-v2", async (original) => {
  h.cargas++;
  return original<object>();
});
// `next/dynamic` no espera al trozo en `renderToStaticMarkup`: acá el chip entra directo.
vi.mock("@/app/(mobile)/m/components/v2/capsula-perezosa", async () => ({
  CapsulaPerezosa: (await import("@/app/(mobile)/m/components/v2/capsula-v2")).CapsulaV2,
}));
vi.mock("@/app/(mobile)/m/lib/planes-fondos-datos", () => ({
  getPlanesFondosV2: async () => ({
    moneda: "CRC",
    hoyISO: "2026-12-15",
    nombresDeFondos: [],
    anuales: [{ nombre: "Marchamo", aporteMensual: 25_000, moneda: "CRC" }],
    vm: {
      ojo: "1 fondo",
      cubre: "1,3",
      cubreMeses: 1.3,
      veredicto: { texto: "Objetivo: 6 meses", tono: "info" },
      meses: null,
      fondos: [],
      comoSeCalcula: "",
      vacio: null,
    },
  }),
}));
vi.mock("@/app/(mobile)/m/lib/inicial-v2", () => ({ inicialDeLaCuenta: async () => "A" }));
vi.mock("@/app/(mobile)/m/components/home-add-launcher", () => ({ HomeAddLauncher: () => null }));
vi.mock("@/app/(mobile)/m/components/v2/mis-gastos-del-ano-v2", () => ({
  MisGastosDelAnoV2: () => null,
}));
vi.mock("@/app/(mobile)/m/components/v2/vistas-nav-v2", () => ({ VistasNavV2: () => null }));

import Fondos from "@/app/(mobile)/m/(app)/fondos/page";
import { anotarCapsula } from "@/app/(mobile)/m/lib/capsulas-acciones";

const M = "src/app/(mobile)/m";
const leer = (p: string) => readFileSync(p, "utf8");
const fondos = async () => renderToStaticMarkup((await Fondos()) as ReactElement);

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
  Object.assign(h, { consultas: 0, usuario: { id: "u1" }, filas: [], error: null });
  h.evento.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("apagada", () => {
  // Va primero: comprueba que el módulo ni siquiera se importó.
  it.each(["", "0", "true", " 1"])(
    "con «%s», ni el chip, ni su módulo, ni una consulta",
    async (v) => {
      vi.stubEnv("NEXT_PUBLIC_CAPSULAS", v);
      expect(await fondos()).not.toContain("data-capsula");
      expect(h).toMatchObject({ cargas: 0, consultas: 0 });
      await anotarCapsula("deuda_cara", "abrir");
      expect(h.evento).not.toHaveBeenCalled();
    },
  );

  it("la pantalla es la misma que con la bandera encendida, menos el chip", async () => {
    vi.stubEnv("NEXT_PUBLIC_CAPSULAS", "");
    const apagada = await fondos();
    vi.stubEnv("NEXT_PUBLIC_CAPSULAS", "1");
    const encendida = await fondos();
    expect(encendida).not.toBe(apagada);
    expect(encendida.replace(/<div[^>]*data-capsula.*?<\/div>/s, "")).toBe(apagada);
  });

  it.each([
    "(app)/fondos",
    "(app)/gastos",
    "(app)/mis-acciones",
    "(app)/deudas",
    "(app)/inversiones",
    "(app)/libertad",
    "(app)/ingresos",
    "(app)/transacciones",
    "mi-perfil-financiero",
  ])("%s compara la variable literal y no la importa de entrada", (ruta) => {
    const pagina = leer(`${M}/${ruta}/page.tsx`);
    expect(pagina).toMatch(/process\.env\.NEXT_PUBLIC_CAPSULAS === "1"[\s\S]{0,90}await import\(/);
    expect(pagina).not.toMatch(/^import [^;]*capsula/m);
    expect(pagina).toContain("capsula={capsula}");
  });
});

describe("encendida", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_CAPSULAS", "1"));

  it("ofrece un chip cerrado que se puede descartar; no abre nada sola", async () => {
    const html = await fondos();
    expect(html).toContain('data-capsula="primer_fondo_anual"');
    expect(html).toContain("¿Por qué apartar cada mes?");
    expect(html).toContain('aria-label="Descartar «¿Por qué apartar cada mes?»"');
    expect(html).not.toContain("mk-on");
  });

  it("respeta lo que la persona ya hizo", async () => {
    h.filas = [
      { name: "capsula_vista", props: { capsula: "deuda_cara" }, local_day: "2026-12-15" },
    ];
    expect(await fondos()).not.toContain("data-capsula");
    h.filas = [
      {
        name: "capsula_respondida",
        props: { capsula: "primer_fondo_anual", respuesta: "descartar" },
        local_day: "2026-12-01",
      },
    ];
    expect(await fondos()).toContain('data-capsula="fondo_de_emergencia"');
  });

  it("sin sesión, o si no se pudo leer qué vio, no ofrece ninguna", async () => {
    h.error = { message: "sin red" };
    expect(await fondos()).not.toContain("data-capsula");
    Object.assign(h, { error: null, usuario: null });
    expect(await fondos()).not.toContain("data-capsula");
  });

  it("anota solo el nombre de la cápsula, y nada que no esté en el catálogo", async () => {
    await anotarCapsula("deuda_cara", "vista");
    await anotarCapsula("deuda_cara", "descartar");
    await anotarCapsula("texto libre" as never, "vista");
    await anotarCapsula("deuda_cara", "otra cosa" as never);
    expect(h.evento.mock.calls).toEqual([
      [{ kind: "capsula_vista", capsula: "deuda_cara" }],
      [{ kind: "capsula_respondida", capsula: "deuda_cara", respuesta: "descartar" }],
    ]);
  });
});

describe("el chip y su hoja", () => {
  const chip = leer(`${M}/components/v2/capsula-v2.tsx`);

  it("solo usa clases del kit v2, y va en su propio trozo de JS", () => {
    expect(chip).not.toMatch(/className="(?!mkv?-|sr-only")/);
    expect(leer(`${M}/components/v2/capsula-perezosa.tsx`)).toContain('import("./capsula-v2")');
  });

  it("el catálogo no viaja al navegador", () => {
    expect(chip).not.toContain("capsulas/catalogo");
    expect(chip).toMatch(/import type \{ CapsulaALaVista \}/);
  });
});
