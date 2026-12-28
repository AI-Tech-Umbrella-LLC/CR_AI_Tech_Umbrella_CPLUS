/** Lo que apareció al recorrer la app con otras cuentas: en dólares, vacía y en computadora. */
import { describe, expect, it } from "vitest";

import { formatMovimiento } from "@/app/(mobile)/m/lib/importe-de-movimiento";

describe("importe de un movimiento", () => {
  it.each([
    [123.45, "USD", "$123,45"],
    [123.5, "USD", "$123,50"],
    [3000, "USD", "$3.000"],
    [2999.999, "USD", "$3.000"],
    [12350.5, "CRC", "₡12.351"],
    [0.0015, "BTC", "₿0,00150000"],
    [-56.45, "USD", "−$56,45"],
  ])("%s %s → %s", (n, moneda, texto) => {
    expect(formatMovimiento(n, moneda)).toBe(texto);
  });
});
