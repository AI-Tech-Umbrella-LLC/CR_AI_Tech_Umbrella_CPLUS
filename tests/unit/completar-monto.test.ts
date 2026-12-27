import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** «Falta el monto»: lo que pasa cuando la persona escribe cuánto pagó. */

const h = vi.hoisted(() => ({
  base: null as unknown,
  crear: vi.fn(),
  revalidar: vi.fn(),
  zona: "America/Costa_Rica" as string | null,
}));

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
vi.mock("@/lib/time/user-time", async (original) => ({
  ...(await original<typeof import("@/lib/time/user-time")>()),
  getUserTimezone: async () => h.zona,
}));
vi.mock("@/modules/financial-base/services/transaction-service", async (original) => ({
  ...(await original<typeof import("@/modules/financial-base/services/transaction-service")>()),
  createTransaction: h.crear,
}));

import {
  completarMontoAction,
  discardIngestProposalAction,
} from "@/modules/financial-base/api/v2-actions";
import {
  leerPagosPorRevisar,
  listMisPagosSinMonto,
  listMyPendingProposals,
} from "@/modules/financial-base/services/ingest-proposals-view";

const ID = "00000000-0000-4000-8000-000000000001";
let base: BaseEnMemoria;
const fila = () => base.tablas.ingest_proposals![0]!;

const pago = (over: FilaMem = {}): FilaMem => ({
  id: ID,
  user_id: "u-1",
  kind: "gasto",
  amount: null,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant: "Café Prueba",
  card_last4: null,
  confidence: 0.9,
  bank_code: null,
  external_ref: "wallet:p-1",
  source_kind: "apple_wallet",
  status: "sin_monto",
  created_at: "2026-12-10T21:37:00Z",
  ...over,
});

beforeEach(() => {
  h.crear.mockReset().mockImplementation(async (i: { currency: string }) => ({
    id: "txn-1",
    currency: i.currency,
    linkedKind: "none",
    linkedId: null,
  }));
  h.zona = "America/Costa_Rica";
  base = baseEnMemoria({ ingest_proposals: [pago()] });
  h.base = base;
});

describe("completarMontoAction", () => {
  it.each([123456789, 123456789.55, 1500.5, 0.01])("%d llega exacto al gasto", async (monto) => {
    expect(await completarMontoAction(ID, monto, "USD")).toEqual({ ok: true });
    expect(h.crear).toHaveBeenCalledTimes(1);
    expect(h.crear.mock.calls[0]![0]).toMatchObject({
      kind: "gasto",
      amount: monto,
      currency: "USD",
      occurredOn: "2026-12-10",
      merchantOrSource: "Café Prueba",
      origin: "apple_wallet",
    });
    expect(fila()).toMatchObject({ status: "confirmed", amount: monto, currency: "USD" });
  });

  it.each([0, -1, -2500.5, 0.001, NaN, Infinity])("rechaza %d sin tocar nada", async (monto) => {
    const r = await completarMontoAction(ID, monto, "CRC");
    expect(r).toEqual({ ok: false, message: "Escribí un monto mayor a cero." });
    expect(fila().status).toBe("sin_monto");
    expect(h.crear).not.toHaveBeenCalled();
  });

  it("lleva el sobre y lo corregido a la misma confirmación", async () => {
    const sobre = "00000000-0000-4000-8000-0000000000aa";
    const r = await completarMontoAction(ID, 2500, "CRC", {
      categoryId: sobre,
      merchant: "Café Corregido",
      occurredOn: "2026-12-09",
      note: "con Ana",
    });
    expect(r).toEqual({ ok: true });
    expect(h.crear.mock.calls[0]![0]).toMatchObject({
      amount: 2500,
      categoryId: sobre,
      merchantOrSource: "Café Corregido",
      occurredOn: "2026-12-09",
      description: "con Ana",
    });
    expect(fila()).toMatchObject({ status: "confirmed", merchant: "Café Corregido" });
  });

  it("con un sobre inválido no toca nada", async () => {
    const r = await completarMontoAction(ID, 2500, "CRC", { categoryId: "no-es-un-id" });
    expect(r).toEqual({ ok: false, message: "Revisá los datos corregidos." });
    expect(fila().status).toBe("sin_monto");
  });

  it("si lo corregido se parece a un gasto que ya está, pregunta; y la pregunta queda", async () => {
    base.tablas.transactions = [
      {
        id: "t-mano",
        user_id: "u-1",
        kind: "gasto",
        amount: 2500,
        currency: "CRC",
        occurred_on: "2026-12-05",
        merchant_or_source: "Panadería",
        description: null,
        external_ref: null,
      },
    ];
    const r = await completarMontoAction(ID, 2500, "CRC", {
      merchant: "Panadería",
      occurredOn: "2026-12-05",
    });
    expect(r).toMatchObject({ ok: false, guardado: true });
    expect(h.crear).not.toHaveBeenCalled();
    const [enBandeja] = await listMyPendingProposals();
    expect(enBandeja!.possibleDuplicate).toMatchObject({ transactionId: "t-mano" });
    // Hoy también muestra el pago: se repinta junto con Transacciones.
    expect(h.revalidar).toHaveBeenCalledWith("/m");
    expect(h.revalidar).toHaveBeenCalledWith("/m/transacciones");
  });

  it("doble envío: un solo gasto", async () => {
    const r = await Promise.all([
      completarMontoAction(ID, 2500, "CRC"),
      completarMontoAction(ID, 2500, "CRC"),
    ]);
    expect(h.crear).toHaveBeenCalledTimes(1);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)!.message).toBe("Ese pago ya se completó.");
  });

  it("si el banco ya lo completó, no lo pisa", async () => {
    Object.assign(fila(), { status: "pending", amount: 2500 });
    const r = await completarMontoAction(ID, 9999, "CRC");
    expect(r).toEqual({ ok: false, message: "Ese pago ya se completó." });
    expect(fila().amount).toBe(2500);
  });

  it("si el gasto ya estaba anotado, no lo registra otra vez: pregunta en «Por revisar»", async () => {
    base.tablas.transactions = [
      {
        id: "t-mano",
        user_id: "u-2",
        kind: "gasto",
        amount: 2500,
        currency: "CRC",
        occurred_on: "2026-12-10",
        merchant_or_source: "Cafe Prueba",
        description: null,
        external_ref: null,
      },
    ];
    const r = await completarMontoAction(ID, 2500, "CRC");
    expect(r).toMatchObject({ ok: false, guardado: true });
    expect(r.message).toContain("«Pagos por guardar»");
    expect(h.crear).not.toHaveBeenCalled();
    expect(fila()).toMatchObject({ status: "pending", amount: 2500 });
    const [enBandeja] = await listMyPendingProposals();
    expect(enBandeja!.possibleDuplicate).toMatchObject({ transactionId: "t-mano" });
  });

  it("si la confirmación falla, queda en «Por revisar» con el monto puesto", async () => {
    h.crear.mockRejectedValue(new Error("bd"));
    const r = await completarMontoAction(ID, 2500, "CRC");
    expect(r).toMatchObject({ ok: false, guardado: true });
    expect(r.message).toContain("«Pagos por guardar»");
    expect(fila()).toMatchObject({ status: "pending", amount: 2500 });
    expect(h.revalidar).toHaveBeenCalledWith("/transacciones");
  });
});

