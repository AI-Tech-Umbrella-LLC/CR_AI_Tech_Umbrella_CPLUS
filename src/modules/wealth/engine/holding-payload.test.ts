import { describe, it, expect, afterEach, vi } from "vitest";
import {
  buildHoldingPayload,
  DIVIDENDO_VACIO,
  type HoldingFormValues,
} from "@/modules/wealth/engine/holding-payload";
import { computeHoldingPerformance } from "@/modules/wealth/engine/portfolio-engine";
import { holdingInputSchema } from "@/modules/wealth/schemas";
import type { Holding, InvestmentCategory } from "@/modules/wealth/types";

/**
 * #90 · sub-bug A — la fecha de compra NUNCA sale del reloj UTC del server.
 *
 * El wizard (web y móvil) captura `startDate` con `useCaptureToday()` (tz-aware). El engine debe
 * USARLA para `purchaseDate` en TODAS las categorías. El bug: `buildHoldingPayload` fechaba con
 * `new Date().toISOString()` (UTC) salvo en plan_inversion → a la noche en zonas negativas (UTC-6)
 * la compra quedaba fechada +1 día.
 */

/** Form completo con defaults sanos; se sobreescribe lo relevante por caso. */
function mk(overrides: Partial<HoldingFormValues> = {}): HoldingFormValues {
  return {
    category: "accion_crecimiento",
    name: "Test",
    invested: "1000",
    cur: "USD",
    symbol: "VOO",
    quantity: "0",
    unitPrice: "100",
    livePrice: null,
    livePriceCurrency: "USD",
    currentValue: "",
    income: "",
    frequency: "mensual",
    incomeMonth: "",
    annualRatePct: "",
    maturityDate: "",
    termYears: "",
    startDate: "2026-08-28",
    subtype: "alquiler",
    rc: {
      purchasePrice: "",
      closingCosts: "",
      vacancyPct: "",
      mgmtPct: "",
      maintenance: "",
      hoa: "",
      propertyTax: "",
      insurance: "",
      services: "",
    },
    debtId: "",
    region: "us",
    aportoCadaMes: false,
    aporteMensual: "",
    ...DIVIDENDO_VACIO,
    registerExpense: false,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("buildHoldingPayload · purchaseDate (#90)", () => {
  it("COTIZADO: usa v.startDate, no el reloj (era el camino roto: siempre UTC)", () => {
    const p = buildHoldingPayload(mk({ category: "accion_crecimiento", startDate: "2026-08-28" }));
    expect(p.purchaseDate).toBe("2026-08-28");
  });

  it("MANUAL no-plan_inversion: usa v.startDate (también fechaba UTC)", () => {
    const p = buildHoldingPayload(
      mk({
        category: "cuenta_remunerada",
        unitPrice: "",
        currentValue: "500",
        startDate: "2026-08-28",
      }),
    );
    expect(p.purchaseDate).toBe("2026-08-28");
  });

  it("plan_inversion: sigue honrando v.startDate (sin regresión)", () => {
    const p = buildHoldingPayload(
      mk({ category: "plan_inversion" as InvestmentCategory, startDate: "2026-08-28" }),
    );
    expect(p.purchaseDate).toBe("2026-08-28");
  });

  it("REPRO 23:00 UTC-6: con el reloj del server en el día SIGUIENTE (UTC), fecha el día LOCAL capturado", () => {
    // 2026-08-29T05:00Z == 2026-08-28 23:00 en America/Costa_Rica (UTC-6). El form captura el día
    // local ("2026-08-28") en startDate; el reloj del server (UTC) ya está en "2026-08-29".
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-29T05:00:00Z"));
    const p = buildHoldingPayload(mk({ category: "cripto", startDate: "2026-08-28" }));
    expect(p.purchaseDate).toBe("2026-08-28"); // día local capturado…
    expect(p.purchaseDate).not.toBe("2026-08-29"); // …no el UTC-mañana del reloj (el bug)
  });
});

describe("valor actual de una posición manual", () => {
  const manual = (currentValue: string, category: InvestmentCategory = "startup") =>
    mk({ category, symbol: "", unitPrice: "", quantity: "", invested: "500", currentValue });
  const previa = (mas: Partial<Holding>) =>
    ({ quantity: 1, averageCost: 500, currentValueManual: 700, ...mas }) as Holding;

  it.each<InvestmentCategory>(["startup", "compra_negocio", "alternativo"])(
    "%s: un 0 escrito se guarda y se ve como 0, en el alta y en la edición",
    (categoria) => {
      for (const p of [
        buildHoldingPayload(manual("0", categoria)),
        buildHoldingPayload(manual("0", categoria), previa({})),
      ]) {
        const guardado = holdingInputSchema.parse(p);
        expect(guardado.currentValueManual).toBe(0);
        const vista = computeHoldingPerformance(
          { ...previa({}), ...guardado } as unknown as Holding,
          undefined,
        );
        expect(vista).toMatchObject({ currentValue: 0, costBasis: 500, profitLoss: -500 });
        expect(vista.returnPct).toBe(-1);
      }
    },
  );

  it("vacío sigue valiendo lo invertido", () => {
    expect(buildHoldingPayload(manual("")).currentValueManual).toBe(500);
    expect(buildHoldingPayload(manual(""), previa({})).currentValueManual).toBe(500);
  });

  it("volver a editar una que ya vale 0 la deja en 0", () => {
    const p = buildHoldingPayload(manual("0"), previa({ currentValueManual: 0 }));
    expect(p.currentValueManual).toBe(0);
  });

  it.each([
    ["cerrada", { quantity: 0, currentValueManual: 0 }],
    ["por completar", { quantity: 0, currentValueManual: 0, needsDetail: true }],
  ])("el 0 con el que abre una posición %s no cuenta como escrito", (_caso, mas) => {
    expect(buildHoldingPayload(manual("0"), previa(mas)).currentValueManual).toBe(500);
  });
});
