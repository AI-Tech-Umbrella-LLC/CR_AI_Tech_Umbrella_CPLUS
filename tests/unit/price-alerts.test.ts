import { describe, it, expect } from "vitest";
import {
  crossed,
  distinctSymbolFetches,
  priceKey,
  timeHeldFires,
  vestingFires,
  alertFires,
  selectFiringAlerts,
  kindsFromParam,
  inferDirection,
  rangoDesde,
  type EvaluableAlert,
  type AlertEvalContext,
} from "@/modules/wealth/engine/price-alerts";

const NOW = "2026-07-27T12:00:00.000Z";

/** Alerta evaluable con defaults nulos; solo se sobrescribe lo del kind bajo prueba. */
function A(over: Partial<EvaluableAlert> & { id: string }): EvaluableAlert & { id: string } {
  return {
    kind: "price",
    symbol: null,
    assetType: null,
    direction: null,
    targetPrice: null,
    holdingId: null,
    yearsThreshold: null,
    triggerDate: null,
    ...over,
  };
}

function ctx(over: Partial<AlertEvalContext> = {}): AlertEvalContext {
  return {
    nowIso: NOW,
    priceByKey: new Map(),
    purchaseDateByHolding: new Map(),
    ...over,
  };
}

describe("crossed · dispara al cruzar el objetivo", () => {
  it("above alcanza/supera; below alcanza/baja; ambos exactos disparan", () => {
    expect(crossed("above", 80000, 80000)).toBe(true);
    expect(crossed("above", 79999, 80000)).toBe(false);
    expect(crossed("below", 48, 50)).toBe(true);
    expect(crossed("below", 51, 50)).toBe(false);
  });
  it("precio inválido (≤0 / NaN) nunca dispara", () => {
    expect(crossed("above", 0, 80000)).toBe(false);
    expect(crossed("below", Number.NaN, 50)).toBe(false);
  });

  it("OVERSHOOT: un precio que sobrepasó el target igual dispara (≥/≤, no ==)", () => {
    expect(crossed("above", 85000, 80000)).toBe(true); // saltó por encima entre chequeos
    expect(crossed("below", 40, 50)).toBe(true); // cayó por debajo entre chequeos
  });
});

describe("inferDirection · dirección desde el precio actual (sin pedirla al usuario)", () => {
  it("target por encima del actual → above; por debajo → below", () => {
    expect(inferDirection(90000, 80000)).toBe("above");
    expect(inferDirection(70000, 80000)).toBe("below");
  });

  it("target ≈ actual (dentro del epsilon) o exacto → null (ambiguo, no se guarda)", () => {
    expect(inferDirection(80000, 80000)).toBeNull();
    expect(inferDirection(80000 * (1 + 5e-5), 80000)).toBeNull(); // dentro del 0,01%
  });

  it("datos inválidos (≤0 / NaN) → null", () => {
    expect(inferDirection(0, 80000)).toBeNull();
    expect(inferDirection(90000, 0)).toBeNull();
    expect(inferDirection(Number.NaN, 80000)).toBeNull();
  });
});

describe("distinctSymbolFetches · un fetch por símbolo (dedup)", () => {
  it("colapsa mismo símbolo/tipo y normaliza a mayúsculas", () => {
    expect(
      distinctSymbolFetches([
        { symbol: "btc", assetType: "cripto" },
        { symbol: "BTC", assetType: "cripto" },
        { symbol: "AAPL", assetType: "accion" },
      ]),
    ).toEqual([
      { symbol: "BTC", assetType: "cripto" },
      { symbol: "AAPL", assetType: "accion" },
    ]);
  });
  it("mismo símbolo, tipos distintos → dos fetches; vacío → vacío", () => {
    expect(distinctSymbolFetches([{ symbol: "X", assetType: "etf" }, { symbol: "X", assetType: "accion" }])).toHaveLength(2);
    expect(distinctSymbolFetches([])).toEqual([]);
  });
});

describe("timeHeldFires · años invertido contra purchaseDate", () => {
  it("dispara cuando los años alcanzan el umbral", () => {
    // Comprado hace ~3 años → umbral 2 dispara, umbral 5 no.
    expect(timeHeldFires("2023-07-01", 2, NOW)).toBe(true);
    expect(timeHeldFires("2023-07-01", 5, NOW)).toBe(false);
  });
  it("sin purchaseDate o umbral inválido → no dispara", () => {
    expect(timeHeldFires(null, 2, NOW)).toBe(false);
    expect(timeHeldFires("2023-07-01", 0, NOW)).toBe(false);
  });
});

