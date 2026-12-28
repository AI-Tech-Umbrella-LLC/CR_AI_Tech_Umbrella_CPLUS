/**
 * SistemaDelTelefono con el puente que inyecta el shell (Capacitor 8, `native-bridge.js`): ahí
 * `Plugins.X.addListener` devuelve el handle directo, no una promesa. El 28-dic, el build
 * 1.0.1 (4) trajo el plugin de accesibilidad y `.addListener(...).then` tumbó /m entera al abrir
 * la app. Sin DOM: el efecto se corre a mano sobre un `<html>` de mentira.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: (efecto: () => void) => void efecto(),
}));

import { SistemaDelTelefono } from "@/app/(mobile)/m/components/sistema-del-telefono";
import { escucharNativo } from "@/lib/capacitor/escuchar";

const atributos = new Map<string, string>();
const html = {
  getAttribute: (n: string) => atributos.get(n) ?? null,
  toggleAttribute: (n: string, si: boolean) => (si ? atributos.set(n, "") : atributos.delete(n)),
  hasAttribute: (n: string) => atributos.has(n),
};
const setStyle = vi.fn(async () => {});
let avisar: ((e: { reducirTransparencia: boolean }) => void) | null = null;

/** Como lo arma `native-bridge.js`: `addListener` devuelve `{ remove }`, sin `then`. */
const puente = (addListener: (evento: string, f: typeof avisar) => unknown) => ({
  isNativePlatform: () => true,
  getPlatform: () => "ios",
  isPluginAvailable: (n: string) => n === "AccesibilidadCartera" || n === "StatusBar",
  Plugins: {
    AccesibilidadCartera: { estado: async () => ({ reducirTransparencia: true }), addListener },
    StatusBar: { setStyle },
  },
});

beforeEach(() => {
  atributos.clear();
  atributos.set("data-theme", "dark");
  avisar = null;
  vi.stubGlobal("document", { documentElement: html });
  vi.stubGlobal(
    "MutationObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("SistemaDelTelefono en el build con los plugins", () => {
  it("no rompe si addListener devuelve el handle directo, y aplica el estado y los cambios", async () => {
    vi.stubGlobal("window", {
      Capacitor: puente((_e, f) => {
        avisar = f;
        return { remove: async () => {} };
      }),
    });
    expect(() => SistemaDelTelefono()).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    expect(html.hasAttribute("data-sistema-sin-transparencia")).toBe(true);
    avisar?.({ reducirTransparencia: false });
    expect(html.hasAttribute("data-sistema-sin-transparencia")).toBe(false);
    expect(setStyle).toHaveBeenCalledWith({ style: "DARK" });
  });

  it("no rompe si addListener lanza", () => {
    vi.stubGlobal("window", {
      Capacitor: puente(() => {
        throw new Error("sin oyentes");
      }),
    });
    expect(() => SistemaDelTelefono()).not.toThrow();
  });
});

describe("escucharNativo", () => {
  it("da una promesa del handle con las dos formas y rechaza si lanza", async () => {
    const h = { remove: async () => {} };
    await expect(escucharNativo(() => h)).resolves.toBe(h);
    await expect(escucharNativo(async () => h)).resolves.toBe(h);
    await expect(
      escucharNativo(() => {
        throw new Error("x");
      }),
    ).rejects.toThrow("x");
  });
});
