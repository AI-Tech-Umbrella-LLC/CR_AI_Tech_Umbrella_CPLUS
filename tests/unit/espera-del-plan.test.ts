/**
 * Qué ve la persona en /m/sin-plan cuando el plan no llega: después de restaurar vuelve a los
 * planes; después de comprar no, para no invitarla a pagar dos veces. Corre el hook de verdad.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));
const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/capacitor/native", () => ({
  isCapacitor: () => true,
  capacitorPlatform: () => "android",
}));
const tienda = vi.hoisted(() => ({ ofertas: [{ plan: "ess" }] as unknown[] }));
vi.mock("@/lib/capacitor/purchases", () => ({
  PRORATION_MODE: { DEFERRED: 6 },
  modoDeCambio: () => null,
  obtenerOfertas: async () => tienda.ofertas,
  comprar: async () => ({ ok: true }),
}));
vi.mock("@/lib/capacitor/purchases-sesion", () => ({
  configurarCompras: async () => null,
  restaurar: async () => ({ ok: true, activa: true }),
}));
vi.mock("@/modules/account/api/cambio-diferido-actions", () => ({
  registrarCambioDiferido: vi.fn(),
}));

import { useCompraDeTienda } from "@/app/(mobile)/m/(app)/sin-plan/usar-compra-de-tienda";
import { dibujar, reiniciar } from "../stubs/ganchos";

type Compra = ReturnType<typeof useCompraDeTienda>;
const ver = () => dibujar((id: string) => useCompraDeTienda(id), "u1") as Compra;
const pasar = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const plan = vi.fn<() => string>();
const consultas = () => plan.mock.calls.length;

beforeEach(async () => {
  vi.useFakeTimers();
  reiniciar();
  router.replace.mockClear();
  tienda.ofertas = [{ plan: "ess" }];
  plan.mockReset().mockReturnValue("ninguno");
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ plan: plan() }) }));
  ver();
  await pasar(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const comprar = () =>
  ver().suscribirme({ plan: "ess", paquete: { identifier: "p" } } as never, "mensual");

describe("el plan llega", () => {
  it("entra a la app una sola vez", async () => {
    plan.mockReturnValue("ess");
    void comprar();
    await pasar(1);
    expect(router.replace.mock.calls).toEqual([["/m"]]);
    expect(ver().fase).toBe("activando");
  });

  it("si la navegación vuelve a la misma pantalla, carga la app de nuevo", async () => {
    const recargar = vi.fn();
    vi.stubGlobal("window", { location: { replace: recargar } });
    plan.mockReturnValue("ess");
    void comprar();
    await pasar(4_900);
    expect(recargar).not.toHaveBeenCalled();
    await pasar(200);
    expect(recargar.mock.calls).toEqual([["/m"]]);
    expect(consultas()).toBe(1);
  });
});

describe("el plan no llega", () => {
  it("después de restaurar: vuelven los planes, con el aviso", async () => {
    void ver().restaurarCompras();
    await pasar(1);
    expect(ver().fase).toBe("activando");
    await pasar(20_000);
    expect(consultas()).toBe(10);
    expect(ver()).toMatchObject({
      fase: "lista",
      ocupado: false,
      aviso:
        "Todavía no vemos tu plan activo. Si ya tenés una suscripción, esperá unos minutos y tocá «Restaurar compras». Si no, elegí un plan.",
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("después de comprar: la compra quedó registrada, sin volver a ofrecer planes", async () => {
    void comprar();
    await pasar(20_001);
    expect(ver()).toMatchObject({ fase: "pendiente", aviso: null });
    void ver().esperarPlan(); // «Actualizar»
    await pasar(20_001);
    expect(ver()).toMatchObject({ fase: "pendiente", aviso: null });
  });
});
