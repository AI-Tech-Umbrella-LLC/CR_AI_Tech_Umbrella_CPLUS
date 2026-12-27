/**
 * La barra inferior de `/m` (shell v2, pista M): qué se pinta y cuál queda activo.
 *
 * El componente solo pinta esta lista; lo que puede romperse —un núcleo que marca mal, un enlace
 * que apunta a la web en vez de a `/m`, una barra en el muro de plan— se prueba acá.
 */
import { afterEach, describe, it, expect, vi } from "vitest";

import { itemsDeBarraMovil } from "@/app/(mobile)/m/lib/barra-inferior-movil";
import { NUCLEOS } from "@/lib/constants/nav-v2";
import { mShellV2Enabled } from "@/lib/flags";
import { BANDERAS_UI, cabeceraBanderas } from "@/lib/qa/banderas";

const activo = (ruta: string, search?: string) =>
  itemsDeBarraMovil(ruta, search ?? null).find((i) => i.activo)?.id ?? null;

describe("los cinco núcleos", () => {
  it("salen los cinco, en el orden del modelo, con su ruta MÓVIL", () => {
    const items = itemsDeBarraMovil("/m");
    expect(items.map((i) => i.id)).toEqual(["hoy", "flujo", "planes", "patrimonio", "asesor"]);
    expect(items.map((i) => i.etiqueta)).toEqual(NUCLEOS.map((n) => n.name));
    for (const it of items) {
      expect(it.hrefM === "/m" || it.hrefM.startsWith("/m/"), `${it.id} → ${it.hrefM}`).toBe(true);
    }
  });

  it("cada etiqueta cabe en su quinto de barra: una palabra, sin espacios", () => {
    for (const it of itemsDeBarraMovil("/m")) expect(it.etiqueta).toMatch(/^\S{2,10}$/);
  });
});

describe("el núcleo activo lo decide la ruta", () => {
  it.each([
    ["/m", "hoy"],
    ["/m/mis-acciones", "hoy"],
    ["/m/mi-base-financiera", "flujo"],
    ["/m/gastos", "flujo"],
    // El detalle de un sobre es una página hija de Gastos: sigue siendo Flujo.
    ["/m/gastos/sobre/abc-123", "flujo"],
    ["/m/ingresos", "flujo"],
    ["/m/transacciones", "flujo"],
    ["/m/metas", "planes"],
    ["/m/deudas", "planes"],
    ["/m/patrimonio", "patrimonio"],
    ["/m/inversiones", "patrimonio"],
    ["/m/proteccion", "patrimonio"],
    ["/m/libertad", "patrimonio"],
    ["/m/indicadores", "hoy"],
  ])("%s → %s", (ruta, nucleo) => {
    expect(activo(ruta)).toBe(nucleo);
  });

  it("la pestaña por parámetro no cambia de núcleo", () => {
    expect(activo("/m/mis-acciones", "tab=progreso")).toBe("hoy");
  });

  it("nunca hay dos activos", () => {
    for (const ruta of ["/m", "/m/gastos", "/m/deudas", "/m/patrimonio", "/m/perfil"]) {
      expect(itemsDeBarraMovil(ruta).filter((i) => i.activo).length).toBeLessThanOrEqual(1);
    }
  });

  it("fuera de los núcleos la barra sigue ahí, sin ninguno marcado", () => {
    // Una hija de una ruta sin núcleo tampoco es «Hoy»: `/m` no es madre de nadie.
    for (const ruta of ["/m/perfil", "/m/configurar", "/m/no-existe", "/m/perfil/plan"]) {
      expect(itemsDeBarraMovil(ruta)).toHaveLength(5);
      expect(activo(ruta)).toBeNull();
    }
  });

  it("en el muro de plan no hay barra: desde ahí no se navega", () => {
    expect(itemsDeBarraMovil("/m/sin-plan")).toEqual([]);
    expect(itemsDeBarraMovil("/m/sin-plan?origen=x")).toEqual([]);
  });
});

describe("la bandera", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("es estricta a «1»: vacía, «0» o «true» no encienden nada", () => {
    for (const valor of ["", "0", "true", "si"]) {
      vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", valor);
      expect(mShellV2Enabled(), `«${valor}»`).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
    expect(mShellV2Enabled()).toBe(true);
  });

  it("no se enciende con la de la navegación web", () => {
    vi.stubEnv("NEXT_PUBLIC_NAV_V2", "1");
    vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "");
    expect(mShellV2Enabled()).toBe(false);
  });

  it("viaja en el manifiesto de capturas: cambia lo que se ve", () => {
    expect(BANDERAS_UI).toContain("NEXT_PUBLIC_M_SHELL_V2");
    expect(cabeceraBanderas({ NEXT_PUBLIC_M_SHELL_V2: "1" })).toBe("M_SHELL_V2=1");
  });
});

describe("insignias de los núcleos (doc 22, PR 2)", () => {
  it("lo que se ve y lo que se oye", async () => {
    const { insigniaDe } = await import("../../src/app/(mobile)/m/lib/barra-inferior-movil");
    expect(insigniaDe("acciones", 3)).toEqual({ visible: "3", texto: "3 acciones pendientes" });
    expect(insigniaDe("acciones", 1)).toEqual({ visible: "1", texto: "1 acción pendiente" });
    expect(insigniaDe("porRevisar", 12)).toEqual({
      visible: "9+",
      texto: "12 movimientos por revisar",
    });
    expect(insigniaDe("metasRiesgo", 2)?.texto).toBe("2 metas necesitan más aporte");
  });

  it("sin nada que contar, no hay insignia", async () => {
    const { insigniaDe } = await import("../../src/app/(mobile)/m/lib/barra-inferior-movil");
    expect(insigniaDe("acciones", 0)).toBeNull();
    expect(insigniaDe("acciones", null)).toBeNull();
    expect(insigniaDe(undefined, 4)).toBeNull();
    expect(insigniaDe("otra", 4)).toBeNull();
  });

  it("los tres núcleos con insignia la piden por su clave de nav-v2", async () => {
    const { NUCLEOS } = await import("../../src/lib/constants/nav-v2");
    const claves = Object.fromEntries(NUCLEOS.map((n) => [n.id, n.badgeKey ?? null]));
    expect(claves).toEqual({
      hoy: "acciones",
      flujo: "porRevisar",
      planes: "metasRiesgo",
      patrimonio: null,
      asesor: null,
    });
  });

  it("la barra pide las insignias después de pintar y con un minuto de memoria", async () => {
    const { readFileSync } = await import("node:fs");
    const barra = readFileSync("src/app/(mobile)/m/components/barra-inferior-movil.tsx", "utf8");
    expect(barra).toMatch(/const VIGENCIA_DE_INSIGNIAS_MS = 60_000;/);
    expect(barra).toMatch(/useEffect\(\(\) => \{[\s\S]*contarInsignias\(\)/);
    // El número exacto lo oye el lector; lo visible va oculto para él.
    expect(barra).toMatch(/className="ms2-insignia" aria-hidden="true"/);
    expect(barra).toMatch(/className="ms2-oculto">, \{insignia\.texto\}/);
  });
});
