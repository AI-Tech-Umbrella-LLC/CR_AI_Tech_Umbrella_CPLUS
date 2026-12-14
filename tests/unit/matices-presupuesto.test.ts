/**
 * La «nota personal» del perfil (`generateProfileMaticesAction`) llama a Gemini. Gasta del
 * presupuesto de IA del plan EFECTIVO, como el chat: sin plan activo el cupo es 0 y no se llama.
 * La caché del texto ya generado no gasta y sigue sirviendo.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  conPresupuesto: true,
  fila: null as { ai_reading: string | null; ai_reading_key: string | null } | null,
  generar: vi.fn(),
  uso: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1", user_metadata: { display_name: "Ana" } }),
  requireUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/env", () => ({ getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }) }));
vi.mock("@/lib/email/send", () => ({ isEmailConfigured: () => false, sendEmail: vi.fn() }));
vi.mock("@/modules/personal-profile/services/profile-service", () => ({
  saveDraft: vi.fn(),
  completeProfile: vi.fn(),
  getDraft: async () => ({ displayName: "Ana", dineroPrimero: ["seguridad"] }),
}));
vi.mock("@/modules/personal-profile/engine/profile-reading", () => ({
  buildProfileReading: () => ({
    strengths: ["constancia"],
    opportunities: ["ahorro"],
    companionship: { tone: "cálido" },
  }),
}));
vi.mock("@/modules/personal-profile/engine/archetype-engine", () => ({
  computeArchetype: () => ({
    primary: "A",
    secondary: null,
    moneyScript: null,
    dominantEmotion: null,
  }),
}));
vi.mock("@/lib/ai/advisor-knowledge", () => ({
  ARCHETYPE_PLAYBOOKS: { A: { label: "Arquetipo" } },
}));
vi.mock("@/lib/ai/profile-matices", () => ({ generateMatices: h.generar }));
vi.mock("@/lib/ai/usage", () => ({
  assertTokenBudget: async () => {
    if (!h.conPresupuesto) throw new Error("RATE_LIMITED");
  },
  recordUsage: async (...a: unknown[]) => h.uso(...a),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: h.fila }) }) }),
      update: () => ({ eq: async () => ({}) }),
    }),
  }),
}));

import { generateProfileMaticesAction } from "@/modules/personal-profile/api/actions";

beforeEach(() => {
  h.conPresupuesto = true;
  h.fila = null;
  h.generar.mockReset();
  h.uso.mockReset();
  h.generar.mockImplementation(async (_p: unknown, alUsar?: (i: number, o: number) => void) => {
    await alUsar?.(120, 80);
    return "Tu nota";
  });
});

describe("generateProfileMaticesAction y el presupuesto de IA", () => {
  it("con presupuesto: genera y registra el consumo a nombre de la persona", async () => {
    expect(await generateProfileMaticesAction()).toEqual({ matices: "Tu nota" });
    expect(h.uso).toHaveBeenCalledWith("u1", 120, 80);
  });

  it("sin plan activo (cupo 0): no llama a Gemini y devuelve null", async () => {
    h.conPresupuesto = false;
    expect(await generateProfileMaticesAction()).toEqual({ matices: null });
    expect(h.generar).not.toHaveBeenCalled();
    expect(h.uso).not.toHaveBeenCalled();
  });

  it("la caché válida no gasta: se sirve aunque no quede presupuesto", async () => {
    h.conPresupuesto = false;
    h.fila = {
      ai_reading: "Nota guardada",
      ai_reading_key: "Arquetipo||||seguridad|constancia|ahorro",
    };
    expect(await generateProfileMaticesAction()).toEqual({ matices: "Nota guardada" });
    expect(h.generar).not.toHaveBeenCalled();
  });
});
