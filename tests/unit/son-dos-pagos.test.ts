import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** «No, son dos»: se recuerda por par, y ese par no se vuelve a preguntar ni se une solo. */

const h = vi.hoisted(() => ({ base: null as unknown, crear: vi.fn() }));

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
vi.mock("@/modules/financial-base/services/transaction-service", async (original) => ({
  ...(await original<typeof import("@/modules/financial-base/services/transaction-service")>()),
  createTransaction: h.crear,
}));

import type { EstadoDePago } from "@/lib/ingestion/dudas";
import {
  completarMontoAction,
  confirmIngestProposalAction,
  confirmIngestProposalsBatchAction,
  sonDosPagosAction,
} from "@/modules/financial-base/api/v2-actions";
import { listMyPendingProposals } from "@/modules/financial-base/services/ingest-proposals-view";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const AVISO = id(1);
const PAGO = id(2);
const OTRO_PAGO = id(3);

const fila = (over: FilaMem): FilaMem => ({
  user_id: "u-1",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 2500,
  currency: "CRC",
  occurred_on: "2026-12-10",
  confidence: 0.95,
  status: "pending",
  created_at: "2026-12-10T18:00:00Z",
  pagos_distintos: null,
  ...over,
});
const aviso = (over: FilaMem = {}) =>
  fila({
    id: AVISO,
    merchant: "COMERCIO DEL BANCO",
    card_last4: "4242",
    bank_code: "BAC",
    external_ref: "bac:1",
    source_kind: "bank_notification",
    ...over,
  });
const pagoEnCola = (over: FilaMem = {}) =>
  fila({
    id: PAGO,
    merchant: "Café Prueba",
    card_last4: null,
    bank_code: null,
    external_ref: "wallet:1",
    source_kind: "apple_wallet",
    ...over,
  });