describe("vestingFires · fecha objetivo", () => {
  it("dispara cuando hoy alcanzó o pasó la fecha", () => {
    expect(vestingFires("2026-07-27", NOW)).toBe(true); // hoy
    expect(vestingFires("2026-07-26", NOW)).toBe(true); // pasada
    expect(vestingFires("2026-07-28", NOW)).toBe(false); // futura
    expect(vestingFires(null, NOW)).toBe(false);
  });
});

describe("alertFires / selectFiringAlerts · cada tipo con su condición", () => {
  const prices = new Map([[priceKey("BTC", "cripto"), { price: 81000 }]]);
  const purchase = new Map([["h1", "2023-07-01" as string | null]]);

  it("price: dispara solo con precio y cruce; sin precio no rompe", () => {
    const hit = A({ id: "p1", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 80000 });
    const miss = A({ id: "p2", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 90000 });
    const noPrice = A({ id: "p3", kind: "price", symbol: "XXX", assetType: "accion", direction: "above", targetPrice: 1 });
    expect(alertFires(hit, ctx({ priceByKey: prices }))).toBe(true);
    expect(alertFires(miss, ctx({ priceByKey: prices }))).toBe(false);
    expect(alertFires(noPrice, ctx({ priceByKey: prices }))).toBe(false);
  });

  it("time_held: usa la purchaseDate del holding", () => {
    const fire = A({ id: "t1", kind: "time_held", holdingId: "h1", yearsThreshold: 2 });
    const noFire = A({ id: "t2", kind: "time_held", holdingId: "h1", yearsThreshold: 10 });
    const noHolding = A({ id: "t3", kind: "time_held", holdingId: "hX", yearsThreshold: 1 });
    expect(alertFires(fire, ctx({ purchaseDateByHolding: purchase }))).toBe(true);
    expect(alertFires(noFire, ctx({ purchaseDateByHolding: purchase }))).toBe(false);
    expect(alertFires(noHolding, ctx({ purchaseDateByHolding: purchase }))).toBe(false);
  });

  it("vesting: usa la fecha de la alerta", () => {
    expect(alertFires(A({ id: "v1", kind: "vesting", triggerDate: "2026-07-27" }), ctx())).toBe(true);
    expect(alertFires(A({ id: "v2", kind: "vesting", triggerDate: "2026-12-31" }), ctx())).toBe(false);
  });

  it("selectFiringAlerts filtra mixto y sobre lista vacía (one_shot ya inactiva) no dispara nada", () => {
    const alerts = [
      A({ id: "p1", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 80000 }),
      A({ id: "t1", kind: "time_held", holdingId: "h1", yearsThreshold: 2 }),
      A({ id: "v1", kind: "vesting", triggerDate: "2026-07-27" }),
      A({ id: "miss", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 90000 }),
    ];
    const out = selectFiringAlerts(alerts, ctx({ priceByKey: prices, purchaseDateByHolding: purchase }));
    expect(out.map((a) => a.id)).toEqual(["p1", "t1", "v1"]);
    expect(selectFiringAlerts([], ctx({ priceByKey: prices }))).toEqual([]);
  });
});

describe("kindsFromParam · cadencias separadas por tipo", () => {
  it("price → solo precio; date → time_held+vesting; all/ausente → todos", () => {
    expect(kindsFromParam("price")).toEqual(["price"]);
    expect(kindsFromParam("date")).toEqual(["time_held", "vesting"]);
    expect(kindsFromParam("all")).toBeUndefined();
    expect(kindsFromParam(null)).toBeUndefined();
    expect(kindsFromParam("otro")).toBeUndefined();
  });

  it("la corrida 'date' NO incluye 'price' → 0 símbolos que cotizar (no llama getMarketPrice)", () => {
    // La consulta filtra por estos kinds; sin 'price' → distinctSymbolFetches([]) → 0 fetches.
    expect(kindsFromParam("date")).not.toContain("price");
  });

  it("la corrida 'price' NO incluye tipos de fecha", () => {
    const kinds = kindsFromParam("price")!;
    expect(kinds).not.toContain("time_held");
    expect(kinds).not.toContain("vesting");
  });
});

