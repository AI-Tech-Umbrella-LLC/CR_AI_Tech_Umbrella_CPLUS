import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/**
 * El aviso del banco frente a un pago de Apple Wallet que llegó sin monto, o que ya es un gasto
 * registrado. Corre con el almacén real (`almacenPropuestas`) sobre una base en memoria.
 */

const h = vi.hoisted(() => ({
  crear: vi.fn(),
  regla: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "hogar-1",
  householdMemberIds: async () => ["u-correo", "u-pago"],
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  createTransaction: h.crear,
}));
vi.mock("@/modules/financial-base/services/rules-service", () => ({
  findMatchingRuleForUser: h.regla,
}));

import { almacenPropuestas } from "@/lib/ingestion/email/run-poll";
import {
  almacenDescarte,
  descartarPropuesta,
  guardarAvisos,
} from "@/lib/ingestion/email/une-wallet";
import type { RawMovement } from "@/lib/ingestion/types";

// El correo es de una persona del hogar; el pago lo hizo la otra.
const DUENO = { userId: "u-correo", householdId: "hogar-1" };

function pago(id: string, over: FilaMem = {}): FilaMem {
  return {
    id,
    user_id: "u-pago",
    household_id: "hogar-1",
    kind: "gasto",
    amount: null,
    currency: "CRC",
    occurred_on: "2026-12-10",
    merchant: "Café Prueba",
    source_kind: "apple_wallet",
    status: "sin_monto",
    external_ref: `wallet:${id}`,
    card_last4: null,
    bank_code: null,
    confidence: 0.9,
    created_at: "2026-12-10T10:00:00Z",
    ...over,
  };
}

function gasto(id: string, over: FilaMem = {}): FilaMem {
  return {
    id,
    user_id: "u-pago",
    household_id: "hogar-1",
    kind: "gasto",
    amount: 2500,
    currency: "CRC",
    occurred_on: "2026-12-10",
    merchant_or_source: "Café Prueba",
    origin: "apple_wallet",
    card_last4: null,
    bank_code: null,
    created_at: "2026-12-10T10:00:00Z",
    ...over,
  };
}

function aviso(ref: string, over: Partial<RawMovement> = {}): RawMovement {
  return {
    kind: "gasto",
    amount: 2500,
    currency: "CRC",
    occurredOn: "2026-12-10",
    merchant: "CAFE PRUEBA",
    description: "Compra",
    sourceKind: "bank_notification",
    bankCode: "BAC",
    confidence: 0.95,
    externalRef: ref,
    cardLast4: "4242",
    rawText: null,
    ...over,
  } as RawMovement;
}

function montar(tablas: Record<string, FilaMem[]>) {
  const base = baseEnMemoria(tablas);
  const db = base as never;
  const almacen = almacenPropuestas(db);
  const cola = () => base.tablas.ingest_proposals ?? [];
  return {
    base,
    db,
    guardar: (...ms: RawMovement[]) => guardarAvisos(ms, DUENO, almacen),
    fila: (id: string) => cola().find((f) => f.id === id)!,
    deRef: (ref: string) => cola().find((f) => f.external_ref === ref)!,
    pendientes: () => cola().filter((f) => f.status === "pending"),
  };
}

beforeEach(() => {
  h.crear.mockReset().mockResolvedValue({ id: "txn-1" });
  h.regla.mockReset().mockResolvedValue(null);
});