const gasto = (over: FilaMem = {}): FilaMem => ({
  id: PAGO,
  user_id: "u-1",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 2500,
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
const preguntaEn = async (x: string) =>
  (await listMyPendingProposals()).find((p) => p.id === x)?.possibleDuplicate ?? null;

beforeEach(() => {
  h.crear.mockReset();
  h.crear.mockImplementation(async (i: Record<string, unknown>) => {
    const t = gasto({
      id: id(9),
      merchant_or_source: i.merchantOrSource ?? null,
      external_ref: i.externalRef ?? null,
      card_last4: i.cardLast4 ?? null,
      bank_code: i.bankCode ?? null,
      origin: i.origin,
      amount: i.amount,
      currency: i.currency,
    });
    base.tablas.transactions!.push(t);
    return { id: t.id, currency: i.currency, linkedKind: "none", linkedId: null };
  });
});

const CASOS: [EstadoDePago, () => void][] = [
  ["registrado", () => montar([aviso()], [gasto()])],
  ["pendiente", () => montar([aviso(), pagoEnCola()])],
  ["sin_monto", () => montar([aviso(), pagoEnCola({ amount: null, status: "sin_monto" })])],
];

describe("se recuerda el par", () => {
  it.each(CASOS)("pago %s: al volver a abrir, no pregunta", async (estado, preparar) => {
    preparar();
    expect(await preguntaEn(AVISO)).toMatchObject({ duda: { estado } });
    expect(await sonDosPagosAction(AVISO, PAGO, estado)).toEqual({ ok: true });
    expect(enCola(AVISO)).toMatchObject({ status: "pending", pagos_distintos: ["wallet:1"] });
    expect(await preguntaEn(AVISO)).toBeNull();
  });

  it("contestar dos veces guarda el par una vez", async () => {
    montar([aviso()], [gasto()]);
    await sonDosPagosAction(AVISO, PAGO, "registrado");
    await sonDosPagosAction(AVISO, PAGO, "registrado");
    expect(enCola(AVISO).pagos_distintos).toEqual(["wallet:1"]);
  });

  it("sigue recordado cuando el pago se confirma y pasa a ser un gasto con otro id", async () => {
    montar([aviso(), pagoEnCola()]);
    await sonDosPagosAction(AVISO, PAGO, "pendiente");
    expect(await confirmIngestProposalAction(PAGO)).toEqual({ ok: true });
    expect(await preguntaEn(AVISO)).toBeNull();
  });

  it("si el comercio falta, tampoco vuelve como «Parece el mismo que…»", async () => {
    montar([aviso({ merchant: null })], [gasto()]);
    await sonDosPagosAction(AVISO, PAGO, "registrado");
    expect(await preguntaEn(AVISO)).toBeNull();
  });

  it.each(["bac:1", null])("ni del otro lado, confirmado el aviso (referencia %s)", async (ref) => {
    montar([aviso({ merchant: null, external_ref: ref }), pagoEnCola()]);
    await sonDosPagosAction(AVISO, PAGO, "pendiente");
    expect(await confirmIngestProposalAction(AVISO)).toEqual({ ok: true });
    expect(await preguntaEn(PAGO)).toBeNull();
  });
});

describe("un par no esconde otro", () => {
  it("después aparece otro pago: por ese sí se pregunta", async () => {
    montar([aviso()], [gasto()]);
    await sonDosPagosAction(AVISO, PAGO, "registrado");
    base.tablas.transactions!.push(
      gasto({ id: OTRO_PAGO, external_ref: "wallet:2", merchant_or_source: "Otro Lugar" }),
    );
    expect(await preguntaEn(AVISO)).toMatchObject({ duda: { pagoId: OTRO_PAGO } });
  });

  it("y otro aviso puede ser el de ese pago", async () => {
    montar([aviso()], [gasto()]);
    await sonDosPagosAction(AVISO, PAGO, "registrado");
    base.tablas.ingest_proposals!.push(aviso({ id: id(4), external_ref: "bac:2" }));
    expect(await preguntaEn(AVISO)).toBeNull();
    expect(await preguntaEn(id(4))).toMatchObject({ duda: { pagoId: PAGO } });
  });

  it("un gasto anotado a mano que se parece sigue avisando", async () => {
    montar([aviso()], [gasto()]);
    await sonDosPagosAction(AVISO, PAGO, "registrado");
    base.tablas.transactions!.push(
      gasto({ id: OTRO_PAGO, origin: "manual", external_ref: null, merchant_or_source: null }),
    );
    expect(await preguntaEn(AVISO)).toMatchObject({ transactionId: OTRO_PAGO });
  });
});

describe("no se unen solos después de «No, son dos»", () => {
  // Sin comercio en el aviso, la unión automática los daría por el mismo.
  const cola = () => [aviso({ merchant: null }), pagoEnCola()];

  it("sin la respuesta, confirmar el pago se lleva el aviso (así era)", async () => {
    montar(cola());
    await confirmIngestProposalAction(PAGO);
    expect(enCola(AVISO).status).toBe("merged");
  });

  it("con la respuesta, el aviso sigue pendiente", async () => {
    montar(cola());
    await sonDosPagosAction(AVISO, PAGO, "pendiente");
    expect(await confirmIngestProposalAction(PAGO)).toEqual({ ok: true });
    expect(enCola(AVISO)).toMatchObject({ status: "pending" });
  });

  it("tampoco al escribir el mismo monto en un pago que llegó sin él", async () => {
    montar([aviso({ merchant: null }), pagoEnCola({ amount: null, status: "sin_monto" })]);
    await sonDosPagosAction(AVISO, PAGO, "sin_monto");
    expect(await completarMontoAction(PAGO, 2500, "CRC")).toEqual({ ok: true });
    expect(enCola(AVISO).status).toBe("pending");
  });

  it("otro aviso que sí es el suyo se une igual", async () => {
    montar([...cola(), aviso({ id: id(4), external_ref: "bac:2", merchant: "CAFE PRUEBA" })]);
    await sonDosPagosAction(AVISO, PAGO, "pendiente");
    await confirmIngestProposalAction(PAGO);
    expect(enCola(AVISO).status).toBe("pending");
    expect(enCola(id(4)).status).toBe("merged");
  });

  it("si no se puede leer lo respondido, no une", async () => {
    montar(cola());
    await sonDosPagosAction(AVISO, PAGO, "pendiente");
    base.fallarLectura = (_t, cols) =>
      cols.includes("pagos_distintos") ? { code: "57014", message: "corte" } : null;
    await confirmIngestProposalAction(PAGO);
    expect(enCola(AVISO).status).toBe("pending");
  });
});

describe("lo que no se guarda", () => {
  it("si la base falla, lo dice y no queda respondido", async () => {
    montar([aviso()], [gasto()]);
    base.fallar = () => ({ code: "57014", message: "corte" });
    expect(await sonDosPagosAction(AVISO, PAGO, "registrado")).toEqual({
      ok: false,
      message: "No pudimos guardar tu respuesta. Probá de nuevo.",
    });
    expect(await preguntaEn(AVISO)).toMatchObject({ duda: { pagoId: PAGO } });
  });

  it.each([
    ["un pago de otra cuenta", {}, { household_id: "hogar-2" }],
    ["un aviso de otra cuenta", { household_id: "hogar-2" }, {}],
    ["algo que no es de Apple Pay", {}, { source_kind: "bank_notification" }],
    ["un aviso ya resuelto", { status: "confirmed" }, {}],
  ])("%s", async (_n, delAviso, delPago) => {
    montar([aviso(delAviso), pagoEnCola(delPago)]);
    expect((await sonDosPagosAction(AVISO, PAGO, "pendiente")).ok).toBe(false);
    expect(enCola(AVISO).pagos_distintos).toBeNull();
  });

  it("el gasto de una persona de afuera del hogar", async () => {
    montar([aviso()], [gasto({ user_id: "u-9" })]);
    expect((await sonDosPagosAction(AVISO, PAGO, "registrado")).ok).toBe(false);
    expect(enCola(AVISO).pagos_distintos).toBeNull();
  });
});

describe("sin la migración 20261226000003", () => {
  const sinColumna = () => {
    base.fallarLectura = (_t, cols) =>
      cols.includes("pagos_distintos") ? { code: "42703", message: "no existe" } : null;
  };

  it("la bandeja funciona y pregunta como siempre", async () => {
    montar([aviso()], [gasto()]);
    sinColumna();
    expect(await preguntaEn(AVISO)).toMatchObject({ duda: { pagoId: PAGO } });
  });

  it("contestar vale por esa visita, como antes", async () => {
    montar([aviso()], [gasto()]);
    sinColumna();
    expect(await sonDosPagosAction(AVISO, PAGO, "registrado")).toEqual({ ok: true });
    expect(enCola(AVISO).pagos_distintos).toBeNull();
  });

  it("la unión automática de siempre sigue", async () => {
    montar([aviso({ merchant: "CAFE PRUEBA" }), pagoEnCola()]);
    sinColumna();
    await confirmIngestProposalAction(PAGO);
    expect(enCola(AVISO).status).toBe("merged");
  });
});

describe("registrar varios de un toque", () => {
  it("el pago de Apple Pay y el aviso del banco de la misma compra: entra uno y el otro pregunta", async () => {
    montar([pagoEnCola({ merchant: "CAFE PRUEBA" }), aviso({ merchant: "CAFE PRUEBA CR" })]);
    const r = await confirmIngestProposalsBatchAction([PAGO, AVISO]);
    expect(base.tablas.transactions).toHaveLength(1);
    // Se unen solos, o el segundo queda esperando la respuesta: nunca los dos registrados.
    expect(r.hechas).toBe(1);
    expect(["merged", "pending"]).toContain(enCola(AVISO).status);
  });

  it("al revés: primero el banco y después Apple Pay", async () => {
    montar([pagoEnCola({ merchant: "CAFE PRUEBA" }), aviso({ merchant: "CAFE PRUEBA CR" })]);
    const r = await confirmIngestProposalsBatchAction([AVISO, PAGO]);
    expect(base.tablas.transactions).toHaveLength(1);
    expect(r).toMatchObject({ ok: true, hechas: 1, fallidas: 0, pendientes: [PAGO] });
    expect(r.message).toContain("Decinos si es el mismo");
    expect(enCola(PAGO).status).toBe("pending");
  });

  it("dos avisos del banco iguales son dos compras: entran las dos", async () => {
    h.crear.mockImplementation(async (i: Record<string, unknown>) => {
      const t = gasto({
        id: id(7 + base.tablas.transactions!.length),
        origin: i.origin,
        bank_code: "BAC",
      });
      base.tablas.transactions!.push(t);
      return { id: t.id, currency: i.currency, linkedKind: "none", linkedId: null };
    });
    montar([aviso(), aviso({ id: OTRO_PAGO, external_ref: "bac:2" })]);
    expect(await confirmIngestProposalsBatchAction([AVISO, OTRO_PAGO])).toMatchObject({
      hechas: 2,
    });
  });
});
