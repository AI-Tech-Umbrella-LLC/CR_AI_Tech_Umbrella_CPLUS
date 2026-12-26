import { describe, it, expect } from "vitest";
import {
  mapProposalRow,
  proposalToTxnInput,
  type PendingProposalView,
} from "@/modules/financial-base/services/ingest-proposals-view";

const ROW = {
  id: "p1",
  kind: "gasto" as const,
  amount: 5400,
  currency: "CRC",
  occurred_on: "2026-07-24",
  merchant: "HELADOS LUNA",
  card_last4: "1470",
  confidence: 0.95,
};

describe("ingest-proposals-view · mapProposalRow", () => {
  it("resuelve la etiqueta de tarjeta por last4 dentro de la cuenta", () => {
    const v = mapProposalRow(ROW, [{ last4: "1470", label: "Mastercard personal", holder_name: null }]);
    expect(v.cardLabel).toBe("Mastercard personal");
    expect(v.occurredOn).toBe("2026-07-24");
    expect(v.cardLast4).toBe("1470");
    expect(v.amount).toBe(5400);
  });

  it("last4 sin tarjeta registrada -> cardLabel null (pero conserva last4)", () => {
    const v = mapProposalRow(ROW, [{ last4: "9999", label: "Otra", holder_name: null }]);
    expect(v.cardLabel).toBeNull();
    expect(v.cardLast4).toBe("1470");
  });
});

describe("ingest-proposals-view · proposalToTxnInput", () => {
  const base: PendingProposalView = {
    id: "p1",
    kind: "gasto",
    amount: 5400,
    currency: "CRC",
    occurredOn: "2026-07-24",
    merchant: "HELADOS LUNA",
    cardLast4: "1470",
    cardLabel: "Mastercard personal",
    confidence: 0.95,
    bankCode: "BAC",
    externalRef: "600700800900",
  };

  it("lleva la referencia del banco, el último-4 y el banco al movimiento (conciliador)", () => {
    const t = proposalToTxnInput(base);
    expect(t.externalRef).toBe("600700800900");
    expect(t.cardLast4).toBe("1470");
    expect(t.bankCode).toBe("BAC");
  });

  it("mapea a payload de transacción con descripción 'comercio · tarjeta'", () => {
    const t = proposalToTxnInput(base);
    expect(t.kind).toBe("gasto");
    expect(t.amount).toBe(5400);
    expect(t.currency).toBe("CRC");
    expect(t.occurredOn).toBe("2026-07-24");
    expect(t.merchantOrSource).toBe("HELADOS LUNA");
    expect(t.description).toBe("HELADOS LUNA · Mastercard personal");
    expect(t.origin).toBe("imported");
    expect(t.source).toBe("email");
    expect(t.status).toBe("confirmed");
    expect(t.confidence).toBe(0.95);
  });

  it("sin comercio ni tarjeta -> sin merchantOrSource y descripción por kind", () => {
    const t = proposalToTxnInput({ ...base, merchant: null, cardLabel: null });
    expect(t.merchantOrSource).toBeUndefined();
    expect(t.description).toBe("Gasto");
  });

  it("ingreso sin detalle -> descripción 'Ingreso'", () => {
    const t = proposalToTxnInput({ ...base, kind: "ingreso", merchant: null, cardLabel: null });
    expect(t.kind).toBe("ingreso");
    expect(t.description).toBe("Ingreso");
  });
});
