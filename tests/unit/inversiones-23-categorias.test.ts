/**
 * Panel de inversiones, categoría por categoría.
 *
 * Sale de una prueba manual con la app corriendo contra una base local: una posición de cada una
 * de las 23 categorías, creada por el formulario, con todas sus acciones. Acá queda fijado lo que
 * hoy funciona bien. Cada defecto confirmado en esa prueba está al final como `it.todo`, con lo que
 * debería pasar: quien lo arregle escribe la prueba y borra la línea.
 *
 * Todos los datos son inventados.
 */
import { describe, expect, it } from "vitest";

import { CATEGORY_META } from "@/modules/wealth/constants";
import {
  buildHoldingPayload,
  DIVIDENDO_VACIO,
  perPaymentFromRate,
  profileForCategory,
  type HoldingFormValues,
} from "@/modules/wealth/engine/holding-payload";
import { planContribution } from "@/modules/wealth/engine/holding-contribution";
import {
  allocationByNature,
  computeHoldingPerformance,
  computePortfolioAnalytics,
  monthlyIncomeOf,
} from "@/modules/wealth/engine/portfolio-engine";
import { holdingInputSchema } from "@/modules/wealth/schemas";
import {
  INVESTMENT_CATEGORIES,
  type Holding,
  type InvestmentCategory,
} from "@/modules/wealth/types";

const COTIZADAS: InvestmentCategory[] = [
  "accion_dividendo",
  "accion_crecimiento",
  "etf_crecimiento",
  "indexado_global",
  "cripto",
];
const MANUALES = INVESTMENT_CATEGORIES.filter((c) => !COTIZADAS.includes(c));
/** Las de flujo que piden «Ingreso que genera». */
const CON_INGRESO = MANUALES.filter((c) => CATEGORY_META[c].nature === "cashflow");

/** El formulario recién llenado: nombre, monto invertido y moneda. */
function formulario(
  category: InvestmentCategory,
  cambios: Partial<HoldingFormValues> = {},
): HoldingFormValues {
  return {
    ...DIVIDENDO_VACIO,
    category,
    name: `Prueba ${category}`,
    invested: "4000",
    cur: "USD",
    symbol: "",
    quantity: "",
    unitPrice: "",
    livePrice: null,
    livePriceCurrency: "USD",
    currentValue: "",
    income: "",
    frequency: "mensual",
    incomeMonth: "1",
    annualRatePct: "",
    maturityDate: "",
    termYears: "",
    startDate: "2026-01-15",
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
    region: "global",
    aportoCadaMes: false,
    aporteMensual: "",
    registerExpense: false,
    ...cambios,
  };
}

/** La posición que queda guardada después de ese formulario. */
function guardada(category: InvestmentCategory, cambios?: Partial<HoldingFormValues>): Holding {
  const p = holdingInputSchema.parse(buildHoldingPayload(formulario(category, cambios)));
  return { ...p, id: category, symbol: p.symbol ?? `SIN-${category}`.toUpperCase() };
}

describe("alta por el formulario · las 23 categorías", () => {
  it("son 23: 5 cotizadas, 10 de flujo y 8 de crecimiento que se valoran a mano", () => {
    const perfiles = INVESTMENT_CATEGORIES.map(profileForCategory);
    expect(perfiles).toHaveLength(23);
    expect(perfiles.filter((p) => p === "A")).toHaveLength(5);
    expect(perfiles.filter((p) => p === "B")).toHaveLength(10);
    expect(perfiles.filter((p) => p === "C")).toHaveLength(8);
  });

  it.each(INVESTMENT_CATEGORIES)("%s: el servidor acepta lo que arma el formulario", (c) => {
    const r = holdingInputSchema.safeParse(buildHoldingPayload(formulario(c)));
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      category: c,
      nature: CATEGORY_META[c].nature,
      assetType: CATEGORY_META[c].defaultAssetType,
      currency: "USD",
      purchaseDate: "2026-01-15",
    });
  });

  it.each(MANUALES)("%s: sin «valor actual», vale lo invertido y no muestra ganancia", (c) => {
    const p = computeHoldingPerformance(guardada(c));
    expect(p.costBasis).toBe(4000);
    expect(p.currentValue).toBe(4000);
    expect(p.returnPct).toBe(0);
    expect(p.priceUnavailable).toBe(false);
  });

  it.each(COTIZADAS)("%s: con precio de compra, las unidades salen del monto", (c) => {
    const h = guardada(c, { symbol: "abc", unitPrice: "512.5" });
    expect(h.symbol).toBe("ABC");
    expect(h.quantity).toBeCloseTo(4000 / 512.5, 8);
    expect(h.quantity * h.averageCost).toBeCloseTo(4000, 6);
  });

  it.each(COTIZADAS)("%s: sin precio de mercado lo dice, no inventa un valor", (c) => {
    expect(computeHoldingPerformance(guardada(c)).priceUnavailable).toBe(true);
  });
});

describe("aportar a una posición que ya existe", () => {
  it.each(MANUALES)("%s: sube igual lo invertido y el valor, y conserva la ganancia", (c) => {
    const plan = planContribution(guardada(c, { currentValue: "4600" }), { amount: 400 });
    expect(plan).toEqual({
      kind: "manual",
      addedAmount: 400,
      newInvested: 4400,
      newValue: 5000,
      currency: "USD",
    });
  });

  it.each(COTIZADAS)("%s: suma unidades al precio de ese aporte, en su moneda", (c) => {
    const h = guardada(c, { symbol: "ABC", unitPrice: "100", cur: "CRC" });
    expect(planContribution(h, { amount: 300, unitPrice: 150 })).toEqual({
      kind: "quoted",
      quantity: 2,
      unitPrice: 150,
      currency: "CRC",
    });
  });
});

