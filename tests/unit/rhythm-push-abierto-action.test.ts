/**
 * registrarPushAbiertoAction: la persona tocó un aviso push. El tipo llega desde el teléfono, así que
 * va por lista blanca; sin sesión no se escribe; y nunca lanza. `product-events` es el de verdad: solo
 * se simulan `after()`, la sesión, el día y la base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  pendientes: [] as Array<() => Promise<void>>,
  after: vi.fn(),
  getUser: vi.fn(),
  insert: vi.fn(),
}));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("@/lib/auth/session", () => ({ isSupabaseConfigured: () => true, getUser: m.getUser }));
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => "2026-12-25" }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ from: () => ({ insert: m.insert }) }),
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { registrarPushAbiertoAction } from "@/lib/rhythm/actions";

/** Lo que Next corre después de responder. */
const despuesDeResponder = async () => {
  for (const f of m.pendientes.splice(0)) await f();
};

beforeEach(() => {
  vi.clearAllMocks();
  m.pendientes.length = 0;
  m.after.mockImplementation((f: () => Promise<void>) => void m.pendientes.push(f));
  m.getUser.mockResolvedValue({ id: "u1" });
  m.insert.mockResolvedValue({ error: null });
});

describe("registrarPushAbiertoAction", () => {
  it.each(["ventana_presupuesto", "cierre_mes", "registro_diario"])(
    "%s se registra a nombre de la sesión, después de responder",
    async (tipo) => {
      await expect(registrarPushAbiertoAction(tipo)).resolves.toEqual({ ok: true });
      expect(m.insert).not.toHaveBeenCalled();
      await despuesDeResponder();
      expect(m.insert).toHaveBeenCalledExactlyOnceWith({
        user_id: "u1",
        name: "push_abierto",
        local_day: "2026-12-25",
        props: { aviso: tipo },
        once_key: tipo,
      });
    },
  );

  it.each(["", "otro", "REGISTRO_DIARIO", "push_enviado", undefined, null, 42, {}])(
    "tipo inválido (%s): no registra nada",
    async (tipo) => {
      await expect(registrarPushAbiertoAction(tipo as string)).resolves.toEqual({ ok: false });
      expect(m.after).not.toHaveBeenCalled();
    },
  );

  it("sin sesión: no lanza y no escribe", async () => {
    m.getUser.mockResolvedValue(null);
    await expect(registrarPushAbiertoAction("registro_diario")).resolves.toEqual({ ok: true });
    await despuesDeResponder();
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("nunca lanza: ni sin petición, ni con la sesión o la base caídas", async () => {
    m.after.mockImplementationOnce(() => {
      throw new Error("fuera de una petición");
    });
    await expect(registrarPushAbiertoAction("cierre_mes")).resolves.toBeDefined();

    m.getUser.mockRejectedValueOnce(new Error("auth caída"));
    await registrarPushAbiertoAction("cierre_mes");
    await expect(despuesDeResponder()).resolves.toBeUndefined();

    m.insert.mockRejectedValueOnce(new Error("base caída"));
    await registrarPushAbiertoAction("cierre_mes");
    await expect(despuesDeResponder()).resolves.toBeUndefined();
  });
});
