/**
 * Las vibraciones de la app (`src/lib/capacitor/haptica.ts`), con el puente nativo simulado. Lo que
 * hay que demostrar: qué le pide al plugin cada una; que en la web y en un binario sin el plugin no
 * se llama a nada; y que un plugin que lanza o rechaza no rompe a quien la pidió.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { vibrar } from "../../src/lib/capacitor/haptica";

function crearPlugin() {
  return {
    impact: vi.fn(async (_o: unknown) => {}),
    notification: vi.fn(async (_o: unknown) => {}),
    selectionStart: vi.fn(async () => {}),
    selectionChanged: vi.fn(async () => {}),
    selectionEnd: vi.fn(async () => {}),
  };
}

function instalar(
  plugin: unknown,
  { nativa = true, disponible = true }: { nativa?: boolean; disponible?: boolean } = {},
) {
  vi.stubGlobal("window", {
    Capacitor: {
      isNativePlatform: () => nativa,
      isPluginAvailable: (n: string) => n === "Haptics" && disponible,
      Plugins: plugin ? { Haptics: plugin } : {},
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("qué se siente", () => {
  it("«seleccion» es el tic de un selector: empezar, cambiar y terminar, en ese orden", async () => {
    const plugin = crearPlugin();
    instalar(plugin);
    const orden: string[] = [];
    plugin.selectionStart.mockImplementation(async () => void orden.push("start"));
    plugin.selectionChanged.mockImplementation(async () => void orden.push("changed"));
    plugin.selectionEnd.mockImplementation(async () => void orden.push("end"));
    expect(vibrar("seleccion")).toBeUndefined();
    await new Promise((r) => setTimeout(r, 0));
    expect(orden).toEqual(["start", "changed", "end"]);
    expect(plugin.impact).not.toHaveBeenCalled();
    expect(plugin.notification).not.toHaveBeenCalled();
  });

  it("«guardado» es la notificación de éxito, una vez", () => {
    const plugin = crearPlugin();
    instalar(plugin);
    expect(vibrar("guardado")).toBeUndefined();
    expect(plugin.notification.mock.calls).toEqual([[{ type: "SUCCESS" }]]);
    expect(plugin.impact).not.toHaveBeenCalled();
  });

  it("«toque» es un impacto suave, una vez", () => {
    const plugin = crearPlugin();
    instalar(plugin);
    expect(vibrar("toque")).toBeUndefined();
    expect(plugin.impact.mock.calls).toEqual([[{ style: "LIGHT" }]]);
    expect(plugin.notification).not.toHaveBeenCalled();
  });
});

describe("donde no se puede, no se toca nada", () => {
  const nada = (plugin: ReturnType<typeof crearPlugin>) => {
    expect(() => vibrar("guardado")).not.toThrow();
    expect(() => vibrar("toque")).not.toThrow();
    expect(plugin.notification).not.toHaveBeenCalled();
    expect(plugin.impact).not.toHaveBeenCalled();
  };

  it("en el servidor y en el navegador", () => {
    const plugin = crearPlugin();
    nada(plugin); // sin `window`
    vi.stubGlobal("window", {});
    nada(plugin);
    instalar(plugin, { nativa: false });
    nada(plugin);
  });

  it("en un binario que dice que no trae el plugin", () => {
    const plugin = crearPlugin();
    instalar(plugin, { disponible: false });
    nada(plugin);
  });

  it("en un binario que lo anuncia pero no lo expone", () => {
    instalar(null);
    nada(crearPlugin());
  });
});

describe("si el plugin falla, no se nota", () => {
  it("cuando lanza", () => {
    const lanza = vi.fn(() => {
      throw new Error("sin motor");
    });
    instalar({ impact: lanza, notification: lanza });
    expect(() => vibrar("guardado")).not.toThrow();
    expect(() => vibrar("toque")).not.toThrow();
    expect(lanza).toHaveBeenCalledTimes(2);
  });

  it("cuando rechaza: la promesa no queda suelta", async () => {
    const sueltas: unknown[] = [];
    const anotar = (motivo: unknown) => void sueltas.push(motivo);
    process.on("unhandledRejection", anotar);
    try {
      // Sin `vi.fn`: engancha la promesa que devuelve y escondería justo lo que se busca.
      let veces = 0;
      const rechaza = async () => {
        veces += 1;
        throw new Error("sin motor");
      };
      instalar({ impact: rechaza, notification: rechaza });
      vibrar("guardado");
      vibrar("toque");
      // `unhandledRejection` sale al terminar la vuelta del bucle de eventos.
      await new Promise((r) => setTimeout(r, 0));
      expect(veces).toBe(2);
      expect(sueltas).toEqual([]);
    } finally {
      process.off("unhandledRejection", anotar);
    }
  });
});

describe("dónde vibra la app (doc 21: elegir, cruzar un umbral y el éxito confirmado)", () => {
  it("solo en estos lugares; nunca al presionar un botón común ni ante un error", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const archivos = (d: string): string[] =>
      readdirSync(d).flatMap((n) => {
        const p = join(d, n);
        return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
      });
    const llamadas = archivos("src")
      .filter((f) => !f.endsWith("haptica.ts"))
      .flatMap((f) =>
        [...readFileSync(f, "utf8").matchAll(/vibrar\("([a-z]+)"\)/g)].map(
          (m) => `${f.replace(/^src\//, "")} · ${m[1]}`,
        ),
      )
      .sort();
    expect(llamadas).toEqual(
      [
        "app/(mobile)/m/components/mobile-rhythm-nudge.tsx · toque",
        "app/(mobile)/m/components/seleccion-que-vibra.tsx · seleccion",
        "app/(mobile)/m/components/sistema/menu-v2.tsx · seleccion",
        "app/(mobile)/m/components/sistema/selector-v2.tsx · seleccion",
        "app/(mobile)/m/components/v2/ajustar-sobre-v2.tsx · guardado",
        "app/(mobile)/m/components/v2/renglon-que-se-desliza-v2.tsx · seleccion",
        "app/(mobile)/m/components/v2/registrar-v2.tsx · guardado",
        // La vitrina interna: un botón de prueba por vibración (404 en producción).
        "app/(mobile)/m/dev/movimiento/vitrina-movimiento.tsx · guardado",
        "app/(mobile)/m/dev/movimiento/vitrina-movimiento.tsx · seleccion",
        "app/(mobile)/m/dev/movimiento/vitrina-movimiento.tsx · toque",
      ].sort(),
    );
  });
});

describe("el umbral del renglón que se desliza", () => {
  it("un tercio para abrir y dos tercios para cerrar uno abierto", async () => {
    const { quedariaAbierto } =
      await import("@/app/(mobile)/m/components/v2/renglon-que-se-desliza-v2");
    expect(quedariaAbierto(0, -47)).toBe(false);
    expect(quedariaAbierto(0, -49)).toBe(true);
    expect(quedariaAbierto(-144, -97)).toBe(true);
    expect(quedariaAbierto(-144, -95)).toBe(false);
  });
});
