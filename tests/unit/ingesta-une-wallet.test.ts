import { describe, expect, it } from "vitest";
import {
  enriquecimientoDesdeAviso,
  guardarAvisos,
  WALLET_SOURCE_KIND,
  type AlmacenPropuestas,
  type DuenoAviso,
  type Enriquecimiento,
} from "@/lib/ingestion/email/une-wallet";
import type { RawMovement } from "@/lib/ingestion/types";

/**
 * El aviso del banco que llega después de un pago de Apple Wallet se une a esa propuesta en vez
 * de dejar dos pendientes. La cola es un arreglo en memoria con el mismo único
 * (cuenta, external_ref) que la BD.
 */

interface Fila {
  id: string;
  userId: string;
  householdId: string | null;
  kind: "gasto" | "ingreso";
  amount: number;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  sourceKind: string;
  status: "pending" | "merged" | "confirmed";
  externalRef: string | null;
  cardLast4: string | null;
  bankCode: string | null;
  mergedIntoProposal: string | null;
}

const HOGAR = "hogar-1";
const DUENO: DuenoAviso = { userId: "u-1", householdId: HOGAR };

function cola(iniciales: Fila[] = []) {
  const filas = [...iniciales];
  let n = 0;
  const cuenta = (f: { householdId: string | null; userId: string }) => f.householdId ?? f.userId;
  const almacen: AlmacenPropuestas = {
    async pendientesWallet(dueno, desde, hasta) {
      const yaUnidas = new Set(filas.map((f) => f.mergedIntoProposal).filter(Boolean));
      return filas
        .filter(
          (f) =>
            f.sourceKind === WALLET_SOURCE_KIND &&
            f.status === "pending" &&
            cuenta(f) === cuenta(dueno) &&
            f.occurredOn >= desde &&
            f.occurredOn <= hasta &&
            !yaUnidas.has(f.id),
        )
        .map((f) => ({
          id: f.id,
          kind: f.kind,
          amount: f.amount,
          currency: f.currency,
          occurredOn: f.occurredOn,
          merchant: f.merchant,
          cardLast4: f.cardLast4,
          bankCode: f.bankCode,
        }));
    },
    async insertar(m, dueno, unidoA) {
      if (
        m.externalRef &&
        filas.some((f) => cuenta(f) === cuenta(dueno) && f.externalRef === m.externalRef)
      ) {
        return "duplicado";
      }
      n += 1;
      filas.push({
        id: `aviso-${n}`,
        userId: dueno.userId,
        householdId: dueno.householdId,
        kind: m.kind,
        amount: m.amount,
        currency: m.currency,
        occurredOn: m.occurredOn,
        merchant: m.merchant,
        sourceKind: m.sourceKind,
        status: unidoA ? "merged" : "pending",
        externalRef: m.externalRef,
        cardLast4: m.cardLast4 ?? null,
        bankCode: m.bankCode,
        mergedIntoProposal: unidoA,
      });
      return "ok";
    },
    async completar(id, cambios: Enriquecimiento) {
      const f = filas.find((x) => x.id === id);
      if (!f || f.status !== "pending") return;
      if (cambios.card_last4 !== undefined) f.cardLast4 = cambios.card_last4;
      if (cambios.bank_code !== undefined) f.bankCode = cambios.bank_code;
    },
  };
  return { filas, almacen, pendientes: () => filas.filter((f) => f.status === "pending") };
}

function pagoWallet(id: string, over: Partial<Fila> = {}): Fila {
  return {
    id,
    userId: "u-1",
    householdId: HOGAR,
    kind: "gasto",
    amount: 2500,
    currency: "CRC",
    occurredOn: "2026-12-10",
    merchant: "Cafetería Central",
    sourceKind: WALLET_SOURCE_KIND,
    status: "pending",
    externalRef: `wallet:${id}`,
    cardLast4: null,
    bankCode: null,
    mergedIntoProposal: null,
    ...over,
  };
}

function aviso(over: Partial<RawMovement> = {}): RawMovement {
  return {
    kind: "gasto",
    amount: 2500,
    currency: "CRC",
    occurredOn: "2026-12-10",
    merchant: "CAFETERIA CENTRAL",
    description: "Compra",
    sourceKind: "email_bac",
    bankCode: "BAC",
    confidence: 0.95,
    externalRef: "bac:ref-1",
    cardLast4: "4242",
    rawText: null,
    ...over,
  } as RawMovement;
}

