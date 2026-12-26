import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/base-en-memoria";

/** «Entraron solos»: la lista y «Deshacer», con el borrado de siempre (`deleteTransaction`). */

const h = vi.hoisted(() => ({ base: null as unknown, revertir: vi.fn(), revalidar: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidar }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: "u-1" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => h.base }));
vi.mock("@/lib/household/active", async (original) => ({
  ...(await original<typeof import("@/lib/household/active")>()),
  householdMemberIds: async () => ["u-1", "u-2"],
  householdWriteScope: async () => ["u-1", "u-2"],
  getActiveHouseholdId: async () => "hogar-1",
}));
vi.mock("@/modules/financial-base/services/linked-transaction-service", () => ({
  reverseLinkedTransaction: h.revertir,
  propagateLinkedTransaction: vi.fn(),
  deleteLinkedTransaction: vi.fn(),
  linkExistingTransaction: vi.fn(),
}));
vi.mock("@/modules/financial-base/services/categories-service", async (original) => ({
  ...(await original<typeof import("@/modules/financial-base/services/categories-service")>()),
  getCategoryNameMap: async () => ({ "cat-1": "Restaurantes" }),
}));

import {
  confirmIngestProposalAction,
  deshacerRegistroSoloAction,
} from "@/modules/financial-base/api/v2-actions";
import { listRegistradosSolos } from "@/modules/financial-base/services/registro-solo-service";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const AVISO = id(1);
const GASTO = id(2);
const haceDias = (d: number) => new Date(Date.now() - d * 24 * 60 * 60_000).toISOString();

const aviso = (over: FilaMem = {}): FilaMem => ({
  id: AVISO,
  user_id: "u-2",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 123456789.55,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant: "CAFE PRUEBA",
  card_last4: "4242",
  confidence: 0.95,
  bank_code: "BAC",
  external_ref: "bac:1",
  source_kind: "bank_notification",
  status: "confirmed",
  merged_into: GASTO,
  registrado_solo_at: haceDias(1),
  created_at: haceDias(1),
  ...over,
});
const gasto = (over: FilaMem = {}): FilaMem => ({
  id: GASTO,
  user_id: "u-2",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 123456789.55,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant_or_source: "CAFE PRUEBA",
  category_id: "cat-1",
  linked_kind: "none",
  linked_id: null,
  counts_in_budget: true,
  ...over,
});

let base: BaseEnMemoria;
function montar(avisos: FilaMem[] = [aviso()], transactions: FilaMem[] = [gasto()]) {
  base = baseEnMemoria({ ingest_proposals: avisos, transactions });
  h.base = base;
}
const elAviso = () => base.tablas.ingest_proposals!.find((f) => f.id === AVISO)!;
const gastos = () => base.tablas.transactions!.map((f) => f.id);

beforeEach(() => {
  h.revertir.mockReset();
  h.revalidar.mockReset();
  montar();
});

describe("listRegistradosSolos", () => {
  it("muestra el gasto como está hoy, con su sobre", async () => {
    montar([aviso()], [gasto({ merchant_or_source: "Café Prueba" })]);
    expect(await listRegistradosSolos()).toEqual([
      {
        id: AVISO,
        merchant: "Café Prueba",
        amount: 123456789.55,
        currency: "CRC",
        occurredOn: "2026-12-10",
        sobre: "Restaurantes",
      },
    ]);
  });

  it("solo los de los últimos 7 días, más recientes primero", async () => {
    montar(
      [
        aviso({ id: id(3), merged_into: id(4), registrado_solo_at: haceDias(6) }),
        aviso(),
        aviso({ id: id(5), merged_into: id(6), registrado_solo_at: haceDias(8) }),
        aviso({ id: id(7), merged_into: id(8), registrado_solo_at: null }),
      ],
      [gasto(), gasto({ id: id(4) }), gasto({ id: id(6) }), gasto({ id: id(8) })],
    );
    expect((await listRegistradosSolos()).map((s) => s.id)).toEqual([AVISO, id(3)]);
  });

  it("si el gasto ya se borró, no lo muestra", async () => {
    montar([aviso({ merged_into: null })], []);
    expect(await listRegistradosSolos()).toEqual([]);
  });

  it("sin la migración, lista vacía", async () => {
    const error = { code: "42703" };
    const q = {
      select: () => q,
      eq: () => q,
      gte: () => q,
      order: async () => ({ data: null, error }),
    };
    h.base = { from: () => q };
    expect(await listRegistradosSolos()).toEqual([]);
  });
});