describe("crossed con rango · toques entre dos revisiones", () => {
  it("above dispara por el máximo de la ventana aunque el precio actual esté por debajo", () => {
    expect(crossed("above", 79000, 80000, { high: 80100, low: 78500 })).toBe(true);
    expect(crossed("above", 79000, 80000, { high: 79900, low: 78500 })).toBe(false);
  });

  it("below dispara por el mínimo de la ventana aunque el precio actual esté por encima", () => {
    expect(crossed("below", 61000, 60000, { high: 61500, low: 59900 })).toBe(true);
    expect(crossed("below", 61000, 60000, { high: 61500, low: 60100 })).toBe(false);
  });

  it("un rango inválido se ignora (decide el precio puntual)", () => {
    expect(crossed("above", 79000, 80000, { high: NaN, low: NaN })).toBe(false);
    expect(crossed("above", 79000, 80000, { high: -1, low: 0 })).toBe(false);
    expect(crossed("below", 61000, 60000, { high: 0, low: 0 })).toBe(false);
    expect(crossed("above", 81000, 80000, { high: NaN, low: NaN })).toBe(true);
  });

  it("un precio inválido sigue sin disparar aunque el rango cruce", () => {
    expect(crossed("above", 0, 80000, { high: 90000, low: 70000 })).toBe(false);
    expect(crossed("below", NaN, 60000, { high: 90000, low: 50000 })).toBe(false);
  });

  it("sin rango (undefined o null) es idéntico a antes", () => {
    for (const [d, p, t] of [
      ["above", 80000, 80000],
      ["above", 79999, 80000],
      ["below", 60000, 60000],
      ["below", 60001, 60000],
    ] as const) {
      expect(crossed(d, p, t, undefined)).toBe(crossed(d, p, t));
      expect(crossed(d, p, t, null)).toBe(crossed(d, p, t));
    }
  });
});

describe("rangoDesde · máximo y mínimo de las velas desde un instante", () => {
  const velas = [
    { openTime: 1_000, high: 100, low: 90, close: 95 },
    { openTime: 2_000, high: 120, low: 99, close: 110 },
    { openTime: 3_000, high: 115, low: 105, close: 112 },
  ];

  it("excluye las velas que abrieron antes de `desde`", () => {
    expect(rangoDesde(velas, 0)).toEqual({ high: 120, low: 90 });
    expect(rangoDesde(velas, 2_000)).toEqual({ high: 120, low: 99 });
    expect(rangoDesde(velas, 2_500)).toEqual({ high: 115, low: 105 });
  });

  it("null si no queda ninguna vela", () => {
    expect(rangoDesde(velas, 3_001)).toBeNull();
    expect(rangoDesde([], 0)).toBeNull();
  });
});

describe("alertFires con rango · cada alerta usa SU rango", () => {
  const prices = new Map([[priceKey("BTC", "cripto"), { price: 79000 }]]);
  const vieja = A({ id: "vieja", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 80000 });
  const nueva = A({ id: "nueva", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 80000 });

  it("dispara la alerta cuyo rango tocó el objetivo y no la otra del mismo símbolo", () => {
    // La vieja vio el pico (80.100); la nueva se creó después y solo vio hasta 79.500.
    const rangoByAlertId = new Map([
      ["vieja", { high: 80100, low: 78000 }],
      ["nueva", { high: 79500, low: 78000 }],
    ]);
    const c = ctx({ priceByKey: prices, rangoByAlertId });
    expect(alertFires(vieja, c)).toBe(true);
    expect(alertFires(nueva, c)).toBe(false);
    expect(selectFiringAlerts([vieja, nueva], c).map((a) => a.id)).toEqual(["vieja"]);
  });

  it("sin rango para la alerta → solo el precio puntual", () => {
    const c = ctx({ priceByKey: prices, rangoByAlertId: new Map([["otra", { high: 99999, low: 1 }]]) });
    expect(alertFires(vieja, c)).toBe(false);
  });
});

describe("ventana por alerta · editar o reactivar reinicia la ventana", () => {
  // Mismo cálculo que el barrido: rangoDesde(velas, max(updatedAt, inicioVentana)).
  const ahora = Date.parse("2026-12-14T19:00:00.000Z");
  const inicioVentana = ahora - 20 * 60_000;
  const velas = [
    // Pico a 80.100 hace 15 min: dentro de la ventana de 20 min.
    { openTime: ahora - 15 * 60_000, high: 80100, low: 79000, close: 79500 },
    { openTime: ahora - 5 * 60_000, high: 79600, low: 79000, close: 79200 },
    { openTime: ahora - 60_000, high: 79400, low: 79000, close: 79100 },
  ];
  const prices = new Map([[priceKey("BTC", "cripto"), { price: 79100 }]]);
  const alerta = A({ id: "a1", kind: "price", symbol: "BTC", assetType: "cripto", direction: "above", targetPrice: 80000 });
  const evalua = (updatedAt: string) => {
    const rango = rangoDesde(velas, Math.max(Date.parse(updatedAt), inicioVentana));
    const rangoByAlertId = new Map(rango ? [["a1", rango]] : []);
    return alertFires(alerta, ctx({ priceByKey: prices, rangoByAlertId }));
  };

  it("editada hace 10 min: el pico de hace 15 (anterior a la edición) NO la dispara", () => {
    expect(evalua(new Date(ahora - 10 * 60_000).toISOString())).toBe(false);
  });

  it("sin edición reciente (updated_at viejo): el mismo pico SÍ la dispara", () => {
    expect(evalua("2026-12-01T00:00:00.000Z")).toBe(true);
  });
});
