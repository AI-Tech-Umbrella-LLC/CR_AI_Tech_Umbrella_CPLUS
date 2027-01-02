import { beforeEach, describe, expect, it, vi } from "vitest";

const e = vi.hoisted(() => ({
  plan: "ess" as string,
  reserva: { data: [] as unknown[] | null, error: null as { code: string } | null },
  rpc: [] as [string, Record<string, unknown>][],
}));
const assertTokenBudget = vi.hoisted(() => vi.fn(async () => {}));
const recordUsage = vi.hoisted(() => vi.fn(async () => {}));
const exigirPermisoIA = vi.hoisted(() => vi.fn(async () => {}));
const assertDerechoConPlazo = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));

vi.mock("@/lib/ai/usage", () => ({ assertTokenBudget, recordUsage }));
vi.mock("@/lib/ai/permiso/candado", () => ({ DE_LA_SESION: { tipo: "sesion" }, exigirPermisoIA }));
vi.mock("@/lib/auth/session", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/auth/feature-gate", () => ({ assertDerechoConPlazo }));
vi.mock("@/lib/auth/effective-plan", () => ({ readEffectivePlan: async () => e.plan }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      e.rpc.push([fn, args]);
      return fn === "reservar_escaneo" ? e.reserva : { error: null };
    },
  }),
}));

import { avisoDeEscaneos, mesDeEscaneos, topeDeEscaneos } from "@/lib/ai/cupo-escaneos";
import { escanearConCupo } from "@/lib/ai/escanear-con-cupo";
import { AppError } from "@/lib/errors";

const reservado = (usados: number, estado = "ok") => {
  e.reserva = { data: [{ titular: "dueno", usados, estado }], error: null };
};
const leer = (leido = true) =>
  vi.fn(async () => ({ valor: "x", leido, tokensIn: 900, tokensOut: 100 }));
const cierre = () => e.rpc.find(([fn]) => fn === "cerrar_escaneo")?.[1];

beforeEach(() => {
  e.plan = "ess";
  e.rpc = [];
  reservado(1);
  assertTokenBudget.mockClear();
  recordUsage.mockClear();
  assertDerechoConPlazo.mockClear();
});

describe("el tope de cada plan", () => {
  it("es el que promete la página de planes; los anteriores no tienen", () => {
    expect(["ess", "essplus", "progrupo", "wealth"].map(topeDeEscaneos)).toEqual([
      150, 250, 400, 1000,
    ]);
    expect(["ninguno", "esencial", "pro", "max", null].map(topeDeEscaneos)).toEqual(
      Array(5).fill(null),
    );
  });

  it("se renueva el día 1 en hora de Costa Rica, también en el cambio de año", () => {
    // 1.º de enero 05:59 UTC todavía es 31 de diciembre en Costa Rica.
    expect(mesDeEscaneos(new Date("2027-01-01T05:59:00Z"))).toEqual({
      periodo: "2026-12-01",
      renueva: "1.º de enero",
    });
    expect(mesDeEscaneos(new Date("2027-01-01T06:00:00Z")).periodo).toBe("2027-01-01");
  });

  it("avisa recién cuando quedan 10", () => {
    expect(avisoDeEscaneos(139, 150, "1.º de enero")).toBeNull();
    expect(avisoDeEscaneos(140, 150, "1.º de enero")).toBe(
      "A tu hogar le quedan 10 escaneos este mes.",
    );
    expect(avisoDeEscaneos(149, 150, "1.º de enero")).toContain("le queda 1 escaneo");
    expect(avisoDeEscaneos(150, 150, "1.º de enero")).toContain("último");
  });
});

describe("escanearConCupo", () => {
  it("gasta el cupo del hogar y no las consultas del Asesor", async () => {
    expect(await escanearConCupo("u", leer())).toEqual({ valor: "x", aviso: null });
    expect(e.rpc[0]).toEqual(["reservar_escaneo", expect.objectContaining({ p_tope: 150 })]);
    expect(cierre()).toMatchObject({ p_titular: "dueno", p_resultado: "leido", p_tokens: 1000 });
    expect(assertTokenBudget).not.toHaveBeenCalled();
    expect(recordUsage).not.toHaveBeenCalled();
  });

  it("el escaneo es un derecho del plan: pregunta por receipt_scanner antes de apartar cupo", async () => {
    await escanearConCupo("u", leer());
    expect(assertDerechoConPlazo).toHaveBeenCalledWith("receipt_scanner");
  });

  it("en el plazo del plan, el aviso del plan llega junto al del cupo", async () => {
    assertDerechoConPlazo.mockResolvedValueOnce("Aviso del plan.");
    const r = await escanearConCupo("u", leer());
    expect(r.aviso).toMatch(/^Aviso del plan\./);
  });

  it("pasado el plazo, no aparta cupo ni llama a la IA", async () => {
    assertDerechoConPlazo.mockRejectedValueOnce(new AppError("FORBIDDEN"));
    const l = leer();
    await expect(escanearConCupo("u", l)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(e.rpc).toEqual([]);
  });

  it.each([
    ["con cupo", 1, "ok"],
    ["con el hogar en el tope", 150, "tope"],
  ])("sin permiso para la IA no aparta cupo y pide el permiso, %s", async (_n, usados, estado) => {
    reservado(usados, estado);
    exigirPermisoIA.mockRejectedValueOnce(new AppError("AI_CONSENT"));
    const l = leer();
    await expect(escanearConCupo("u", l)).rejects.toMatchObject({ code: "AI_CONSENT" });
    expect(e.rpc).toEqual([]);
    expect(l).not.toHaveBeenCalled();
    expect(assertTokenBudget).not.toHaveBeenCalled();
  });

  it("un recibo que no se pudo leer no cuenta, ni avisa", async () => {
    reservado(149);
    expect((await escanearConCupo("u", leer(false))).aviso).toBeNull();
    expect(cierre()).toMatchObject({ p_resultado: "ilegible" });
  });

  it("si la IA falla, devuelve el cupo y el error llega igual", async () => {
    await expect(
      escanearConCupo("u", async () => {
        throw new Error("IA-503");
      }),
    ).rejects.toThrow("IA-503");
    expect(cierre()).toMatchObject({ p_resultado: "fallo", p_tokens: 0 });
  });

  it("en el tope no llama a la IA, dice cuándo se renueva y no invita a pagar", async () => {
    reservado(150, "tope");
    const l = leer();
    const err = await escanearConCupo("u", l).catch((x: Error) => x);
    expect(l).not.toHaveBeenCalled();
    expect((err as Error).message).toMatch(/ya usó los 150 escaneos.*1\.º de .*a mano/);
    expect((err as Error).message).not.toMatch(/plan|web|suscrib|sub[íi]/i);
  });

  it.each([
    ["un plan anterior", () => (e.plan = "pro")],
    ["la migración sin aplicar", () => (e.reserva = { data: null, error: { code: "PGRST202" } })],
  ])("con %s vale el cupo de IA de la persona, como antes", async (_n, preparar) => {
    preparar();
    await escanearConCupo("u", leer());
    expect(assertTokenBudget).toHaveBeenCalledOnce();
    expect(recordUsage).toHaveBeenCalledWith("u", 900, 100);
    expect(cierre()).toBeUndefined();
  });
});
