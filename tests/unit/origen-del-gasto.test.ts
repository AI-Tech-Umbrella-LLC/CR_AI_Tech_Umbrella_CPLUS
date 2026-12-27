import { readFileSync } from "node:fs";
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

describe("lo que llegó por el teléfono", () => {
  const N = "notificacion:wallet";
  it.each([
    [["toque"], null, "Apple Pay"],
    [[N], null, "Notificación del teléfono"],
    [["notificacion:app", "notificacion:sms"], null, "Notificación del teléfono"],
    [["toque", N], null, "Apple Pay y notificación del teléfono"],
    [[N, "toque"], null, "Apple Pay y notificación del teléfono"],
    [[N], "BAC", "Notificación del teléfono y correo de BAC"],
    [["toque", N], "BAC", "Apple Pay, notificación del teléfono y correo de BAC"],
    [[], "BAC", "Apple Pay y correo de BAC"],
    [null, null, "Apple Pay"],
  ])("%j + %s → %s", (llegoPor, banco, texto) => {
    expect(origenDelGasto("apple_wallet", banco, llegoPor)).toBe(texto);
    expect(origenDeLoPendiente("apple_wallet", banco, llegoPor)).toBe(texto);
  });

  it("no cambia lo que entró por otra puerta", () => {
    expect(origenDelGasto("manual", null, [N])).toBeNull();
    expect(origenDelGasto("imported", "BAC", [N])).toBe("Correo de BAC");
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

describe("dónde se ve y qué lo conserva", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const M = "src/app/(mobile)/m";
  const V2 = "src/modules/financial-base/components/v2";

  it.each([
    [`${V2}/transactions-browser.tsx`],
    [`${M}/(app)/transacciones/mobile-txn-list.tsx`],
    [`${M}/components/v2/lista-de-movimientos-v2.tsx`],
  ])("%s dice «Cómo llegó», no «De dónde vino», que en ingresos es la fuente", (ruta) => {
    expect(leer(ruta)).toContain("Cómo llegó");
  });

  it("corregir un movimiento no le cambia el origen, ni en la web ni en /m", () => {
    expect(leer(`${V2}/quick-add-modal.tsx`)).toMatch(/item\?\.origin \?\? \("manual"/);
    expect(leer(`${M}/(app)/transacciones/txn-form.tsx`)).toContain(
      'origin: initial?.origin ?? "manual"',
    );
  });
});
