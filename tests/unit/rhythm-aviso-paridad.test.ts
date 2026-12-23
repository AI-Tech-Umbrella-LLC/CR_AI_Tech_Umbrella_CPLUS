import { describe, it, expect, vi, beforeEach } from "vitest";

// PARIDAD servidor/cliente del aviso elegido. El cliente (web y móvil) pinta UN aviso según
// `elegirNudge`; el servidor registra `aviso_mostrado` con `avisoElegido`. Si las dos prioridades
// difirieran, la métrica contaría un aviso que nadie vio. Se recorren las ocho combinaciones de
// ventana / cierre / diario, con el cierre en sus tres formas (null, [] y con pendientes).

vi.mock("server-only", () => ({}));

import {
  avisoElegido,
  avisosDisponibles,
  copyCierre,
  copyRegistroDiario,
  copyVentana,
  elegirNudge,
} from "@/lib/rhythm/nudge-copy";

type Estado = {
  nudgeVentana: boolean;
  nudgeDiario: boolean;
  cierre: { texto: string }[] | null;
};

/** Lo que hacen `elegir()` en rhythm-nudge.tsx y mobile-rhythm-nudge.tsx, por voz. */
function elegidoPorElCliente(s: Estado, voz: "vos" | "tu") {
  const d = avisosDisponibles(s);
  return (
    elegirNudge({
      ventana: d.ventana
        ? copyVentana({ voz, mes: "agosto", diasRestantes: 3, sobresConPresupuesto: 0 })
        : null,
      cierre: d.cierre
        ? copyCierre({ voz, mes: "agosto", pendientes: (s.cierre ?? []).map((p) => p.texto) })
        : null,
      diario: d.diario ? copyRegistroDiario(voz) : null,
    })?.kind ?? null
  );
}

const combinaciones: Estado[] = [];
for (const nudgeVentana of [false, true])
  for (const conCierre of [false, true])
    for (const nudgeDiario of [false, true])
      combinaciones.push({
        nudgeVentana,
        nudgeDiario,
        cierre: conCierre ? [{ texto: "registrar la renta" }] : null,
      });

describe("paridad del aviso elegido", () => {
  it.each(combinaciones)("ventana=$nudgeVentana cierre=$cierre diario=$nudgeDiario", (s) => {
    const servidor = avisoElegido(avisosDisponibles(s));
    expect(elegidoPorElCliente(s, "vos")).toBe(servidor);
    expect(elegidoPorElCliente(s, "tu")).toBe(servidor);
  });

  it("el cierre vacío ([]) no es un aviso, igual que null", () => {
    const s = { nudgeVentana: false, nudgeDiario: false, cierre: [] };
    expect(avisoElegido(avisosDisponibles(s))).toBeNull();
    expect(elegidoPorElCliente(s, "vos")).toBeNull();
  });

  it("la prioridad es ventana > cierre > diario", () => {
    expect(avisoElegido({ ventana: true, cierre: true, diario: true })).toBe("ventana_presupuesto");
    expect(avisoElegido({ ventana: false, cierre: true, diario: true })).toBe("cierre_mes");
    expect(avisoElegido({ ventana: false, cierre: false, diario: true })).toBe("registro_diario");
  });
});

// ── getRhythmStateAction registra lo que el cliente va a pintar ─────────────────────────────

let inApp = true;
let estado: Estado & Record<string, unknown> = {
  nudgeVentana: false,
  nudgeDiario: false,
  cierre: null,
};
const programarEventoDeSesion = vi.fn((_e: unknown) => {});

vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/notifications/preferences", () => ({
  getNotificationPrefs: async () => ({ inApp }),
}));
vi.mock("@/lib/rhythm/rhythm-service", () => ({ getRhythmState: async () => estado }));
vi.mock("@/lib/product-events", () => ({
  programarEventoDeSesion: (e: unknown) => programarEventoDeSesion(e),
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { getRhythmStateAction } from "@/lib/rhythm/actions";

describe("getRhythmStateAction · aviso_mostrado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    inApp = true;
  });

  it.each(combinaciones)("registra el mismo aviso que pinta el cliente (%o)", async (s) => {
    estado = { ...s };
    await getRhythmStateAction();
    const esperado = elegidoPorElCliente(s, "vos");
    if (esperado) {
      expect(programarEventoDeSesion).toHaveBeenCalledWith({
        kind: "aviso_mostrado",
        aviso: esperado,
      });
    } else {
      expect(programarEventoDeSesion).not.toHaveBeenCalled();
    }
  });

  it("con in-app apagado no se registra nada: no se mostró nada", async () => {
    inApp = false;
    estado = { nudgeVentana: true, nudgeDiario: true, cierre: [{ texto: "x" }] };
    const snap = await getRhythmStateAction();
    expect(snap).toEqual({ state: null, inApp: false });
    expect(programarEventoDeSesion).not.toHaveBeenCalled();
  });
});
