import { describe, it, expect } from "vitest";
import { esTextoDeRelleno } from "@/lib/ingestion/wallet/relleno";

describe("esTextoDeRelleno", () => {
  it.each([
    "Shortcut Input → Merchant",
    "Shortcut Input → Amount",
    "Shortcut Input → Name",
    "Shortcut Input → Card or Pass",
    "Shortcut Input → Transaction → Merchant",
    "Shortcut Input -> Merchant",
    "Shortcut Input–>Merchant",
    "SHORTCUT INPUT→merchant",
    "  shortcut   input  →  amount  ",
    "Shortcut\u00a0Input\u202f→ Amount",
    "Shortcut Input",
    "Entrada del atajo → Comercio",
    "Entrada del atajo → Comerciante",
    "Entrada del atajo → Monto",
    "Entrada del atajo → Importe",
    "Entrada del atajo → Tarjeta o pase",
    "Entrada del atajo -> Transacción",
    "Entrada de atajo → Cantidad",
    "ENTRADA DEL ATAJO",
    "Entrada de atajo",
  ])("«%s» es el nombre de una variable", (texto) => {
    expect(esTextoDeRelleno(texto)).toBe(true);
  });

  it.each([
    "Merchant Café",
    "Amount Store",
    "Merchant",
    "Amount",
    "Comercio",
    "El Importe",
    "El Atajo",
    "Restaurante El Atajo",
    "Entrada del Atajo Bar",
    "La Entrada del Atajo",
    "Shortcut Input Café",
    "Shortcut Input Merchant",
    "Input → Merchant",
    "Café → Merchant",
    "Shortcut Input → Café Prueba",
    "Shortcut Input → Merchant Café",
    "Shortcut Input → Amount ₡5 000,00",
    "Shortcut Input →",
    "→ Merchant",
    "₡5 000,00",
    "2026-12-15T12:30:00-06:00",
    "",
  ])("«%s» se deja pasar", (texto) => {
    expect(esTextoDeRelleno(texto)).toBe(false);
  });

  it("lo que no es texto nunca es relleno", () => {
    for (const v of [5000, 0, null, undefined, {}]) expect(esTextoDeRelleno(v)).toBe(false);
  });
});