describe("el aviso le pone el monto a un pago sin monto", () => {
  it("queda un solo pendiente, con el monto del banco y el comercio y la fecha del pago", async () => {
    const m = montar({ ingest_proposals: [pago("p-1")] });
    const r = await m.guardar(
      aviso("bac:1", {
        amount: 123456789.55,
        occurredOn: "2026-12-11",
        merchant: "CAFE PRUEBA SJ",
      }),
    );
    expect(r).toEqual({ inserted: 0, duplicated: 0, unidos: 0, completados: 1, registrados: 0 });
    expect(m.pendientes()).toHaveLength(1);
    expect(m.fila("p-1")).toMatchObject({
      status: "pending",
      amount: 123456789.55,
      currency: "CRC",
      card_last4: "4242",
      bank_code: "BAC",
      confidence: 0.95,
      merchant: "Café Prueba",
      occurred_on: "2026-12-10",
      user_id: "u-pago",
    });
    expect(m.deRef("bac:1")).toMatchObject({ status: "merged", merged_into_proposal: "p-1" });
    expect(h.crear).not.toHaveBeenCalled();
  });

  it("dos pagos y dos avisos: cada uno con el suyo, el más viejo primero", async () => {
    const m = montar({
      ingest_proposals: [
        pago("p-tarde", { created_at: "2026-12-10T15:00:00Z" }),
        pago("p-temprano", { created_at: "2026-12-10T08:00:00Z" }),
      ],
    });
    const r = await m.guardar(aviso("bac:1", { amount: 1000 }), aviso("bac:2", { amount: 2000 }));
    expect(r.completados).toBe(2);
    expect(m.fila("p-temprano").amount).toBe(1000);
    expect(m.fila("p-tarde").amount).toBe(2000);
    expect(m.pendientes()).toHaveLength(2);
  });

  it("gana el de la misma fecha aunque el de la víspera sea más viejo", async () => {
    const m = montar({
      ingest_proposals: [
        pago("p-ayer", { occurred_on: "2026-12-09", created_at: "2026-12-09T10:00:00Z" }),
        pago("p-hoy"),
      ],
    });
    await m.guardar(aviso("bac:1"));
    expect(m.fila("p-hoy").status).toBe("pending");
    expect(m.fila("p-ayer").status).toBe("sin_monto");
  });

  it.each([
    ["otro comercio", {}, { merchant: "LIBRERIA EJEMPLO" }],
    ["un aviso sin comercio", {}, { merchant: null }],
    ["un ingreso", {}, { kind: "ingreso" as const }],
    ["dos días de diferencia", {}, { occurredOn: "2026-12-12" }],
    ["una persona de otro hogar", { household_id: "hogar-2" }, {}],
    ["otra tarjeta", { card_last4: "1111" }, {}],
    ["un pago que la persona ya descartó", { status: "discarded" }, {}],
  ])("%s no completa: el aviso queda pendiente", async (_n, delPago, delAviso) => {
    const m = montar({ ingest_proposals: [pago("p-1", delPago)] });
    const r = await m.guardar(aviso("bac:1", delAviso));
    expect(r).toEqual({ inserted: 1, duplicated: 0, unidos: 0, completados: 0, registrados: 0 });
    expect(m.fila("p-1").amount).toBeNull();
    expect(m.deRef("bac:1").status).toBe("pending");
  });

  it.each([
    ["la misma tarjeta", "4242", "4242"],
    ["el pago sin tarjeta", null, "4242"],
    ["el aviso sin tarjeta", "1111", null],
  ])("con %s sí se completa", async (_n, delPago, delAviso) => {
    const m = montar({ ingest_proposals: [pago("p-1", { card_last4: delPago })] });
    const r = await m.guardar(aviso("bac:1", { cardLast4: delAviso }));
    expect(r.completados).toBe(1);
    expect(m.fila("p-1")).toMatchObject({ amount: 2500, card_last4: delAviso ?? delPago });
  });

  it("dos personas del hogar en el mismo comercio: cada aviso va al pago de su tarjeta", async () => {
    const m = montar({
      ingest_proposals: [
        pago("p-a", { card_last4: "1111", created_at: "2026-12-10T08:00:00Z" }),
        pago("p-b", { card_last4: "4242", user_id: "u-correo" }),
      ],
    });
    await m.guardar(aviso("bac:1"));
    expect(m.fila("p-a").status).toBe("sin_monto");
    expect(m.fila("p-b")).toMatchObject({ status: "pending", amount: 2500 });
  });

  it("no pisa el monto que la persona escribió justo antes", async () => {
    const m = montar({ ingest_proposals: [pago("p-1")] });
    m.base.fallar = (_t, op, datos) => {
      // Entre la lectura y el reclamo, la persona guardó su monto.
      if (op === "update" && datos.amount === 2500) {
        Object.assign(m.fila("p-1"), { status: "confirmed", amount: 3000 });
      }
      return null;
    };
    const r = await m.guardar(aviso("bac:1"));
    expect(m.fila("p-1").amount).toBe(3000);
    expect(r).toMatchObject({ inserted: 1, completados: 0, registrados: 0 });
  });

  it("si marcar el aviso falla después del reclamo, el aviso sigue pendiente", async () => {
    h.regla.mockResolvedValue({ suggestedCategoryId: "cat", suggestedAccountId: null });
    const m = montar({
      ingest_proposals: [pago("p-1")],
      user_settings: [
        { user_id: "u-pago", wallet_import_enabled: true, wallet_auto_confirm: true },
      ],
    });
    m.base.fallar = (_t, op, datos) =>
      op === "update" && datos.status === "merged" ? { code: "57014", message: "corte" } : null;
    const r = await m.guardar(aviso("bac:1"));
    expect(r).toMatchObject({ inserted: 1, completados: 1, registrados: 0 });
    // El gasto se registró; queda un pendiente de más, nunca uno de menos.
    expect(h.crear).toHaveBeenCalledTimes(1);
    expect(m.pendientes().map((f) => f.external_ref)).toEqual(["bac:1"]);
  });

  it("si el aviso no se puede guardar, no se reclama nada", async () => {
    const m = montar({ ingest_proposals: [pago("p-1")] });
    m.base.fallar = (_t, op) => (op === "insert" ? { code: "08006", message: "corte" } : null);
    const r = await m.guardar(aviso("bac:1"));
    expect(r).toEqual({ inserted: 0, duplicated: 0, unidos: 0, completados: 0, registrados: 0 });
    expect(m.fila("p-1").status).toBe("sin_monto");
  });

  it("descartar el pago completado devuelve el aviso a «Por revisar»", async () => {
    const m = montar({ ingest_proposals: [pago("p-1")] });
    await m.guardar(aviso("bac:1"));
    await descartarPropuesta("p-1", almacenDescarte(m.db, { warn: vi.fn() }));
    expect(m.pendientes().map((f) => f.external_ref)).toEqual(["bac:1"]);
  });

  it("un pago sin monto se puede descartar; uno ya confirmado, no", async () => {
    const m = montar({
      ingest_proposals: [pago("p-1"), pago("p-2", { status: "confirmed", amount: 1 })],
    });
    const descarte = almacenDescarte(m.db, { warn: vi.fn() });
    expect(await descartarPropuesta("p-1", descarte)).toEqual({ ok: true, liberados: 0 });
    expect(m.fila("p-1").status).toBe("discarded");
    expect(await descartarPropuesta("p-2", descarte)).toEqual({ ok: false, liberados: 0 });
  });
});