describe("ingreso por mes de las categorías de flujo", () => {
  it.each(CON_INGRESO.filter((c) => c !== "nota_estructurada_flujo"))(
    "%s: reparte por mes según la frecuencia",
    (c) => {
      const mensual = (frequency: HoldingFormValues["frequency"]) =>
        monthlyIncomeOf(guardada(c, { income: "300", frequency }));
      expect(mensual("mensual")).toBe(300);
      expect(mensual("trimestral")).toBe(100);
      expect(mensual("semestral")).toBe(50);
      expect(mensual("anual")).toBe(25);
      // Un solo pago al final no es un ingreso de todos los meses.
      expect(mensual("al_vencimiento")).toBe(0);
    },
  );

  it("el cupón de una nota se recalcula cuando cambia su valor", () => {
    const nota = guardada("nota_estructurada_flujo", {
      pagaDividendos: true,
      dividendoYieldPct: "9",
    });
    expect(monthlyIncomeOf(nota)).toBeCloseTo(30, 6);
    expect(monthlyIncomeOf({ ...nota, currentValueManual: 4400 })).toBeCloseTo(33, 6);
  });

  it("el pago sugerido sale del monto y del % anual", () => {
    expect(perPaymentFromRate("25000", "6.5", "semestral")).toBe("812.5");
    expect(perPaymentFromRate("1500000", "18", "mensual")).toBe("22500");
  });
});

describe("totales con una posición de cada categoría", () => {
  const todas = INVESTMENT_CATEGORIES.map((c) =>
    guardada(
      c,
      COTIZADAS.includes(c)
        ? { symbol: `S-${c}`.slice(0, 12), unitPrice: "100" }
        : { currentValue: "4400" },
    ),
  );
  const precios = Object.fromEntries(
    todas.filter((h) => COTIZADAS.includes(h.category!)).map((h) => [h.symbol, 110]),
  );
  const a = computePortfolioAnalytics(todas, precios);

  it("el valor y lo invertido son la suma de las posiciones", () => {
    expect(a.holdingsWithPerformance).toHaveLength(23);
    expect(a.totalCostBasis).toBeCloseTo(23 * 4000, 6);
    expect(a.totalPortfolioValue).toBeCloseTo(23 * 4400, 6);
    expect(a.totalReturnPct).toBeCloseTo(0.1, 8);
  });

  it("el anillo reparte ese mismo valor: 11 de flujo y 12 de crecimiento", () => {
    const [flujo, crecimiento] = allocationByNature(a.holdingsWithPerformance);
    expect(flujo!.value).toBeCloseTo(11 * 4400, 6);
    expect(crecimiento!.value).toBeCloseTo(12 * 4400, 6);
    expect(flujo!.pct + crecimiento!.pct).toBeCloseTo(1, 8);
  });
});

/**
 * Defectos confirmados con la app corriendo. Cada línea dice lo que DEBERÍA pasar.
 */
describe("pendiente · registrar un cobro", () => {
  it.todo("«Registrar renta» llega con el monto en la moneda de la posición, sin convertir");
  it.todo("un cobro semestral o al vencimiento se guarda sin volver a elegir la frecuencia");
  it.todo("al reabrir una nota estructurada se ven los cupones que ya se registraron");
  it.todo("un pago registrado en un plan a plazo se ve en su hoja");
  it.todo("una cuenta, un bono o un préstamo registran intereses o cupones, no «renta»");
});

describe("pendiente · vender, retirar y eliminar", () => {
  it.todo("retirar plata de una posición manual baja también lo invertido, sin mostrar pérdida");
  it.todo(
    "vender una cotizada sin escribir las unidades las pide o las calcula, y baja la posición",
  );
  it.todo("vender todo en una posición manual deja en cero su valor guardado y sale del total");
  it.todo("vender más unidades de las que hay se rechaza y no registra el ingreso");
  it.todo("una posición manual pide solo el monto: no dice «Tienes 1 unidad»");
  it.todo("una posición vendida entera sale de la lista o queda marcada como cerrada");
  it.todo("eliminar una posición conserva sus ventas y dividendos, como promete el aviso");
});

describe("pendiente · alta y edición", () => {
  it.todo("una nota con pago «al vencimiento» se guarda así, no como trimestral");
  it.todo("una cotizada sin unidades ni precio no se guarda como 1 unidad al costo total");
  it.todo("sin símbolo, el nombre no se usa como símbolo para buscar un precio");
  it.todo("poner «0» en el valor actual guarda cero, no lo invertido");
  it.todo("una cripto de menos de un centavo conserva su precio de compra");
  it.todo("«Ya la tenía» pide la fecha de compra, que hoy queda en la de hoy");
  it.todo("un aporte no cambia la fecha de compra original");
  it.todo("un bono con cupones y una nota piden la fecha de vencimiento");
});

describe("pendiente · lo que muestran la fila, la hoja y los totales", () => {
  it.todo("una acción registrada en colones se muestra en colones o convertida, no con otro signo");
  it.todo("una posición con costo cero muestra su valor de mercado");
  it.todo("el gráfico de una posición usa su historia, no la de todo el portafolio");
  it.todo("los precios por unidad se muestran con decimales");
  it.todo("«Dividendos/mes» cuenta intereses, rentas y cupones configurados");
  it.todo("el interés mensual cambia cuando cambia el saldo de la cuenta");
  it.todo("el «Pago neto» de una propiedad descuenta los gastos que se cargaron");
  it.todo("el dividendo por % anual se calcula sobre el valor de mercado");
  it.todo("la barrera de una nota se explica como nivel: 65 % es caer más de 35 %");
  it.todo("el centro del anillo dice «valor», que es la cifra que muestra");
  it.todo("un depósito al vencimiento muestra su fecha y lo que va a pagar");
});
