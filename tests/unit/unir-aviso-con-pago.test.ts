import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** La duda entre un aviso del banco y un pago de Apple Pay, de la bandeja a la unión. */

const h = vi.hoisted(() => ({ base: null as unknown, crear: vi.fn(), revalidar: vi.fn() }));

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
}));
vi.mock("@/modules/financial-base/services/transaction-service", async (original) => ({
  ...(await original<typeof import("@/modules/financial-base/services/transaction-service")>()),
  createTransaction: h.crear,
}));

import type { EstadoDePago } from "@/lib/ingestion/dudas";
import {
  completarMontoAction,
  confirmIngestProposalAction,
  discardIngestProposalAction,
  unirAvisoConPagoAction,
} from "@/modules/financial-base/api/v2-actions";
import { listMyPendingProposals } from "@/modules/financial-base/services/ingest-proposals-view";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const AVISO = id(1);
const PAGO = id(2);

const fila = (over: FilaMem): FilaMem => ({
  user_id: "u-1",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 123456789.55,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant: "COMERCIO DEL BANCO",
  card_last4: "4242",
  confidence: 0.95,
  bank_code: "BAC",
  external_ref: "bac:1",
  source_kind: "bank_notification",
  status: "pending",
  created_at: "2026-12-10T18:00:00Z",
  ...over,
});
const aviso = (over: FilaMem = {}) => fila({ id: AVISO, ...over });
const pagoEnCola = (over: FilaMem = {}) =>
  fila({
    id: PAGO,
    user_id: "u-2",
    merchant: "Café Prueba",
    card_last4: null,
    confidence: 0.9,
    bank_code: null,
    external_ref: "wallet:1",
    source_kind: "apple_wallet",
    ...over,
  });
const sinMonto = (over: FilaMem = {}) =>
  pagoEnCola({ amount: null, currency: "USD", status: "sin_monto", ...over });
const gasto = (over: FilaMem = {}): FilaMem => ({
  id: PAGO,
  user_id: "u-2",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 123456789.55,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant_or_source: "Café Prueba",
  description: null,
  origin: "apple_wallet",
  external_ref: "wallet:1",
  card_last4: null,
  bank_code: null,
  created_at: "2026-12-10T17:30:00Z",
  ...over,
});

let base: BaseEnMemoria;
function montar(cola: FilaMem[], transactions: FilaMem[] = []) {
  base = baseEnMemoria({ ingest_proposals: cola, transactions });
  h.base = base;
}
const enCola = (x: string) => base.tablas.ingest_proposals!.find((f) => f.id === x)!;
const elGasto = () => base.tablas.transactions![0]!;
const pregunta = async () =>
  (await listMyPendingProposals()).find((p) => p.id === AVISO)?.possibleDuplicate ?? null;

beforeEach(() => {
  h.crear.mockReset();
  h.revalidar.mockReset();
});

/** Los tres lugares donde puede estar el pago. */
const CASOS: [EstadoDePago, () => void][] = [
  ["registrado", () => montar([aviso()], [gasto()])],
  ["pendiente", () => montar([aviso(), pagoEnCola()])],
  ["sin_monto", () => montar([aviso(), sinMonto()])],
];

describe("la bandeja pregunta", () => {
  it.each(CASOS)("pago %s: la fila del aviso trae la duda", async (estado, preparar) => {
    preparar();
    expect(await pregunta()).toEqual({
      duda: { pagoId: PAGO, estado },
      description: "Café Prueba",
      amount: estado === "sin_monto" ? null : 123456789.55,
      currency: estado === "sin_monto" ? "USD" : "CRC",
      occurredOn: "2026-12-10",
    });
  });

  it.each([
    ["otro hogar", {}, { household_id: "hogar-2" }],
    ["otra moneda", { currency: "USD" }, {}],
    ["otro monto", { amount: 10 }, {}],
    ["un ingreso", { kind: "ingreso" }, {}],
    ["un gasto que ya recibió su aviso", {}, { bank_code: "BAC" }],
    ["una persona fuera del hogar", {}, { user_id: "u-9" }],
  ])("%s no pregunta", async (_n, delAviso, delGasto) => {
    montar([aviso(delAviso)], [gasto(delGasto)]);
    expect(await pregunta()).toBeNull();
  });

  it("lo mismo anotado a mano con otro nombre: pregunta, para no dejarlo dos veces", async () => {
    montar([aviso()], [gasto({ origin: "manual", merchant_or_source: "Almuerzo" })]);
    expect(await pregunta()).toMatchObject({ transactionId: PAGO, description: "Almuerzo" });
  });

  it("dos candidatos no pregunta", async () => {
    montar([aviso()], [gasto(), gasto({ id: id(3), merchant_or_source: "Otro lugar" })]);
    expect(await pregunta()).toBeNull();
  });

  it("si es otra tarjeta y el comercio se parece, pregunta por Apple Pay y no dos veces", async () => {
    montar([aviso()], [gasto({ merchant_or_source: "Comercio del Banco", card_last4: "1111" })]);
    expect(await pregunta()).toMatchObject({ duda: { estado: "registrado" } });
  });

  it("un movimiento anotado a mano que se parece en todo manda sobre la duda", async () => {
    montar(
      [aviso(), pagoEnCola()],
      [gasto({ id: id(3), origin: "manual", merchant_or_source: "Comercio del Banco" })],
    );
    expect(await pregunta()).toMatchObject({ transactionId: id(3) });
  });

  it("si la lectura queda a medias, no pregunta y la bandeja sigue", async () => {
    montar([aviso()], [gasto()]);
    const real = base.from.bind(base);
    base.from = (t) => {
      if (t === "transactions") throw new Error("bd");
      return real(t);
    };
    const lista = await listMyPendingProposals();
    expect(lista).toHaveLength(1);
    expect(lista[0]!.possibleDuplicate).toBeNull();
  });
});