describe("el gasto de Wallet ya está registrado", () => {
  it("el aviso claro se une solo y le deja el banco y la tarjeta", async () => {
    const m = montar({ transactions: [gasto("t-1")] });
    const r = await m.guardar(aviso("bac:1"));
    expect(r).toEqual({ inserted: 0, duplicated: 0, unidos: 1, completados: 0, registrados: 0 });
    expect(m.base.tablas.transactions![0]).toMatchObject({ bank_code: "BAC", card_last4: "4242" });
    expect(m.deRef("bac:1")).toMatchObject({ status: "merged", merged_into: "t-1" });
  });

  it("dos cafés iguales y dos avisos: uno a cada uno; el tercero queda pendiente", async () => {
    const m = montar({ transactions: [gasto("t-1"), gasto("t-2")] });
    const r = await m.guardar(aviso("bac:1"), aviso("bac:2"), aviso("bac:3"));
    expect(r).toEqual({ inserted: 1, duplicated: 0, unidos: 2, completados: 0, registrados: 0 });
    const destinos = [m.deRef("bac:1").merged_into, m.deRef("bac:2").merged_into];
    expect(destinos).toEqual(["t-1", "t-2"]);
    expect(m.pendientes().map((f) => f.external_ref)).toEqual(["bac:3"]);
  });

  it.each([
    ["otra fecha", {}, { occurredOn: "2026-12-11" }],
    ["otro comercio", {}, { merchant: "LIBRERIA EJEMPLO" }],
    ["otro monto", {}, { amount: 2501 }],
    ["otra moneda", {}, { currency: "USD" }],
    ["un gasto sin comercio", { merchant_or_source: null }, {}],
    ["un aviso sin banco", {}, { bankCode: null }],
    ["otra tarjeta", { card_last4: "1111" }, {}],
    ["un gasto que no vino de Wallet", { origin: "manual" }, {}],
    ["un gasto de otro hogar", { household_id: "hogar-2" }, {}],
  ])("%s: el aviso queda pendiente", async (_n, delGasto, delAviso) => {
    const m = montar({ transactions: [gasto("t-1", delGasto)] });
    const r = await m.guardar(aviso("bac:1", delAviso));
    expect(r).toMatchObject({ inserted: 1, unidos: 0 });
    expect(m.base.tablas.transactions![0]!.bank_code).toBeNull();
  });

  it("si otro aviso le ganó el gasto en el medio, este queda pendiente", async () => {
    const m = montar({ transactions: [gasto("t-1")] });
    m.base.fallar = (tabla, op) => {
      if (tabla === "transactions" && op === "update") {
        m.base.tablas.transactions![0]!.bank_code = "OTRO";
      }
      return null;
    };
    expect(await m.guardar(aviso("bac:1"))).toMatchObject({ inserted: 1, unidos: 0 });
    expect(m.base.tablas.transactions![0]!.bank_code).toBe("OTRO");
  });

  it("un aviso sin tarjeta se une y no borra la que el gasto ya tenía", async () => {
    const m = montar({ transactions: [gasto("t-1", { card_last4: "1111" })] });
    await m.guardar(aviso("bac:1", { cardLast4: null }));
    expect(m.base.tablas.transactions![0]).toMatchObject({ bank_code: "BAC", card_last4: "1111" });
  });

  it("si marcar 'merged' falla después del reclamo, el aviso sigue pendiente", async () => {
    const m = montar({ transactions: [gasto("t-1")] });
    m.base.fallar = (_t, op, datos) =>
      op === "update" && datos.status === "merged" ? { code: "57014", message: "corte" } : null;
    expect(await m.guardar(aviso("bac:1"))).toMatchObject({ inserted: 1, unidos: 0 });
    expect(m.pendientes()).toHaveLength(1);
  });
});

