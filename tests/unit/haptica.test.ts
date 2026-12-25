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
