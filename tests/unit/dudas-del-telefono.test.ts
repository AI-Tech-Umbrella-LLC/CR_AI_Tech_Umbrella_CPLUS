import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** «¿Es el mismo pago?» entre el toque de Apple Pay y una notificación. Datos inventados. */

const h = vi.hoisted(() => ({ base: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: "u-1" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => h.base }));
vi.mock("@/lib/household/active", async (original) => ({
  ...(await original<typeof import("@/lib/household/active")>()),
  householdMemberIds: async () => ["u-1", "u-2"],
}));

import type { EstadoDePago } from "@/lib/ingestion/dudas";
import { sonDosPagosAction, unirAvisoConPagoAction } from "@/modules/financial-base/api/v2-actions";
import { listMyPendingProposals } from "@/modules/financial-base/services/ingest-proposals-view";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const TOQUE = id(1);
const AVISO = id(2);

const fila = (over: FilaMem): FilaMem => ({
  user_id: "u-1",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 2500,
  currency: "CRC",
  occurred_on: "2026-12-27",
  card_last4: null,
  confidence: 0.9,
  bank_code: null,
  source_kind: "apple_wallet",
  status: "pending",
  pagos_distintos: null,
  merged_into: null,
  ...over,
});
const toque = (over: FilaMem = {}) =>
  fila({
    id: TOQUE,
    merchant: "Café Prueba",
    external_ref: "wallet:1",
    created_at: "2026-12-27T18:00:00Z",
    llego_por: ["toque"],
    ...over,
  });
const aviso = (over: FilaMem = {}) =>
  fila({
    id: AVISO,
    merchant: "OTRO NOMBRE",
    external_ref: "notificacion:app:1",
    created_at: "2026-12-27T18:01:00Z",
    llego_por: ["notificacion:app"],
    ...over,
  });
const gasto = (over: FilaMem = {}): FilaMem => ({
  id: TOQUE,
  user_id: "u-1",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 2500,
  currency: "CRC",
  occurred_on: "2026-12-27",
  merchant_or_source: "Café Prueba",
  description: null,
  origin: "apple_wallet",
  external_ref: "wallet:1",
  card_last4: null,
  bank_code: null,
  created_at: "2026-12-27T18:00:00Z",
  llego_por: ["toque"],
  ...over,
});

let base: BaseEnMemoria;
const montar = (cola: FilaMem[], transactions: FilaMem[] = []) => {
  base = baseEnMemoria({ ingest_proposals: cola, transactions });
  h.base = base;
};
const enCola = (x: string) => base.tablas.ingest_proposals!.find((f) => f.id === x)!;
const preguntas = async () =>
  Object.fromEntries(
    (await listMyPendingProposals()).map((p) => [p.id, p.possibleDuplicate?.duda?.pagoId ?? null]),
  );

beforeEach(() => montar([]));

const CASOS: [EstadoDePago, () => void][] = [
  ["pendiente", () => montar([toque(), aviso()])],
  ["registrado", () => montar([aviso()], [gasto()])],
  ["sin_monto", () => montar([toque({ amount: null, status: "sin_monto" }), aviso()])],
];

