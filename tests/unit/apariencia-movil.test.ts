/**
 * La apariencia de `/m`: quién escribe `data-theme` y cuándo. El recorrido en un navegador está en
 * `tests/a11y/barra-inferior-movil-apariencia.spec.ts`; acá, la regla y que haya un solo oyente.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Modulo = typeof import("@/app/(mobile)/m/lib/apariencia");

let guardado: Record<string, string>;
let bloqueado: boolean;
let oscuro: boolean;
let temas: string[];
let telefono: EventTarget;
let pagina: EventTarget & { visibilityState: string };
let m: Modulo;

beforeEach(async () => {
  guardado = {};
  bloqueado = false;
  oscuro = false;
  temas = ["light"];
  telefono = new EventTarget();
  const media = Object.defineProperty(telefono, "matches", { get: () => oscuro });
  pagina = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    documentElement: {
      getAttribute: () => temas.at(-1),
      setAttribute: (_: string, v: string) => temas.push(v),
    },
  });
  vi.stubGlobal("window", { matchMedia: () => media });
  vi.stubGlobal("document", pagina);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => {
      if (bloqueado) throw new Error("bloqueado");
      return guardado[k] ?? null;
    },
    setItem: (k: string, v: string) => {
      if (bloqueado) throw new Error("bloqueado");
      guardado[k] = v;
    },
  });
  vi.resetModules();
  m = await import("@/app/(mobile)/m/lib/apariencia");
});

afterEach(() => vi.unstubAllGlobals());

const cambiaElTelefono = (aOscuro: boolean) => {
  oscuro = aOscuro;
  telefono.dispatchEvent(new Event("change"));
};
const visibilidad = (estado: "visible" | "hidden") => {
  pagina.visibilityState = estado;
  pagina.dispatchEvent(new Event("visibilitychange"));
};

describe("seguirAlTelefono", () => {
  it("con «Sistema», o sin haber elegido, sigue al teléfono hasta que se desmonta", () => {
    const dejar = m.seguirAlTelefono();
    expect(temas, "ya estaba al día: no escribe").toEqual(["light"]);
    cambiaElTelefono(true);
    expect(temas).toEqual(["light", "dark"]);
    dejar();
    cambiaElTelefono(false);
    expect(temas).toEqual(["light", "dark"]);
  });

  it("relee la preferencia en cada aviso: una elección fija no se pisa", () => {
    m.seguirAlTelefono();
    m.elegirApariencia("light");
    cambiaElTelefono(true);
    visibilidad("hidden");
    visibilidad("visible");
    expect(temas).toEqual(["light"]);
  });

  it("con la página oculta no cambia, y al volver se pone al día", () => {
    m.seguirAlTelefono();
    visibilidad("hidden");
    cambiaElTelefono(true);
    expect(temas).toEqual(["light"]);
    visibilidad("visible");
    expect(temas).toEqual(["light", "dark"]);
  });

  it("sin almacenamiento, lo elegido vale para la sesión y tampoco se pisa", () => {
    bloqueado = true;
    m.seguirAlTelefono();
    m.elegirApariencia("dark");
    expect(m.leerApariencia()).toBe("dark");
    cambiaElTelefono(true);
    cambiaElTelefono(false);
    expect(temas).toEqual(["light", "dark"]);
  });
});

describe("el cableado", () => {
  const raiz = "src/app/(mobile)/m";
  const fuentes = readdirSync(raiz, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => ({ f, texto: readFileSync(path.join(raiz, f), "utf8") }));

  it("hay un solo oyente del modo del teléfono, montado una vez en el layout de /m", () => {
    const oyen = fuentes.filter(({ texto }) =>
      /matchMedia\([^)]*OSCURO|matchMedia\([^)]*color-scheme/.test(texto),
    );
    expect(oyen.map(({ f }) => f)).toEqual([path.join("lib", "apariencia.ts")]);
    const layout = readFileSync(`${raiz}/layout.tsx`, "utf8");
    expect(layout.match(/<AparienciaDelTelefono \/>/g)).toHaveLength(1);
  });

  it("el selector solo lee: en el servidor no supone ninguna opción", () => {
    const hook = readFileSync(`${raiz}/components/use-theme-mode.ts`, "utf8");
    expect(hook).toContain("() => null");
    expect(hook).not.toMatch(/data-theme|matchMedia|useEffect/);
  });
});
