/**
 * Las acciones de Crecimiento rechazan en el SERVIDOR a un plan que no lo incluye.
 *
 * Se recorren TODAS las exportadas, no una lista: una acción nueva sin el chequeo falla acá, y
 * quien quiera dejarla abierta tiene que anotarla en `ABIERTAS`.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({ plan: "ess" as string, meses: [] as number[] }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return { ...actual, cache: <T>(fn: T) => fn };
});
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
  requireUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}) }));
vi.mock("@/lib/auth/effective-plan", () => ({ readEffectivePlan: async () => h.plan }));
vi.mock("@/modules/wealth/services/fund-sizing-service", async (original) => ({
  ...(await original<typeof import("@/modules/wealth/services/fund-sizing-service")>()),
  setPeaceMonths: async (n: number) => {
    h.meses.push(n);
    return n;
  },
}));

import * as acciones from "@/modules/wealth/api/actions";
import * as monitor from "@/modules/wealth/api/monitor-actions";

/** Las que usan los fondos de emergencia y de paz, que son de todos los planes. */
const ABIERTAS = ["setPeaceMonthsAction"];

type Accion = (...args: unknown[]) => Promise<unknown>;
const TODAS = Object.entries({ ...acciones, ...monitor }) as [string, Accion][];
const CERRADAS = TODAS.filter(([nombre]) => !ABIERTAS.includes(nombre));

beforeEach(() => {
  h.plan = "ess";
  h.meses = [];
});

describe("acciones de Crecimiento", () => {
  it.each(CERRADAS)("%s rechaza con FORBIDDEN a «ess»", async (_nombre, accion) => {
    await expect(accion()).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("los meses del fondo de paz se guardan también con «ess»", async () => {
    await expect(acciones.setPeaceMonthsAction(4)).resolves.toEqual({ ok: true });
    expect(h.meses).toEqual([4]);
  });

  it.each(["esencial", "pro", "max", "progrupo", "wealth"])(
    "con «%s» pasa el chequeo y valida como siempre",
    async (plan) => {
      h.plan = plan;
      await expect(acciones.addHoldingAction({})).resolves.toMatchObject({ ok: false });
    },
  );
});
