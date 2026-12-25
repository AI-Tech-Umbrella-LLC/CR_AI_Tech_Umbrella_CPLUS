/**
 * PushBootstrap: tocar un aviso lo registra (`push_abierto`) y abre su pantalla, y lo segundo no
 * depende de lo primero. Sin DOM: el componente no pinta nada, así que se corre su efecto a mano.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (accion: unknown) => void;
const m = vi.hoisted(() => ({
  push: vi.fn(),
  registrar: vi.fn(),
  tocar: null as ((accion: unknown) => void) | null,
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: (efecto: () => void) => void efecto(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push }) }));
vi.mock("@/lib/rhythm/actions", () => ({ registrarPushAbiertoAction: m.registrar }));
vi.mock("@/lib/capacitor/push", () => ({
  fijarCuentaDelArmazon: vi.fn(),
  refrescarPush: vi.fn(async () => {}),
  pushDisponible: () => ({
    addListener: async (_evento: string, f: Listener) => {
      m.tocar = f;
      return { remove: async () => {} };
    },
  }),
}));

import { PushBootstrap } from "../../src/app/(mobile)/m/components/push-bootstrap";

const aviso = (data: unknown) => ({ actionId: "tap", notification: { data } });
const DIARIO = aviso({ tipo: "registro_diario", ruta: "/m/transacciones" });

beforeEach(() => {
  vi.clearAllMocks();
  m.tocar = null;
  m.registrar.mockResolvedValue({ ok: true });
  PushBootstrap({ userId: "u1" });
});

describe("tocar un aviso", () => {
  it("registra el tipo del aviso y navega a su pantalla", () => {
    m.tocar?.(DIARIO);
    expect(m.registrar).toHaveBeenCalledExactlyOnceWith("registro_diario");
    expect(m.push).toHaveBeenCalledExactlyOnceWith("/m/transacciones");
  });

  it.each([
    ["no responde nunca", () => new Promise(() => {})],
    ["rechaza", () => Promise.reject(new Error("sin red"))],
    [
      "lanza de una",
      () => {
        throw new Error("rota");
      },
    ],
  ])("si la acción %s, navega igual y en el acto", async (_caso, falla) => {
    m.registrar.mockImplementation(falla);
    expect(() => m.tocar?.(DIARIO)).not.toThrow();
    expect(m.push).toHaveBeenCalledExactlyOnceWith("/m/transacciones");
    // Un rechazo sin atrapar haría fallar la corrida de vitest.
    await new Promise((r) => setTimeout(r, 0));
  });

  it("sin tipo navega sin registrar; con una ruta de afuera registra sin navegar", () => {
    m.tocar?.(aviso({ ruta: "/m/gastos" }));
    expect(m.registrar).not.toHaveBeenCalled();
    expect(m.push).toHaveBeenCalledExactlyOnceWith("/m/gastos");

    m.push.mockClear();
    m.tocar?.(aviso({ tipo: "cierre_mes", ruta: "https://evil.example/m" }));
    expect(m.registrar).toHaveBeenCalledExactlyOnceWith("cierre_mes");
    expect(m.push).not.toHaveBeenCalled();
  });
});