describe("la lectura de una pantalla", () => {
  it("trae los dos grupos de una vez", async () => {
    base.tablas.ingest_proposals!.push(pago({ id: "p-2", status: "pending", amount: 900 }));
    const { proposals, sinMonto } = await leerPagosPorRevisar();
    expect(proposals.map((p) => p.id)).toEqual(["p-2"]);
    expect(sinMonto.map((p) => p.id)).toEqual([ID]);
  });

  it("si la base se cae, Hoy sigue: devuelve vacío y no lanza", async () => {
    h.base = {
      from: () => {
        throw new Error("bd");
      },
    };
    expect(await leerPagosPorRevisar()).toEqual({ proposals: [], sinMonto: [] });
  });
});

describe("pagos sin monto en la bandeja", () => {
  it("más recientes primero, con la hora en la zona del perfil", async () => {
    base.tablas.ingest_proposals!.push(
      pago({ id: "nuevo", external_ref: "w:2", created_at: "2026-12-10T22:05:00Z" }),
      pago({ id: "listo", external_ref: "w:3", status: "pending", amount: 10 }),
    );
    const lista = await listMisPagosSinMonto();
    expect(lista.map((p) => p.id)).toEqual(["nuevo", ID]);
    expect(lista[1]).toMatchObject({ merchant: "Café Prueba", currency: "CRC" });
    expect(lista[1]!.occurredOn).toBe("2026-12-10");
    expect(lista[1]!.hora).toMatch(/^3:37/);
    h.zona = "Europe/Madrid";
    expect((await listMisPagosSinMonto())[1]!.hora).toMatch(/^10:37/);
  });

  it("si la lectura falla, lista vacía", async () => {
    h.base = {
      from: () => {
        throw new Error("bd");
      },
    };
    expect(await listMisPagosSinMonto()).toEqual([]);
  });

  it("no aparecen en «Por revisar»", async () => {
    expect(await listMyPendingProposals()).toEqual([]);
  });

  it("«No fue una compra» los descarta", async () => {
    expect(await discardIngestProposalAction(ID)).toMatchObject({ ok: true });
    expect(fila().status).toBe("discarded");
    expect(h.crear).not.toHaveBeenCalled();
  });
});
