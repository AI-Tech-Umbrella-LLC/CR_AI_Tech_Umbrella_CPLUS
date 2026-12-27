/**
 * El esqueleto de `/m`, RENDERIZADO con la bandera del shell v2 encendida y apagada.
 *
 * El defecto que fija: el único `loading.tsx` de las pantallas con sesión pintaba siempre la
 * cabecera anterior (chat, campana y menú). Con el shell v2 encendido, cada cambio de núcleo hacía
 * aparecer y desaparecer la campana, y la barra de abajo se ensanchaba porque faltaba el «+».
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

let ruta = "/m";
let busqueda = "";
vi.mock("next/navigation", () => ({
  usePathname: () => ruta,
  useSearchParams: () => new URLSearchParams(busqueda),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));
// Lo que se mide es si la cabecera trae campana y menú; su contenido llama a acciones del servidor.
vi.mock("@/app/(mobile)/m/components/mobile-menu", () => ({
  MobileMenu: () => <i data-campana-y-menu />,
}));

const { default: MobileAppLoading } = await import("@/app/(mobile)/m/(app)/loading");
const { EsqueletoAnterior } = await import("@/app/(mobile)/m/components/esqueleto-anterior");
const { ADMINISTRAR_CON_MAS, formaDelEsqueleto } =
  await import("@/app/(mobile)/m/lib/esqueleto-segun-ruta");

function pintar(bandera: "1" | "0", url: string): string {
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", bandera);
  [ruta = "/m", busqueda = ""] = url.split("?");
  return renderToStaticMarkup(<MobileAppLoading />);
}

afterEach(() => vi.unstubAllEnvs());

const CAMPANA = "data-campana-y-menu";
const CHAT = 'href="/m/asistente"';
const HUECO = "data-hueco-del-fab";

const V2 = [
  "/m",
  "/m/mis-acciones",
  "/m/mis-acciones?tab=progreso",
  "/m/indicadores",
  "/m/mi-base-financiera",
  "/m/ingresos",
  "/m/gastos",
  "/m/gastos/sobre/abc",
  "/m/transacciones?mes=2026-11",
  "/m/recurrentes",
  "/m/metas",
  "/m/deudas",
  "/m/fondos",
  "/m/patrimonio",
  "/m/inversiones",
  "/m/proteccion",
  "/m/libertad",
  "/m/asesor",
  "/m/perfil",
];

describe("esqueleto con el shell v2 encendido", () => {
  it.each(V2)("%s: sin chat, campana ni menú, y con el lugar del «+» guardado", (url) => {
    const html = pintar("1", url);
    expect(html).toContain("data-esqueleto-v2");
    expect(html).not.toContain(CAMPANA);
    expect(html).not.toContain(CHAT);
    expect(html).not.toContain("m-topbar");
    expect(html).toContain(HUECO);
  });

  it("no adivina: el único texto es «Cargando», para el lector de pantalla", () => {
    const textos = pintar("1", "/m/gastos")
      .replace(/<[^>]*>/g, "|")
      .replace(/&nbsp;|\u00a0/g, "")
      .split("|")
      .filter((t) => t.trim());
    expect(textos).toEqual(["Cargando"]);
  });

  it("no se hace pasar por la pantalla ya cargada", () => {
    expect(pintar("1", "/m")).not.toContain("data-pantalla-v2");
  });

  it("el hueco del «+» mide como el botón, y no se ve, no se lee ni se toca", () => {
    const hueco = /<span[^>]*data-hueco-del-fab[^>]*><\/span>/.exec(pintar("1", "/m"))?.[0] ?? "";
    expect(hueco).toContain('class="m-fab"');
    expect(hueco).toContain("visibility:hidden");
    expect(hueco).toContain('aria-hidden="true"');
  });

  it("las pantallas que conservan la cabecera anterior la reservan entera", () => {
    for (const url of [
      "/m/configurar",
      "/m/configurar/control",
      "/m/perfil/plan",
      "/m/perfil?administrar=1",
    ]) {
      const html = pintar("1", url);
      expect(html, url).toContain(CAMPANA);
      expect(html, url).not.toContain("data-esqueleto-v2");
      expect(html, url).not.toContain(HUECO);
    }
    const gastos = pintar("1", "/m/gastos?administrar=1");
    expect(gastos).toContain(CAMPANA);
    expect(gastos).toContain(HUECO);
  });
});

describe("esqueleto con el shell v2 apagado", () => {
  it.each([...V2, "/m/configurar", "/m/gastos?administrar=1"])("%s: el de siempre", (url) => {
    const html = pintar("0", url);
    expect(html).toBe(renderToStaticMarkup(<EsqueletoAnterior />));
    expect(html).toContain(CAMPANA);
    expect(html).toContain(CHAT);
    expect(html).not.toContain(HUECO);
  });
});

/** Las listas contra las páginas de verdad: una pantalla nueva no puede quedar mal clasificada. */
describe("las listas dicen lo que hacen las páginas de (app)", () => {
  const APP = "src/app/(mobile)/m/(app)";
  const paginas = readdirSync(APP, { recursive: true, encoding: "utf8" })
    .filter((f) => path.basename(f) === "page.tsx")
    .map((f) => ({
      url: `/m/${path.dirname(f)}`.replace(/\/\.$/, "").replace(/\[\w+\]/g, "x"),
      carpeta: path.join(APP, path.dirname(f)),
      codigo: readFileSync(path.join(APP, f), "utf8"),
    }));

  it("encuentra las páginas", () => expect(paginas.length).toBeGreaterThan(18));

  it("una página que solo tiene la cabecera anterior la reserva", () => {
    for (const p of paginas) {
      const soloAnterior = p.codigo.includes("<MobileHeader") && !/mShellV2Enabled/.test(p.codigo);
      expect(formaDelEsqueleto(p.url, null).cabecera, p.url).toBe(soloAnterior ? "anterior" : "v2");
    }
  });

  it("con «administrar», el lugar del «+» se guarda donde la pantalla anterior lo monta", () => {
    for (const p of paginas.filter((x) => /\badministrar\b/.test(x.codigo))) {
      const monta = readdirSync(p.carpeta)
        .filter((f) => f.endsWith(".tsx"))
        .some((f) => /<Fab\b/.test(readFileSync(path.join(p.carpeta, f), "utf8")));
      expect(ADMINISTRAR_CON_MAS.includes(p.url), p.url).toBe(monta);
    }
  });

  it("sigue habiendo un solo `loading.tsx`: dos anidados se verían uno detrás del otro", () => {
    for (const p of paginas.filter((x) => x.carpeta !== path.join(APP)))
      expect(existsSync(path.join(p.carpeta, "loading.tsx")), p.url).toBe(false);
  });
});