describe("aviso del banco después de un pago de Apple Wallet", () => {
  it("se une a la propuesta de Wallet: queda UNA sola pendiente, enriquecida", async () => {
    const q = cola([pagoWallet("w-1")]);
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);

    expect(r).toEqual({ inserted: 0, duplicated: 0, unidos: 1 });
    expect(q.pendientes()).toHaveLength(1);
    const wallet = q.pendientes()[0]!;
    expect(wallet.id).toBe("w-1");
    expect(wallet.cardLast4).toBe("4242");
    expect(wallet.bankCode).toBe("BAC");
    // Sin pisar comercio ni monto.
    expect(wallet.merchant).toBe("Cafetería Central");
    expect(wallet.amount).toBe(2500);

    const unido = q.filas.find((f) => f.id !== "w-1")!;
    expect(unido.status).toBe("merged");
    expect(unido.mergedIntoProposal).toBe("w-1");
    expect(unido.externalRef).toBe("bac:ref-1");
  });

  it("el aviso de la víspera o del día siguiente también se une (±1 día)", async () => {
    const q = cola([pagoWallet("w-1", { occurredOn: "2026-12-10" })]);
    const r = await guardarAvisos([aviso({ occurredOn: "2026-12-11" })], DUENO, q.almacen);
    expect(r.unidos).toBe(1);
    expect(q.pendientes()).toHaveLength(1);
  });

  it("no pisa lo que la propuesta de Wallet ya traía", async () => {
    const q = cola([pagoWallet("w-1", { cardLast4: "1111" })]);
    await guardarAvisos([aviso({ cardLast4: "4242" })], DUENO, q.almacen);
    expect(q.pendientes()[0]!.cardLast4).toBe("1111");
    expect(q.pendientes()[0]!.bankCode).toBe("BAC");
  });

  it("el mismo correo reenviado choca con el único, como siempre", async () => {
    const q = cola([pagoWallet("w-1")]);
    await guardarAvisos([aviso()], DUENO, q.almacen);
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);
    expect(r).toEqual({ inserted: 0, duplicated: 1, unidos: 0 });
    expect(q.filas).toHaveLength(2);
  });
});

describe("aviso sin propuesta de Wallet: igual que hoy", () => {
  it("entra como propuesta pendiente", async () => {
    const q = cola();
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);
    expect(r).toEqual({ inserted: 1, duplicated: 0, unidos: 0 });
    expect(q.pendientes()).toHaveLength(1);
    expect(q.pendientes()[0]!.sourceKind).toBe("email_bac");
    expect(q.pendientes()[0]!.mergedIntoProposal).toBeNull();
  });

  it("no se une a un pago de Wallet con otro monto, a dos días o de otro hogar", async () => {
    const q = cola([
      pagoWallet("w-monto", { amount: 3000, externalRef: "wallet:a" }),
      pagoWallet("w-fecha", { occurredOn: "2026-12-07", externalRef: "wallet:b" }),
      pagoWallet("w-hogar", { householdId: "otro-hogar", externalRef: "wallet:c" }),
    ]);
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);
    expect(r).toEqual({ inserted: 1, duplicated: 0, unidos: 0 });
    expect(q.pendientes()).toHaveLength(4);
  });

  it("no se une a una propuesta pendiente que vino de otro correo", async () => {
    const q = cola([pagoWallet("bac-previa", { sourceKind: "email_bac", externalRef: "bac:x" })]);
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);
    expect(r.inserted).toBe(1);
    expect(r.unidos).toBe(0);
  });

  it("no se une a un pago de Wallet que ya se confirmó", async () => {
    const q = cola([pagoWallet("w-1", { status: "confirmed" })]);
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);
    expect(r.inserted).toBe(1);
  });
});

describe("dos cafés iguales por Wallet", () => {
  it("un aviso se une a UNO solo; el otro café sigue pendiente sin tocar", async () => {
    const q = cola([pagoWallet("w-1"), pagoWallet("w-2")]);
    const r = await guardarAvisos([aviso()], DUENO, q.almacen);

    expect(r.unidos).toBe(1);
    const pendientes = q.pendientes();
    expect(pendientes.map((p) => p.id).sort()).toEqual(["w-1", "w-2"]);
    const enriquecidos = pendientes.filter((p) => p.bankCode === "BAC");
    expect(enriquecidos).toHaveLength(1);
    const unidos = q.filas.filter((f) => f.status === "merged");
    expect(unidos).toHaveLength(1);
    expect(unidos[0]!.mergedIntoProposal).toBe(enriquecidos[0]!.id);
  });

  it("el segundo aviso se une al otro café, no al mismo", async () => {
    const q = cola([pagoWallet("w-1"), pagoWallet("w-2")]);
    await guardarAvisos([aviso({ externalRef: "bac:ref-1" })], DUENO, q.almacen);
    const r = await guardarAvisos(
      [aviso({ externalRef: "bac:ref-2", cardLast4: "4242" })],
      DUENO,
      q.almacen,
    );

    expect(r.unidos).toBe(1);
    const destinos = q.filas.filter((f) => f.status === "merged").map((f) => f.mergedIntoProposal);
    expect(destinos.sort()).toEqual(["w-1", "w-2"]);
    expect(q.pendientes()).toHaveLength(2);
  });

  it("dos avisos en el mismo correo se reparten entre los dos cafés", async () => {
    const q = cola([pagoWallet("w-1"), pagoWallet("w-2")]);
    const r = await guardarAvisos(
      [aviso({ externalRef: "bac:ref-1" }), aviso({ externalRef: "bac:ref-2" })],
      DUENO,
      q.almacen,
    );
    expect(r.unidos).toBe(2);
    expect(q.pendientes().every((p) => p.bankCode === "BAC")).toBe(true);
  });
});

describe("enriquecimientoDesdeAviso", () => {
  it("solo completa lo que falta y lo que el aviso trae", () => {
    expect(
      enriquecimientoDesdeAviso(
        { cardLast4: null, bankCode: null },
        { cardLast4: "4242", bankCode: "BAC" },
      ),
    ).toEqual({ card_last4: "4242", bank_code: "BAC" });
    expect(
      enriquecimientoDesdeAviso(
        { cardLast4: "1111", bankCode: "BCR" },
        { cardLast4: "4242", bankCode: "BAC" },
      ),
    ).toEqual({});
    expect(
      enriquecimientoDesdeAviso(
        { cardLast4: null, bankCode: null },
        { cardLast4: null, bankCode: null },
      ),
    ).toEqual({});
  });
});