describe("deshacerRegistroSoloAction", () => {
  it("borra el gasto y el aviso vuelve a «Por revisar» con sus datos", async () => {
    expect(await deshacerRegistroSoloAction(AVISO)).toEqual({ ok: true });
    expect(gastos()).toEqual([]);
    expect(elAviso()).toMatchObject({
      status: "pending",
      registrado_solo_at: null,
      merged_into: null,
      amount: 123456789.55,
      merchant: "CAFE PRUEBA",
      external_ref: "bac:1",
    });
    expect(h.revalidar).toHaveBeenCalledWith("/transacciones");
    expect(h.revalidar).toHaveBeenCalledWith("/m/transacciones");
  });

  it("doble toque: se deshace una sola vez", async () => {
    let borrados = 0;
    base.fallar = (tabla, op) => {
      if (tabla === "transactions" && op === "delete") borrados += 1;
      return null;
    };
    const r = await Promise.all([
      deshacerRegistroSoloAction(AVISO),
      deshacerRegistroSoloAction(AVISO),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(borrados).toBe(1);
    expect(elAviso().status).toBe("pending");
  });

  it("si después lo vinculó con una deuda, el borrado revierte también eso", async () => {
    montar([aviso()], [gasto({ linked_kind: "debt", linked_id: "d-1" })]);
    expect(await deshacerRegistroSoloAction(AVISO)).toEqual({ ok: true });
    expect(h.revertir).toHaveBeenCalledTimes(1);
    expect(h.revertir.mock.calls[0]![0]).toMatchObject({ transactionId: GASTO, linkedId: "d-1" });
  });

  it("si el gasto ya no existe, el aviso igual vuelve", async () => {
    montar([aviso({ merged_into: null })], []);
    expect(await deshacerRegistroSoloAction(AVISO)).toEqual({ ok: true });
    expect(elAviso()).toMatchObject({ status: "pending", registrado_solo_at: null });
  });

  it.each([
    [
      "la base no deja borrar",
      () => {
        base.fallar = (tabla, op) =>
          tabla === "transactions" && op === "delete" ? { code: "42501", message: "no" } : null;
      },
    ],
    [
      "no se pudo revertir el vínculo",
      () => {
        montar([aviso()], [gasto({ linked_kind: "goal", linked_id: "g-1" })]);
        h.revertir.mockRejectedValue(new Error("bd"));
      },
    ],
  ])("si %s, todo queda como estaba", async (_n, romper) => {
    romper();
    const antes = { ...elAviso() };
    expect(await deshacerRegistroSoloAction(AVISO)).toEqual({
      ok: false,
      message: "No pudimos deshacerlo. Probá de nuevo.",
    });
    expect(gastos()).toEqual([GASTO]);
    expect(elAviso()).toEqual(antes);
  });

  it("un corte al devolver el aviso se reintenta", async () => {
    let cortes = 0;
    base.fallar = (_t, op, datos) =>
      op === "update" && datos.status === "pending" && cortes++ === 0
        ? { code: "08006", message: "corte" }
        : null;
    expect(await deshacerRegistroSoloAction(AVISO)).toEqual({ ok: true });
    expect(elAviso().status).toBe("pending");
  });

  it("si no se puede devolver el aviso, dice qué revisar en vez de invitar a reintentar", async () => {
    base.fallar = (_t, op, datos) =>
      op === "update" && datos.status === "pending" ? { code: "08006", message: "corte" } : null;
    const r = await deshacerRegistroSoloAction(AVISO);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("anotalo a mano");
  });

  it.each([
    ["uno que confirmó la persona", { registrado_solo_at: null }],
    ["uno que sigue pendiente", { status: "pending" }],
  ])("no toca %s", async (_n, over) => {
    montar([aviso(over)]);
    expect((await deshacerRegistroSoloAction(AVISO)).ok).toBe(false);
    expect(gastos()).toEqual([GASTO]);
  });

  it("un id que no es un id no llega a la base", async () => {
    expect((await deshacerRegistroSoloAction("x")).ok).toBe(false);
    expect(gastos()).toEqual([GASTO]);
  });
});

it("confirmar a mano deja anotado qué gasto salió del aviso, sin marcarlo como automático", async () => {
  montar([aviso({ status: "pending", merged_into: null, registrado_solo_at: null })], []);
  expect(await confirmIngestProposalAction(AVISO)).toEqual({ ok: true });
  expect(gastos()).toHaveLength(1);
  expect(elAviso()).toMatchObject({ status: "confirmed", merged_into: gastos()[0] });
  expect(elAviso().registrado_solo_at).toBeNull();
});
