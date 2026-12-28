/**
 * Una nota que paga una sola vez, al final, se guarda así. Antes el formulario lo ofrecía y se
 * guardaba como trimestral: mostraba un ingreso de todos los meses que no existe. Todo inventado.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildHoldingPayload,
  DIVIDENDO_VACIO,
  type HoldingFormValues,
} from "@/modules/wealth/engine/holding-payload";
import { monthlyIncomeOf } from "@/modules/wealth/engine/portfolio-engine";
import { holdingInputSchema } from "@/modules/wealth/schemas";
import type { Holding } from "@/modules/wealth/types";

function guardar(cambios: Partial<HoldingFormValues>) {
  const v = {
    ...DIVIDENDO_VACIO,
    category: "nota_estructurada",
    name: "Nota de prueba",
    invested: "12000",
    cur: "USD",
    symbol: "",
    quantity: "",
    unitPrice: "",
    livePrice: null,
    livePriceCurrency: "USD",
    currentValue: "",
    income: "",
    annualRatePct: "",
    termYears: "",
    maturityDate: "2029-06",
    startDate: "2026-01-15",
    region: "global",
    pagaDividendos: true,
    dividendoYieldPct: "6",
    ...cambios,
  } as HoldingFormValues;
  return holdingInputSchema.parse(buildHoldingPayload(v));
}
const porMes = (h: ReturnType<typeof guardar>) =>
  monthlyIncomeOf({ ...h, id: "n", symbol: "NOTA" } as Holding);

describe("pago de una nota estructurada", () => {
  it("«al vencimiento» se guarda así, con su fecha, y no es un ingreso de cada mes", () => {
    const h = guardar({ dividendoFrecuencia: "al_vencimiento" });
    expect(h.payoutFrequency).toBe("al_vencimiento");
    expect(h.maturityDate).toBe("2029-06-01");
    expect(porMes(h)).toBe(0);
  });

  it("las demás frecuencias siguen igual", () => {
    const h = guardar({ dividendoFrecuencia: "trimestral" });
    expect(h.payoutFrequency).toBe("trimestral");
    expect(porMes(h)).toBeCloseTo(60, 6);
  });
});