describe("registro automático del pago completado", () => {
  const AJUSTES = [
    // La dueña del correo lo tiene apagado; cuenta lo que eligió quien pagó.
    { user_id: "u-correo", wallet_import_enabled: false, wallet_auto_confirm: false },
    { user_id: "u-pago", wallet_import_enabled: true, wallet_auto_confirm: true },
  ];
  const conRegla = () =>
    h.regla.mockImplementation(async (userId: string) =>
      userId === "u-pago" ? { suggestedCategoryId: "cat-pago", suggestedAccountId: null } : null,
    );

  it("usa la regla y el sobre de quien pagó, con el banco y la tarjeta del aviso", async () => {
    conRegla();
    const m = montar({ ingest_proposals: [pago("p-1")], user_settings: AJUSTES });
    await m.guardar(aviso("bac:1", { confidence: 0.9 }));
    expect(h.crear).toHaveBeenCalledTimes(1);
    const [input, ctx] = h.crear.mock.calls[0]!;
    expect(input).toMatchObject({
      kind: "gasto",
      amount: 2500,
      currency: "CRC",
      occurredOn: "2026-12-10",
      merchantOrSource: "Café Prueba",
      categoryId: "cat-pago",
      origin: "apple_wallet",
      bankCode: "BAC",
      cardLast4: "4242",
      externalRef: "wallet:p-1",
    });
    expect(ctx.userId).toBe("u-pago");
    expect(m.fila("p-1").status).toBe("confirmed");
    expect(m.pendientes()).toHaveLength(0);
  });

  it("con confianza 0.85 completa el monto pero no registra", async () => {
    conRegla();
    const m = montar({ ingest_proposals: [pago("p-1")], user_settings: AJUSTES });
    await m.guardar(aviso("bac:1", { confidence: 0.85 }));
    expect(h.crear).not.toHaveBeenCalled();
    expect(m.fila("p-1")).toMatchObject({ status: "pending", amount: 2500 });
  });

  it.each([
    ["sin regla", AJUSTES, false],
    [
      "con el registro automático apagado",
      [{ user_id: "u-pago", wallet_import_enabled: true, wallet_auto_confirm: false }],
      true,
    ],
    [
      "con la importación apagada",
      [{ user_id: "u-pago", wallet_import_enabled: false, wallet_auto_confirm: true }],
      true,
    ],
  ])("%s no registra", async (_n, ajustes, regla) => {
    if (regla) conRegla();
    const m = montar({ ingest_proposals: [pago("p-1")], user_settings: ajustes });
    await m.guardar(aviso("bac:1"));
    expect(h.crear).not.toHaveBeenCalled();
    expect(m.fila("p-1").status).toBe("pending");
  });

  it("si la persona ya lo había anotado a mano, no lo registra otra vez", async () => {
    conRegla();
    const m = montar({
      ingest_proposals: [pago("p-1")],
      user_settings: AJUSTES,
      transactions: [gasto("t-mano", { origin: "manual" })],
    });
    await m.guardar(aviso("bac:1"));
    expect(h.crear).not.toHaveBeenCalled();
    expect(m.fila("p-1").status).toBe("pending");
  });

  it("el aviso sale de «Por revisar» recién cuando el gasto ya existe", async () => {
    conRegla();
    const m = montar({ ingest_proposals: [pago("p-1")], user_settings: AJUSTES });
    h.crear.mockImplementation(async () => {
      expect(m.deRef("bac:1").status).toBe("pending");
      return { id: "txn-1" };
    });
    await m.guardar(aviso("bac:1"));
    expect(h.crear).toHaveBeenCalledTimes(1);
    expect(m.deRef("bac:1").status).toBe("merged");
  });

  it("si crear falla y tampoco se puede devolver el pago, el aviso queda a la vista", async () => {
    conRegla();
    const m = montar({ ingest_proposals: [pago("p-1")], user_settings: AJUSTES });
    h.crear.mockImplementation(async () => {
      m.base.fallar = (_t, op, datos) =>
        op === "update" && datos.status === "pending" ? { code: "08006", message: "corte" } : null;
      throw new Error("bd");
    });
    expect(await m.guardar(aviso("bac:1"))).toMatchObject({ inserted: 1, completados: 1, registrados: 0 });
    expect(m.pendientes().map((f) => f.external_ref)).toEqual(["bac:1"]);
  });

  it("si crear el gasto falla, vuelve a pendiente con su monto", async () => {
    conRegla();
    h.crear.mockRejectedValue(new Error("bd"));
    const m = montar({ ingest_proposals: [pago("p-1")], user_settings: AJUSTES });
    const r = await m.guardar(aviso("bac:1"));
    expect(r.completados).toBe(1);
    expect(m.fila("p-1")).toMatchObject({ status: "pending", amount: 2500 });
  });
});
