import { describe, it, expect, vi, beforeEach } from "vitest";

// dismissRhythmNudgeAction: silencia el aviso por hoy y registra CÓMO respondió la persona.
// Dos garantías: un cliente viejo (sin respuesta, o con una inválida) cuenta como "cerrar", y el
// silencio NO depende de la métrica — si registrar el evento falla, el aviso se calla igual.

vi.mock("server-only", () => ({}));

const silenciarNudgeHoy = vi.fn(async (_k: string) => {});
vi.mock("@/lib/rhythm/rhythm-service", () => ({
  silenciarNudgeHoy: (k: string) => silenciarNudgeHoy(k),
}));

const programarEventoDeSesion = vi.fn((_e: unknown) => {});
vi.mock("@/lib/product-events", () => ({
  programarEventoDeSesion: (e: unknown) => programarEventoDeSesion(e),
}));

vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { dismissRhythmNudgeAction } from "@/lib/rhythm/actions";

beforeEach(() => {
  vi.clearAllMocks();
  programarEventoDeSesion.mockImplementation(() => {});
});

describe("dismissRhythmNudgeAction", () => {
  it.each(["cta", "descartar", "cerrar"])("respuesta válida %s se registra tal cual", async (r) => {
    await expect(dismissRhythmNudgeAction("registro_diario", r)).resolves.toEqual({ ok: true });
    expect(programarEventoDeSesion).toHaveBeenCalledWith({
      kind: "aviso_respondido",
      aviso: "registro_diario",
      respuesta: r,
    });
  });

  it.each([undefined, "", "CTA", "borrar", "<script>"])(
    "respuesta ausente o inválida (%s) → cerrar",
    async (r) => {
      await expect(dismissRhythmNudgeAction("cierre_mes", r)).resolves.toEqual({ ok: true });
      expect(silenciarNudgeHoy).toHaveBeenCalledWith("cierre_mes");
      expect(programarEventoDeSesion).toHaveBeenCalledWith({
        kind: "aviso_respondido",
        aviso: "cierre_mes",
        respuesta: "cerrar",
      });
    },
  );

  it("el evento se cae → el aviso se silencia igual y la acción responde ok", async () => {
    programarEventoDeSesion.mockImplementation(() => {
      throw new Error("métrica caída");
    });
    await expect(dismissRhythmNudgeAction("ventana_presupuesto", "cta")).resolves.toEqual({
      ok: true,
    });
    expect(silenciarNudgeHoy).toHaveBeenCalledWith("ventana_presupuesto");
  });

  it("kind fuera de la lista blanca: ni silencia ni registra", async () => {
    await expect(dismissRhythmNudgeAction("otro", "cta")).resolves.toEqual({ ok: false });
    expect(silenciarNudgeHoy).not.toHaveBeenCalled();
    expect(programarEventoDeSesion).not.toHaveBeenCalled();
  });
});
