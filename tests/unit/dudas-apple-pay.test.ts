import { describe, expect, it } from "vitest";
import { dudasDeApplePay, type AvisoPendiente, type PagoDeApplePay } from "@/lib/ingestion/dudas";

const aviso = (over: Partial<AvisoPendiente> = {}): AvisoPendiente => ({
  id: "a-1",
  cuenta: "hogar-1",
  kind: "gasto",
  amount: 2500,
  currency: "CRC",
  occurredOn: "2026-12-10",
  merchant: "COMERCIO DEL BANCO",
  cardLast4: "4242",
  bankCode: "BAC",
  creado: "2026-12-10T18:00:00Z",
  ...over,
});
const pago = (over: Partial<PagoDeApplePay> = {}): PagoDeApplePay => ({
  id: "p-1",
  estado: "registrado",
  cuenta: "hogar-1",
  amount: 2500,
  currency: "CRC",
  occurredOn: "2026-12-10",
  merchant: "Café Prueba",
  cardLast4: null,
  creado: "2026-12-10T17:30:00Z",
  ...over,
});
const pares = (a: AvisoPendiente[], p: PagoDeApplePay[]) =>
  [...dudasDeApplePay(a, p)].map(([id, x]) => [id, x.id]);

describe("dudas: el pago tiene monto", () => {
  it.each(["registrado", "pendiente"] as const)("comercio distinto pregunta (%s)", (estado) => {
    expect(pares([aviso()], [pago({ estado })])).toEqual([["a-1", "p-1"]]);
  });

  it("comercio parecido pero otra tarjeta pregunta", () => {
    const p = pago({ merchant: "Comercio del Banco", cardLast4: "1111" });
    expect(pares([aviso()], [p])).toEqual([["a-1", "p-1"]]);
  });

  it("un día de diferencia pregunta; dos, no", () => {
    expect(pares([aviso({ occurredOn: "2026-12-11" })], [pago()])).toHaveLength(1);
    expect(pares([aviso({ occurredOn: "2026-12-12" })], [pago()])).toEqual([]);
  });

  it.each([
    ["comercio parecido y misma tarjeta (ya se unió)", {}, { merchant: "Comercio del Banco" }],
    ["otra moneda", { currency: "USD" }, {}],
    ["otro monto", { amount: 2500.01 }, {}],
    ["otro hogar", { cuenta: "hogar-2" }, {}],
    ["un ingreso", { kind: "ingreso" as const }, {}],
    ["un aviso sin banco", { bankCode: null }, {}],
  ])("%s no pregunta", (_n, a, p) => {
    expect(pares([aviso(a)], [pago(p)])).toEqual([]);
  });
});

describe("dudas: el pago llegó sin monto", () => {
  const sin = (over: Partial<PagoDeApplePay> = {}) =>
    pago({ estado: "sin_monto", amount: null, ...over });

  it("mismo día y 60 minutos o menos pregunta, en cualquier orden", () => {
    expect(pares([aviso()], [sin({ creado: "2026-12-10T17:00:00Z" })])).toHaveLength(1);
    expect(pares([aviso()], [sin({ creado: "2026-12-10T19:00:00Z" })])).toHaveLength(1);
  });

  it.each([
    ["61 minutos", {}, { creado: "2026-12-10T16:59:00Z" }],
    ["otro día", { occurredOn: "2026-12-11" }, {}],
    ["otro hogar", { cuenta: "hogar-2" }, {}],
    ["un ingreso", { kind: "ingreso" as const }, {}],
    ["una fecha de entrada que no se entiende", {}, { creado: "" }],
  ])("%s no pregunta", (_n, a, p) => {
    expect(pares([aviso(a)], [sin(p)])).toEqual([]);
  });
});

describe("dudas: solo con un candidato de cada lado", () => {
  it("dos pagos para un aviso no pregunta", () => {
    expect(pares([aviso()], [pago(), pago({ id: "p-2", merchant: "Otro" })])).toEqual([]);
  });

  it("dos avisos para un pago no pregunta", () => {
    expect(pares([aviso(), aviso({ id: "a-2" })], [pago()])).toEqual([]);
  });

  it("un pago con monto y otro sin monto también son dos", () => {
    const otro = pago({ id: "p-2", estado: "sin_monto", amount: null });
    expect(pares([aviso()], [pago(), otro])).toEqual([]);
  });

  it("un candidato claro cuenta: si otro aviso ya es el de ese pago, no se pregunta por este", () => {
    const claro = aviso({ id: "a-2", merchant: "CAFE PRUEBA" });
    expect(pares([aviso(), claro], [pago()])).toEqual([]);
  });

  it("lo de otro hogar no cuenta como segundo candidato", () => {
    expect(pares([aviso()], [pago(), pago({ id: "p-2", cuenta: "hogar-2" })])).toHaveLength(1);
  });

  it("dos pares separados se preguntan los dos", () => {
    const r = pares(
      [aviso(), aviso({ id: "a-2", amount: 900 })],
      [pago(), pago({ id: "p-2", amount: 900 })],
    );
    expect(r).toEqual([
      ["a-1", "p-1"],
      ["a-2", "p-2"],
    ]);
  });
});