describe("se pregunta una vez por par", () => {
  it.each(CASOS)("pago %s: pregunta el aviso que llegó después", async (estado, preparar) => {
    preparar();
    const filas = await listMyPendingProposals();
    expect(filas.find((p) => p.id === AVISO)!.possibleDuplicate).toMatchObject({
      duda: { pagoId: TOQUE, estado },
      description: "Café Prueba",
    });
    expect(filas.find((p) => p.id === TOQUE)?.possibleDuplicate ?? null).toBeNull();
  });

  it("si la notificación llegó primero, pregunta el toque y dice que la avisó el teléfono", async () => {
    montar([toque({ created_at: "2026-12-27T18:02:00Z" }), aviso()]);
    const filas = await listMyPendingProposals();
    expect(filas.find((p) => p.id === TOQUE)!.possibleDuplicate).toMatchObject({
      duda: { pagoId: AVISO },
      porNotificacion: true,
    });
    expect(filas.find((p) => p.id === AVISO)!.possibleDuplicate).toBeNull();
  });

  it("aunque el correo del banco ya haya confirmado uno de los dos", async () => {
    montar([toque({ bank_code: "BAC" }), aviso()]);
    expect(await preguntas()).toEqual({ [TOQUE]: null, [AVISO]: TOQUE });
  });

  it("la compra de una persona que el banco le avisó a otra del hogar", async () => {
    montar([toque({ user_id: "u-2" }), aviso({ merchant: "CAFE PRUEBA" })]);
    expect(await preguntas()).toMatchObject({ [AVISO]: TOQUE });
  });

  it.each([
    ["otro monto", { amount: 2600 }],
    ["otra moneda", { currency: "USD" }],
    ["más de una hora", { created_at: "2026-12-27T19:01:00Z" }],
    ["el mismo camino", { llego_por: ["toque"] }],
    ["otra cuenta", { household_id: "hogar-2" }],
  ])("%s: no pregunta", async (_n, over) => {
    montar([toque(), aviso(over)]);
    expect(await preguntas()).toMatchObject({ [AVISO]: null });
  });

  it("con dos candidatos tampoco", async () => {
    montar([toque(), toque({ id: id(3), external_ref: "wallet:3" }), aviso()]);
    expect(await preguntas()).toMatchObject({ [AVISO]: null });
  });

  it("sin la columna, la bandeja sale igual y no pregunta", async () => {
    montar([toque(), aviso()]);
    base.fallarLectura = (_t, cols) =>
      cols.includes("llego_por") ? { code: "42703", message: "no existe" } : null;
    expect(await preguntas()).toEqual({ [TOQUE]: null, [AVISO]: null });
  });
});

describe("«Sí, es el mismo»", () => {
  it.each(CASOS)("pago %s: queda uno, con los dos caminos", async (estado, preparar) => {
    preparar();
    expect(await unirAvisoConPagoAction(AVISO, TOQUE, estado)).toEqual({ ok: true });
    expect(enCola(AVISO).status).toBe("merged");
    const pago = estado === "registrado" ? base.tablas.transactions![0]! : enCola(TOQUE);
    expect(pago).toMatchObject({ amount: 2500, llego_por: ["toque", "notificacion:app"] });
    if (estado !== "registrado") expect(pago.status).toBe("pending");
    // No lo confirmó el correo: el correo todavía se puede unir.
    expect(pago.bank_code).toBeNull();
  });

  it("el correo que ya se había unido al aviso sigue al pago", async () => {
    const correo = fila({
      id: id(5),
      source_kind: "bank_notification",
      bank_code: "BAC",
      status: "merged",
      merged_into_proposal: AVISO,
    });
    montar([toque(), aviso({ bank_code: "BAC" }), correo]);
    expect(await unirAvisoConPagoAction(AVISO, TOQUE, "pendiente")).toEqual({ ok: true });
    expect(enCola(id(5)).merged_into_proposal).toBe(TOQUE);
    expect(enCola(TOQUE).bank_code).toBe("BAC");
  });

  it("si el pago cambió en el medio, el aviso vuelve", async () => {
    montar([toque(), aviso()]);
    let primera = true;
    base.fallar = (_t, op) => {
      if (op !== "update" || !primera) return null;
      primera = false;
      enCola(TOQUE).status = "discarded";
      return null;
    };
    expect((await unirAvisoConPagoAction(AVISO, TOQUE, "pendiente")).ok).toBe(false);
    expect(enCola(AVISO).status).toBe("pending");
  });
});

describe("«No, son dos»", () => {
  it.each(CASOS)("pago %s: se recuerda y no se vuelve a preguntar", async (estado, preparar) => {
    preparar();
    expect(await sonDosPagosAction(AVISO, TOQUE, estado)).toEqual({ ok: true });
    expect(await preguntas()).toMatchObject({ [AVISO]: null });
    expect(enCola(AVISO).status).toBe("pending");
  });
});
