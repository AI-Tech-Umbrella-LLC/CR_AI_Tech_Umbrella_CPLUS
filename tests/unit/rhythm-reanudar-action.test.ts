import { describe, it, expect, vi, beforeEach } from "vitest";

// getRhythmStateAction con reanudación: volver a la app cuenta como día activo. Con la superficie
// de la lista blanca se programa `dia_activo`, antes de la puerta de in-app y con la misma regla
// de plan que los layouts. Sin parámetro (la consulta de montaje) o con uno inválido, nada.

vi.mock("server-only", () => ({}));

let user: { id: string } | null = { id: "u1" };
let inApp = true;
let plan: string | null = "progrupo";

vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => user,
}));
vi.mock("@/lib/notifications/preferences", () => ({
  getNotificationPrefs: async () => ({ inApp }),
}));
vi.mock("@/lib/rhythm/rhythm-service", () => ({
  getRhythmState: async () => ({ nudgeVentana: false, nudgeDiario: false, cierre: null }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}) }));
const readEffectivePlan = vi.fn(async (_c: unknown, _id: string) => plan);
vi.mock("@/lib/auth/effective-plan", () => ({
  readEffectivePlan: (c: unknown, id: string) => readEffectivePlan(c, id),
}));
const programarEventoDeSesion = vi.fn((_e: unknown) => {});
vi.mock("@/lib/product-events", () => ({
  programarEventoDeSesion: (e: unknown) => programarEventoDeSesion(e),
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { getRhythmStateAction } from "@/lib/rhythm/actions";

const diaActivo = (superficie: string) => ({ kind: "dia_activo", superficie });

beforeEach(() => {
  vi.clearAllMocks();
  user = { id: "u1" };
  inApp = true;
  plan = "progrupo";
});

describe("getRhythmStateAction · día activo al reanudar", () => {
  it.each(["m", "web"] as const)(
    "superficie %s programa dia_activo con esa superficie",
    async (s) => {
      await getRhythmStateAction(s);
      expect(programarEventoDeSesion).toHaveBeenCalledWith(diaActivo(s));
      expect(readEffectivePlan).toHaveBeenCalledWith(expect.anything(), "u1");
    },
  );

  it.each([undefined, "", "M", "ios", "<script>"])(
    "parámetro ausente o inválido (%s) no programa nada",
    async (r) => {
      await getRhythmStateAction(r as "m" | undefined);
      expect(programarEventoDeSesion).not.toHaveBeenCalled();
      expect(readEffectivePlan).not.toHaveBeenCalled();
    },
  );

  it("con in-app apagado se programa igual y el estado vuelve null", async () => {
    inApp = false;
    await expect(getRhythmStateAction("m")).resolves.toEqual({ state: null, inApp: false });
    expect(programarEventoDeSesion).toHaveBeenCalledWith(diaActivo("m"));
  });

  it("sin sesión no se programa", async () => {
    user = null;
    await expect(getRhythmStateAction("web")).resolves.toEqual({ state: null, inApp: true });
    expect(programarEventoDeSesion).not.toHaveBeenCalled();
  });

  it("con plan «ninguno» no se programa", async () => {
    plan = "ninguno";
    await getRhythmStateAction("web");
    expect(programarEventoDeSesion).not.toHaveBeenCalled();
  });

  it("si el plan no se puede leer se registra, como en los layouts", async () => {
    plan = null;
    await getRhythmStateAction("m");
    expect(programarEventoDeSesion).toHaveBeenCalledWith(diaActivo("m"));
  });

  it("un fallo al registrar no cambia lo que devuelve la acción", async () => {
    readEffectivePlan.mockRejectedValueOnce(new Error("rpc caída"));
    const snap = await getRhythmStateAction("m");
    expect(snap.inApp).toBe(true);
    expect(snap.state).not.toBeNull();
  });
});
