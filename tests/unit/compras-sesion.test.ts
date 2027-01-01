/**
 * La cuenta de RevenueCat al abrir la app y al cerrar sesión (`purchases-sesion.ts`):
 *
 *  1. Vincula una sola vez, cambia de cuenta si entra otra persona y desvincula al salir. También
 *     restaura compras y da la página de gestión de la tienda.
 *  2. No trae los planes: es lo único de las compras que se carga al arrancar cada pantalla de
 *     /m, y con ellos dos rutas pasaban su tope de peso (`qa/presupuesto-peso.json`).
 */
import { existsSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nativo = vi.hoisted(() => ({
  app: true,
  cuenta: null as string | null,
  configure: vi.fn(),
  logIn: vi.fn(),
  logOut: vi.fn(),
  restorePurchases: vi.fn(),
  getCustomerInfo: vi.fn(),
}));
vi.mock("@/lib/capacitor/native", () => ({
  isCapacitor: () => nativo.app,
  capacitorPlatform: () => "ios",
  capacitorPurchases: () => ({
    isConfigured: async () => ({ isConfigured: nativo.cuenta !== null }),
    getAppUserID: async () => ({ appUserID: nativo.cuenta }),
    configure: nativo.configure,
    logIn: nativo.logIn,
    logOut: nativo.logOut,
    restorePurchases: nativo.restorePurchases,
    getCustomerInfo: nativo.getCustomerInfo,
  }),
}));

import {
  cerrarSesionCompras,
  configurarCompras,
  pluginListo,
  restaurar,
  urlDeGestion,
} from "@/lib/capacitor/purchases-sesion";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_REVENUECAT_IOS_KEY", "appl_falsa");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  nativo.app = true;
  nativo.cuenta = null;
  nativo.configure.mockReset().mockImplementation(async (c: { appUserID: string }) => {
    nativo.cuenta = c.appUserID;
  });
  nativo.logIn.mockReset().mockImplementation(async (c: { appUserID: string }) => {
    nativo.cuenta = c.appUserID;
  });
  nativo.logOut.mockReset().mockResolvedValue({});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("vincular y desvincular la cuenta", () => {
  it("dos montajes seguidos configuran una sola vez, con la cuenta de la persona", async () => {
    await Promise.all([configurarCompras("u1"), configurarCompras("u1")]);
    expect(nativo.configure.mock.calls).toEqual([[{ apiKey: "appl_falsa", appUserID: "u1" }]]);
    expect(nativo.logIn).not.toHaveBeenCalled();
  });

  it("si ya estaba configurado con otra cuenta, cambia a la que entró", async () => {
    nativo.cuenta = "u1";
    await configurarCompras("u2");
    expect(nativo.configure).not.toHaveBeenCalled();
    expect(nativo.logIn).toHaveBeenCalledWith({ appUserID: "u2" });
  });

  it("cerrar sesión desvincula, y un fallo de la tienda no impide salir", async () => {
    nativo.cuenta = "u1";
    await cerrarSesionCompras();
    expect(nativo.logOut).toHaveBeenCalledTimes(1);
    nativo.logOut.mockRejectedValueOnce(new Error("anónimo"));
    await expect(cerrarSesionCompras()).resolves.toBeUndefined();
  });

  it("quien compra espera a que termine la configuración que está en marcha", async () => {
    let soltar = () => {};
    nativo.configure.mockImplementationOnce(
      (c: { appUserID: string }) =>
        new Promise<void>((ok) => {
          soltar = () => {
            nativo.cuenta = c.appUserID;
            ok();
          };
        }),
    );
    const configurando = configurarCompras("u1");
    const listo = pluginListo();
    await vi.waitFor(() => expect(nativo.configure).toHaveBeenCalled());
    soltar();
    await configurando;
    expect(await listo).not.toBeNull();
  });

  it("en el navegador no hace nada", async () => {
    nativo.app = false;
    expect(await configurarCompras("u1")).toBeNull();
    await cerrarSesionCompras();
    expect(nativo.configure).not.toHaveBeenCalled();
    expect(nativo.logOut).not.toHaveBeenCalled();
  });
});

describe("restaurar y gestionar la suscripción de la tienda", () => {
  const info = (activas: string[], expirationDateMillis: number | null = null) => ({
    customerInfo: {
      entitlements: {
        active: Object.fromEntries(activas.map((a) => [a, { expirationDateMillis }])),
      },
      managementURL: "https://tienda.test/suscripciones",
    },
  });

  it("dice si quedó una suscripción viva", async () => {
    nativo.cuenta = "u1";
    nativo.restorePurchases.mockResolvedValueOnce(info(["wealth"]));
    expect(await restaurar()).toEqual({ ok: true, activa: true });
    nativo.restorePurchases.mockResolvedValueOnce(info([]));
    expect(await restaurar()).toEqual({ ok: true, activa: false });
  });

  it("una vencida no cuenta, aunque la tienda la siga dando por activa", async () => {
    nativo.cuenta = "u1";
    nativo.restorePurchases.mockResolvedValueOnce(info(["ess"], Date.now() - 1_000));
    expect(await restaurar()).toEqual({ ok: true, activa: false });
  });

  it("una vigente o que no vence sí cuenta", async () => {
    nativo.cuenta = "u1";
    for (const fin of [Date.now() + 60_000, null]) {
      nativo.restorePurchases.mockResolvedValueOnce(info(["ess"], fin));
      expect(await restaurar()).toEqual({ ok: true, activa: true });
    }
  });

  it("si la tienda falla, lo dice; sin configurar, no hay nada que restaurar ni gestionar", async () => {
    nativo.cuenta = "u1";
    nativo.restorePurchases.mockRejectedValueOnce(new Error("red"));
    expect(await restaurar()).toEqual({
      ok: false,
      error: "No se pudieron restaurar las compras. Intentá de nuevo.",
    });
    nativo.getCustomerInfo.mockResolvedValueOnce(info([]));
    expect(await urlDeGestion()).toBe("https://tienda.test/suscripciones");
    nativo.cuenta = null;
    expect((await restaurar()).ok).toBe(false);
    expect(await urlDeGestion()).toBeNull();
  });
});

/** Los archivos que `entrada` lleva al navegador por imports directos (sin tipos ni acciones). */
function alcanza(entrada: string): Set<string> {
  const vistos = new Set<string>();
  const cola = [normalize(entrada)];
  while (cola.length > 0) {
    const archivo = cola.pop()!;
    if (vistos.has(archivo)) continue;
    const fuente = readFileSync(archivo, "utf8");
    if (/^\s*["']use server["']/.test(fuente)) continue; // corre en el servidor: no viaja.
    vistos.add(archivo);
    const imports = fuente.matchAll(
      /^\s*(?:import|export)\s+(type\s+)?[^;]*?\sfrom\s+["']([^"']+)["']/gm,
    );
    for (const [, soloTipo, spec = ""] of imports) {
      if (soloTipo || !/^(@\/|\.)/.test(spec)) continue;
      const base = spec.startsWith("@/") ? join("src", spec.slice(2)) : join(archivo, "..", spec);
      const hallado = [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find(existsSync);
      if (hallado) cola.push(normalize(hallado));
    }
  }
  return vistos;
}

describe("lo que se carga al arrancar /m no trae los planes", () => {
  const M = "src/app/(mobile)/m/components";
  it.each([
    "src/lib/capacitor/purchases-sesion.ts",
    `${M}/purchases-bootstrap.tsx`,
    `${M}/app-lock-overlay.tsx`,
    `${M}/cerrar-sesion-form.tsx`,
    `${M}/v2/restaurar-compras-v2.tsx`,
  ])("%s", (entrada) => {
    const archivos = [...alcanza(entrada)];
    expect(archivos).toContain(normalize("src/lib/capacitor/purchases-sesion.ts"));
    expect(archivos.filter((a) => /src\/lib\/(plan\.ts|planes\/|billing\/)/.test(a))).toEqual([]);
  });

  it("la búsqueda sí los encuentra desde donde se compra", () => {
    expect([...alcanza("src/lib/capacitor/purchases.ts")]).toContain(normalize("src/lib/plan.ts"));
  });
});
