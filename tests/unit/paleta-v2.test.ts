/**
 * La paleta «Buscar o ir a…» del shell v2 (Experience 2.0, M6 · paso 16 · PR 1, doc 22).
 *
 * Qué se vigila:
 * - que cada destino exista: una ruta de `/m` con su `page.tsx` (una paleta que lleva a un 404 es
 *   peor que no tenerla), nunca una ruta web vieja, y sin ids repetidos;
 * - que estén todos los núcleos y sus vistas de `nav-v2.ts` (la paleta no se escribe a mano);
 * - que lo que pide Crecimiento lleve candado y siga a la vista;
 * - la búsqueda en los movimientos y el pedido de la hoja de registrar.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { filtrar } from "../../src/lib/command-palette/filter";
import {
  RUTA_ATAJOS,
  RUTA_REGISTRAR,
  construirItemsV2,
  itemBuscarMovimientos,
} from "../../src/lib/command-palette/items-v2";
import { NUCLEOS } from "../../src/lib/constants/nav-v2";

const RAIZ_M = path.resolve(__dirname, "../../src/app/(mobile)/m");

/** Si una ruta de `/m` tiene pantalla: `/m/gastos` → `(app)/gastos/page.tsx` o `gastos/page.tsx`. */
function tienePantalla(ruta: string): boolean {
  const limpia = ruta.split(/[?#]/)[0]!.replace(/^\/m\/?/, "");
  return [
    path.join(RAIZ_M, "(app)", limpia, "page.tsx"),
    path.join(RAIZ_M, limpia, "page.tsx"),
  ].some((f) => existsSync(f));
}

describe("los destinos de la paleta", () => {
  const items = construirItemsV2(true);

  it("cada destino es una pantalla de /m que existe (o la hoja de registrar o la de atajos)", () => {
    const rotos = items
      .filter((i) => i.ruta !== RUTA_REGISTRAR && i.ruta !== RUTA_ATAJOS)
      .filter((i) => !i.ruta.startsWith("/m") || !tienePantalla(i.ruta))
      .map((i) => `${i.id} → ${i.ruta}`);
    expect(rotos).toEqual([]);
  });

  it("sin ids repetidos", () => {
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("están los cinco núcleos y cada vista con pantalla propia", () => {
    const grupos = new Set(items.map((i) => i.grupo));
    for (const n of NUCLEOS) expect(grupos, n.name).toContain(n.name);
    for (const n of NUCLEOS)
      for (const t of n.tabs) {
        if (!t.hrefM || (t.hrefM.includes("#") && t.id !== "fondos")) continue;
        expect(
          items.some((i) => i.id === `${n.id}-${t.id}`),
          `${n.name} · ${t.name}`,
        ).toBe(true);
      }
  });

  it("Fondos y el Asesor van a sus pantallas propias del shell v2", () => {
    expect(items.find((i) => i.id === "planes-fondos")?.ruta).toBe("/m/fondos");
    expect(items.find((i) => i.id === "asesor-chat")?.ruta).toBe("/m/asesor");
  });

  it("sin Crecimiento, Patrimonio y sus altas llevan candado y siguen a la vista", () => {
    const sin = construirItemsV2(false);
    const bloqueadas = sin.filter((i) => i.bloqueada).map((i) => i.id);
    expect(bloqueadas).toEqual(
      expect.arrayContaining([
        "patrimonio-resumen",
        "patrimonio-inversiones",
        "patrimonio-proteccion",
        "administrar-inversiones",
        "administrar-polizas",
      ]),
    );
    expect(sin.length).toBe(items.length);
    expect(items.some((i) => i.bloqueada)).toBe(false);
  });

  it("se encuentra por sinónimos: «seguro» lleva a Protección, «sueldo» a Ingresos", () => {
    expect(filtrar(items, "seguro").map((i) => i.id)).toContain("patrimonio-proteccion");
    expect(filtrar(items, "sueldo").map((i) => i.id)).toContain("flujo-ingresos");
    expect(filtrar(items, "importar").map((i) => i.id)).toContain("administrar-movimientos");
  });
});

describe("buscar en los movimientos", () => {
  it("desde dos letras, con la consulta escapada en la URL", () => {
    expect(itemBuscarMovimientos("a")).toBeNull();
    expect(itemBuscarMovimientos("  café & pan ")?.ruta).toBe(
      "/m/transacciones?q=caf%C3%A9%20%26%20pan",
    );
  });
});

describe("pedir la hoja de registrar", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("si un «+» la atiende, no navega; si nadie la atiende, va a Transacciones", async () => {
    const { pedirRegistrar } =
      await import("../../src/app/(mobile)/m/components/sistema/paleta-v2");
    const oyentes: Array<(e: Event) => void> = [];
    vi.stubGlobal("window", {
      addEventListener: (_n: string, f: (e: Event) => void) => oyentes.push(f),
      dispatchEvent: (e: Event) => {
        oyentes.forEach((f) => f(e));
        return !e.defaultPrevented;
      },
    });
    const irA = vi.fn();
    pedirRegistrar(irA);
    expect(irA).toHaveBeenCalledWith("/m/transacciones?registrar=1");

    irA.mockClear();
    window.addEventListener("x", (e: Event) => e.preventDefault());
    pedirRegistrar(irA);
    expect(irA).not.toHaveBeenCalled();
  });
});
