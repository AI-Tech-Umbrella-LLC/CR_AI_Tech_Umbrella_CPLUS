import { describe, expect, it } from "vitest";
import { CR_BANKS } from "@/lib/ingestion/sources/common";
import {
  origenDelGasto,
  origenDeLoPendiente,
} from "@/modules/financial-base/engine/origen-del-gasto";

describe("origenDelGasto", () => {
  it.each([
    ["apple_wallet", null, "Apple Pay"],
    ["apple_wallet", "BAC", "Apple Pay y correo de BAC"],
    ["imported", "BAC", "Correo de BAC"],
    ["imported", "BNCR", "Correo del Banco Nacional"],
    ["manual", "BAC", "A mano y correo de BAC"],
    ["scanned", "BAC", "Recibo y correo de BAC"],
    ["ai_assisted", "BCR", "Correo del Banco de Costa Rica"],
    ["imported", "CAJA_ANDE", "Correo de la Caja de ANDE"],
    ["imported", "XYZ", "Correo de tu banco"],
    ["apple_wallet", "XYZ", "Apple Pay y correo de tu banco"],
    ["imported", " bac ", "Correo de BAC"],
  ])("%s + %s → %s", (origin, banco, texto) => {
    expect(origenDelGasto(origin, banco)).toBe(texto);
  });

  it.each([
    ["manual", null],
    ["imported", null],
    ["imported", ""],
    ["scanned", null],
    ["recurring", undefined],
    [null, null],
    ["constructor", null],
  ])("%s + %s no dice nada", (origin, banco) => {
    expect(origenDelGasto(origin, banco)).toBeNull();
  });

  it("todo banco que la ingesta reconoce tiene su nombre", () => {
    for (const b of CR_BANKS) {
      expect(origenDelGasto("imported", b.code), b.code).not.toBe("Correo de tu banco");
    }
  });
});

describe("origenDeLoPendiente", () => {
  it("en «Por revisar» siempre se sabe por dónde llegó", () => {
    expect(origenDeLoPendiente("apple_wallet", null)).toBe("Apple Pay");
    expect(origenDeLoPendiente("apple_wallet", "BAC")).toBe("Apple Pay y correo de BAC");
    expect(origenDeLoPendiente("bank_notification", "BAC")).toBe("Correo de BAC");
    expect(origenDeLoPendiente("bank_notification", null)).toBe("Correo de tu banco");
  });
});