describe("«Sí, es el mismo»", () => {
  it("con un gasto registrado: el gasto gana banco y tarjeta, y no cambia su monto", async () => {
    montar([aviso()], [gasto()]);
    expect(await unirAvisoConPagoAction(AVISO, PAGO, "registrado")).toEqual({ ok: true });
    expect(elGasto()).toMatchObject({
      amount: 123456789.55,
      bank_code: "BAC",
      card_last4: "4242",
      external_ref: "wallet:1",
      merchant_or_source: "Café Prueba",
    });
    expect(enCola(AVISO)).toMatchObject({ status: "merged", merged_into: PAGO });
    expect(h.revalidar).toHaveBeenCalledWith("/m/transacciones");
  });

  it("con un pago pendiente: sigue pendiente, con banco y tarjeta", async () => {
    montar([aviso(), pagoEnCola()]);
    expect(await unirAvisoConPagoAction(AVISO, PAGO, "pendiente")).toEqual({ ok: true });
    expect(enCola(PAGO)).toMatchObject({
      status: "pending",
      amount: 123456789.55,
      bank_code: "BAC",
      card_last4: "4242",
      merchant: "Café Prueba",
    });
    expect(enCola(AVISO)).toMatchObject({ status: "merged", merged_into_proposal: PAGO });
  });

  it("con un pago sin monto: recibe monto y moneda, y pasa a «Por revisar»", async () => {
    montar([aviso(), sinMonto({ card_last4: "1111" })]);
    expect(await unirAvisoConPagoAction(AVISO, PAGO, "sin_monto")).toEqual({ ok: true });
    expect(enCola(PAGO)).toMatchObject({
      status: "pending",
      amount: 123456789.55,
      currency: "CRC",
      confidence: 0.95,
      bank_code: "BAC",
      card_last4: "1111",
    });
    expect(enCola(AVISO)).toMatchObject({ status: "merged", merged_into_proposal: PAGO });
  });

  it.each(CASOS)("pago %s: doble toque une una sola vez y no crea gastos", async (estado, prep) => {
    prep();
    const r = await Promise.all([
      unirAvisoConPagoAction(AVISO, PAGO, estado),
      unirAvisoConPagoAction(AVISO, PAGO, estado),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(enCola(AVISO).status).toBe("merged");
    expect(h.crear).not.toHaveBeenCalled();
  });

  it.each(CASOS)(
    "pago %s: si falla la marca del aviso, sigue pendiente y el pago vuelve a como estaba",
    async (estado, preparar) => {
      preparar();
      const antes = structuredClone(estado === "registrado" ? elGasto() : enCola(PAGO));
      base.fallar = (_t, op, datos) =>
        op === "update" && datos.status === "merged" ? { code: "57014", message: "corte" } : null;
      expect((await unirAvisoConPagoAction(AVISO, PAGO, estado)).ok).toBe(false);
      expect(enCola(AVISO).status).toBe("pending");
      expect(estado === "registrado" ? elGasto() : enCola(PAGO)).toEqual(antes);
      // La pregunta sigue ahí para volver a contestarla.
      base.fallar = () => null;
      expect(await pregunta()).toMatchObject({ duda: { estado } });
    },
  );

  it("si la persona escribió el monto un momento antes, no se pisa", async () => {
    montar([aviso(), sinMonto()]);
    base.fallar = (_t, op, datos) => {
      if (op === "update" && datos.amount === 123456789.55) {
        Object.assign(enCola(PAGO), { status: "confirmed", amount: 3000 });
      }
      return null;
    };
    expect((await unirAvisoConPagoAction(AVISO, PAGO, "sin_monto")).ok).toBe(false);
    expect(enCola(PAGO)).toMatchObject({ status: "confirmed", amount: 3000 });
    expect(enCola(AVISO).status).toBe("pending");
  });

  it.each([
    ["de otro hogar", {}, { household_id: "hogar-2" }],
    ["con otro monto", { amount: 10 }, {}],
    ["que ya no espera aviso", {}, { bank_code: "BCR" }],
    ["que no es de Apple Pay", {}, { source_kind: "bank_notification" }],
  ])("la pantalla no puede unir un pago %s", async (_n, delAviso, delPago) => {
    montar([aviso(delAviso), pagoEnCola(delPago)]);
    const antes = structuredClone(base.tablas.ingest_proposals);
    expect((await unirAvisoConPagoAction(AVISO, PAGO, "pendiente")).ok).toBe(false);
    expect(base.tablas.ingest_proposals).toEqual(antes);
  });

  it("un aviso que ya se resolvió no se une", async () => {
    montar([aviso({ status: "confirmed" })], [gasto()]);
    const r = await unirAvisoConPagoAction(AVISO, PAGO, "registrado");
    expect(r).toEqual({ ok: false, message: "Ese movimiento ya no está disponible." });
    expect(elGasto().bank_code).toBeNull();
  });
});

describe("ningún gasto se pierde alrededor de la duda", () => {
  beforeEach(() => {
    h.crear.mockImplementation(async (i: { currency: string }) => {
      base.tablas.transactions!.push({ id: "t-nuevo", ...i });
      return { id: "t-nuevo", currency: i.currency, linkedKind: "none", linkedId: null };
    });
  });

  it("«No, son dos» y escribir el mismo monto: el aviso de la otra tarjeta sigue pendiente", async () => {
    montar([
      aviso({ merchant: "CAFE PRUEBA", amount: 2500 }),
      sinMonto({ card_last4: "1111", currency: "CRC" }),
    ]);
    expect(await completarMontoAction(PAGO, 2500, "CRC")).toEqual({ ok: true });
    expect(h.crear).toHaveBeenCalledTimes(1);
    expect(enCola(AVISO).status).toBe("pending");
  });

  it("un pago que ya recibió su aviso no se lleva un segundo al confirmarlo", async () => {
    montar([aviso({ merchant: "CAFE PRUEBA" }), pagoEnCola({ bank_code: "BAC" })]);
    expect(await confirmIngestProposalAction(PAGO)).toEqual({ ok: true });
    expect(enCola(AVISO).status).toBe("pending");
  });

  it("dos cafés iguales por Apple Pay: confirmar uno deja el otro pendiente", async () => {
    montar([pagoEnCola(), pagoEnCola({ id: id(3), external_ref: "wallet:2" })]);
    expect(await confirmIngestProposalAction(PAGO)).toEqual({ ok: true });
    expect(enCola(id(3)).status).toBe("pending");
  });

  it("al confirmar un pago de Apple Pay, su aviso claro se sigue uniendo solo", async () => {
    montar([aviso({ merchant: "CAFE PRUEBA" }), pagoEnCola()]);
    expect(await confirmIngestProposalAction(PAGO)).toEqual({ ok: true });
    expect(enCola(AVISO)).toMatchObject({ status: "merged", merged_into: "t-nuevo" });
  });

  it.each([
    ["pendiente", pagoEnCola()],
    ["sin_monto", sinMonto()],
  ] as const)("pago %s descartado mientras se une: el aviso vuelve", async (estado, p) => {
    montar([aviso(), p]);
    base.fallar = (_t, op, datos) => {
      if (op === "update" && datos.status === "merged") enCola(PAGO).status = "discarded";
      return null;
    };
    expect((await unirAvisoConPagoAction(AVISO, PAGO, estado)).ok).toBe(false);
    expect(enCola(AVISO)).toMatchObject({ status: "pending", merged_into_proposal: null });
  });

  it("descartar después el pago unido devuelve el aviso", async () => {
    montar([aviso(), pagoEnCola()]);
    await unirAvisoConPagoAction(AVISO, PAGO, "pendiente");
    await discardIngestProposalAction(PAGO);
    expect(enCola(AVISO).status).toBe("pending");
  });

  it("un pago que ya tiene un aviso unido, sin banco anotado todavía, no se pregunta ni se une", async () => {
    const unido = aviso({ id: id(4), external_ref: "bac:2", status: "merged", bank_code: null });
    montar([aviso(), pagoEnCola(), { ...unido, merged_into_proposal: PAGO }]);
    expect(await pregunta()).toBeNull();
    expect((await unirAvisoConPagoAction(AVISO, PAGO, "pendiente")).ok).toBe(false);
    expect(enCola(AVISO).status).toBe("pending");
  });

  it.each(CASOS)(
    "pago %s: si la marca se guardó pero la respuesta se cortó, queda unido",
    async (estado, prep) => {
      prep();
      base.fallar = (_t, op, datos) => {
        if (op !== "update" || datos.status !== "merged") return null;
        Object.assign(enCola(AVISO), datos);
        return { code: "08006", message: "corte" };
      };
      expect(await unirAvisoConPagoAction(AVISO, PAGO, estado)).toEqual({ ok: true });
      if (estado !== "registrado") expect(enCola(PAGO).amount).toBe(123456789.55);
      else expect(elGasto().bank_code).toBe("BAC");
    },
  );
});
