/**
 * El botón del aviso de tienda al borrar la cuenta abre las suscripciones de la tienda QUE COBRA,
 * no la del dispositivo: la `managementURL` de RevenueCat solo vale en esa misma tienda.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const nat = vi.hoisted(() => ({
  plataforma: "ios" as "android" | "ios" | "web",
  open: vi.fn(async (_o: { url: string }) => {}),
  managementUrl: "https://apps.apple.com/account/subscriptions?rc=1" as string | null,
}));

vi.mock("@/lib/capacitor/native", () => ({
  capacitorPlatform: () => nat.plataforma,
  capacitorBrowser: () =>
    nat.plataforma === "web" ? null : { open: nat.open, close: async () => {} },
}));
vi.mock("@/lib/capacitor/purchases-sesion", () => ({
  urlDeGestion: async () => nat.managementUrl,
}));

const win = { location: { href: "https://app/m/perfil" }, open: vi.fn() };

beforeEach(() => {
  nat.open.mockClear();
  win.open.mockClear();
  win.location.href = "https://app/m/perfil";
  vi.stubGlobal("window", win);
});

describe("abrirSuscripcionesDeTienda", () => {
  it("iPhone con suscripción de App Store: usa la managementURL de RevenueCat", async () => {
    nat.plataforma = "ios";
    const { abrirSuscripcionesDeTienda } = await import("@/lib/capacitor/gestion-tienda");
    await abrirSuscripcionesDeTienda("ios");
    expect(nat.open).toHaveBeenCalledWith({
      url: "https://apps.apple.com/account/subscriptions?rc=1",
    });
  });

  it("iPhone con suscripción de Google Play: la página pública de Play, no la de RevenueCat", async () => {
    nat.plataforma = "ios";
    const { abrirSuscripcionesDeTienda } = await import("@/lib/capacitor/gestion-tienda");
    await abrirSuscripcionesDeTienda("android");
    expect(nat.open).toHaveBeenCalledWith({
      url: "https://play.google.com/store/account/subscriptions?package=com.compoundascend.cartera",
    });
  });

  it("web: pestaña nueva con la página de la tienda", async () => {
    nat.plataforma = "web";
    const { abrirSuscripcionesDeTienda } = await import("@/lib/capacitor/gestion-tienda");
    await abrirSuscripcionesDeTienda("ios");
    expect(win.open).toHaveBeenCalledWith("https://apps.apple.com/account/subscriptions", "_blank");
  });

  it("sin managementURL en la misma tienda: cae a la página pública", async () => {
    nat.plataforma = "android";
    nat.managementUrl = null;
    const { abrirSuscripcionesDeTienda } = await import("@/lib/capacitor/gestion-tienda");
    await abrirSuscripcionesDeTienda("android");
    expect(win.location.href).toBe(
      "https://play.google.com/store/account/subscriptions?package=com.compoundascend.cartera",
    );
  });
});
