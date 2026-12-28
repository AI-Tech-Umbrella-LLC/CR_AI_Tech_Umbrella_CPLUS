/**
 * Los números de cada posición en «Administrar inversiones» (`/m/inversiones?administrar=1`): la fila
 * de la lista, el selector de «Aportar» y la hoja. Se dibujan las tres con el mismo motor de la
 * pantalla (`normalizeHoldings` + `computePortfolioAnalytics`) y datos sintéticos.
 */
import { readFileSync } from "node:fs";

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ compras: [] as unknown[], dividendos: [] as unknown[], lista: 0 }));

// Sin jsdom: los efectos no corren, así que las listas de la hoja se siembran en su `useState`.
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  return {
    ...real,
    useState: (inicial: unknown) => {
      if (Array.isArray(inicial) && inicial.length === 0) {
        h.lista += 1; // compras es la primera lista vacía de la hoja; dividendos, la segunda
        if (h.lista === 1) return [h.compras, () => {}];
        if (h.lista === 2) return [h.dividendos, () => {}];
      }
      if (inicial === true) return [false, () => {}]; // `loading`
      return [real.useState(inicial)[0], () => {}];
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/modules/wealth/api/actions", () => ({}));
vi.mock("@/app/(mobile)/m/components/m-scrub-chart", () => ({ MScrubChart: () => null }));
vi.mock("@/app/(mobile)/m/components/form-kit", () => ({
  BottomSheet: ({ open, children }: { open?: boolean; children: ReactNode }) =>
    open === false ? null : <div>{children}</div>,
  ConfirmDialog: () => null,
  DateField: () => null,
  Fab: () => null,
  FormShell: () => null,
  MoneyField: () => null,
  PlusChoiceSheet: () => null,
  SheetSelect: () => null,
  SwipeRow: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TextInput: () => null,
  useToast: () => ({ show: () => {} }),
}));

import { HoldingDetailSheet } from "@/app/(mobile)/m/(app)/inversiones/holding-detail";
import { HoldingPickerSheet } from "@/app/(mobile)/m/(app)/inversiones/inversiones-forms";
import { InversionesManager } from "@/app/(mobile)/m/(app)/inversiones/inversiones-manager";
import { convertCurrency } from "@/lib/fx";
import { computePortfolioAnalytics } from "@/modules/wealth/engine/portfolio-engine";
import { importesDePosicion } from "@/modules/wealth/engine/importes-de-posicion";
import { normalizeHoldings } from "@/modules/wealth/services/portfolio-service";
import { comoNativo, type Holding } from "@/modules/wealth/types";

const TASAS = { USD: 1, CRC: 500 };

const base: Holding = {
  id: "p1",
  symbol: "AAA",
  assetType: "accion",
  quantity: 10,
  averageCost: 25,
  currency: "USD",
  label: "Posición de prueba",
};

/** Las tres vistas de UNA posición, como texto, con la cuenta en `primaria` y el precio en USD. */
function vistas(posicion: Partial<Holding>, precioUSD: number | null, primaria = "USD") {
  h.lista = 0;
  const cruda = comoNativo({ ...base, ...posicion });
  const precios: Record<string, number> =
    precioUSD === null
      ? {}
      : { [cruda.symbol]: convertCurrency(precioUSD, "USD", primaria, TASAS) };
  const a = computePortfolioAnalytics(normalizeHoldings([cruda], primaria, TASAS), precios);
  const perf = a.holdingsWithPerformance[0]!;
  const texto = (n: ReactNode) =>
    renderToStaticMarkup(n)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  const nada = () => {};
  const hoja = (
    <HoldingDetailSheet
      holding={perf}
      raw={cruda}
      currency={primaria}
      tasas={TASAS}
      contribution={null}
      onClose={nada}
      onEdit={nada}
      onSell={nada}
      onDelete={nada}
    />
  );
  return {
    total: a.totalPortfolioValue,
    hojaHtml: () => ((h.lista = 0), renderToStaticMarkup(hoja)),
    hoja: texto(hoja),
    lista: texto(
      <InversionesManager
        holdings={[perf]}
        rawHoldings={[cruda]}
        currency={primaria}
        tasas={TASAS}
        openContributions={[]}
      />,
    ),
    selector: texto(
      <HoldingPickerSheet
        open
        holdings={[perf]}
        rawById={new Map([[cruda.id, cruda]])}
        currency={primaria}
        tasas={TASAS}
        onPick={nada}
        onClose={nada}
      />,
    ),
  };
}

beforeEach(() => {
  h.compras = [];
  h.dividendos = [];
});

describe("una posición normal en USD se lee igual que siempre", () => {
  it("10 a $25 de costo, a $30: vale $300 y ganó $50", () => {
    const v = vistas({}, 30);
    expect(v.lista).toContain("$300");
    expect(v.selector).toContain("$300");
    expect(v.hoja).toContain("$300");
    expect(v.hoja).toContain("Invertido $250 · +$50");
  });

  it("lo mismo con la cuenta en colones: la posición sigue en dólares", () => {
    const v = vistas({}, 30, "CRC");
    expect(v.lista).toContain("$300");
    expect(v.selector).toContain("$300");
    expect(v.hoja).toContain("Invertido $250 · +$50");
  });
});

describe("el valor sale de cantidad × precio, no del rendimiento", () => {
  it.each(["USD", "CRC"])(
    "costo cero, cuenta en %s: vale cantidad × precio, no cero",
    (primaria) => {
      const v = vistas({ averageCost: 0 }, 28.1, primaria);
      expect(v.total).toBeCloseTo(convertCurrency(281, "USD", primaria, TASAS), 6);
      expect(v.lista).toContain("$281");
      expect(v.selector).toContain("$281");
      expect(v.hoja).toContain("$281");
      expect(v.hoja).toContain("Invertido $0 · +$281");
    },
  );

  it("un promedio menor que un centavo, guardado en 0, también cuenta", () => {
    const v = vistas({ assetType: "cripto", quantity: 5_000_000, averageCost: 0 }, 0.00002);
    expect(v.lista).toContain("$100");
    expect(v.selector).toContain("$100");
    expect(v.hoja).toContain("$100");
  });

  it("una manual heredada (costo cero) muestra su valor manual, en su moneda", () => {
    const v = vistas(
      {
        assetType: "inmueble",
        quantity: 1,
        averageCost: 0,
        currentValueManual: 900_000,
        currency: "CRC",
      },
      null,
    );
    expect(v.lista).toContain("₡900.000");
    expect(v.selector).toContain("₡900.000");
    expect(v.hoja).toContain("₡900.000");
  });
});

describe("una cotizada registrada en otra moneda se convierte a la moneda en que cotiza", () => {
  // La misma posición de $250 de costo, registrada en colones: ₡12.500 por acción.
  const enColones: Partial<Holding> = { currency: "CRC", averageCost: 12_500 };

  it.each(["USD", "CRC"])("registrada en colones, cuenta en %s: se lee en dólares", (primaria) => {
    const v = vistas(enColones, 30, primaria);
    expect(v.lista).toContain("$300");
    expect(v.selector).toContain("$300");
    expect(v.hoja).toContain("$300");
    expect(v.hoja).toContain("Invertido $250 · +$50");
  });

  it("sin precio, lo invertido también se convierte", () => {
    expect(vistas(enColones, null).hoja).toContain("Invertido $250 · no pudimos cotizarlo");
  });

  it("sus pagos y su precio promedio también", () => {
    h.compras = [
      { id: "c1", occurredOn: "2026-01-05", amount: 125_000, quantity: 10, currency: "CRC" },
    ];
    h.dividendos = [
      { id: "d1", holdingId: "p1", paymentDate: "2026-02-05", amount: 10_000, currency: "CRC" },
    ];
    const v = vistas(
      {
        ...enColones,
        category: "accion_dividendo",
        nature: "cashflow",
        payoutEnabled: true,
        payoutMode: "manual",
        payoutAmount: 5_000,
        payoutFrequency: "mensual",
      },
      30,
    );
    expect(v.lista).toContain("$10/mes");
    expect(v.hoja).toContain("$10 neto · mensual");
    expect(v.hoja).toContain("$120 al año");
    expect(v.hoja).toContain("Precio promedio $25,00");
    expect(v.hoja).toMatch(/Dividendos cobrados \$20 /);
    // Cada movimiento sigue en la moneda en que se registró.
    expect(v.hoja).toContain("₡125.000");
    expect(v.hoja).toContain("+₡10.000");
  });

  it("una no cotizada se queda en su moneda registrada, sea cual sea la de la cuenta", () => {
    const local = {
      assetType: "inmueble" as const,
      quantity: 1,
      averageCost: 400,
      currency: "USD",
    };
    const v = vistas({ ...local, currentValueManual: 500 }, null, "CRC");
    expect(v.lista).toContain("$500");
    expect(v.selector).toContain("$500");
    expect(v.hoja).toContain("Invertido $400 · +$100");
  });

  it("sin tasa para convertir, queda en la moneda de la cuenta y con su etiqueta", () => {
    const cruda = comoNativo({ ...base, ...enColones });
    const [perf] = computePortfolioAnalytics([cruda], { AAA: 15_000 }).holdingsWithPerformance;
    expect(importesDePosicion(perf!, cruda, "CRC", { CRC: 500 })).toMatchObject({
      moneda: "CRC",
      invertido: 125_000,
      valor: 150_000,
      precio: 15_000,
    });
  });
});

describe("los precios por unidad llevan sus decimales; los montos totales, no", () => {
  it("la hoja: precio promedio, cada compra y su promedio", () => {
    h.compras = [
      { id: "c1", occurredOn: "2026-01-05", amount: 360, quantity: 10, currency: "USD" },
      { id: "c2", occurredOn: "2026-02-05", amount: 325, quantity: 10, currency: "USD" },
    ];
    const v = vistas({ quantity: 20, averageCost: 34.25 }, 28.1);
    expect(v.hoja).toContain("Precio promedio $34,25 · 2 compras");
    expect(v.hoja).toContain("10 @ $36,00");
    expect(v.hoja).toContain("10 @ $32,50");
    expect(v.hoja).toContain("prom. $34,25");
    // Totales sin cambio: siguen enteros.
    expect(v.hoja).toContain("$562 Invertido $685 · −$123");
    expect(v.hoja).toContain("$360 ");
  });

  it("una moneda que vale centavos no sale en $0", () => {
    h.compras = [
      { id: "c1", occurredOn: "2026-01-05", amount: 1_495, quantity: 10_000, currency: "USD" },
    ];
    const v = vistas({ assetType: "cripto", quantity: 10_000, averageCost: 0.1495 }, 0.1495);
    expect(v.hoja).toContain("@ $0,1495");
    expect(v.hoja).toContain("prom. $0,1495");
    expect(v.hoja).toContain("Precio promedio $0,1495");
  });

  // El precio actual, el objetivo y las alertas viven en estado que solo llena la red: se fija que
  // cada uno pase por el formateador de precio y no por el de montos.
  it("el precio actual, el objetivo, las alertas y «en vivo» usan el mismo formateador", () => {
    const dir = "src/app/(mobile)/m/(app)/inversiones";
    const detalle = readFileSync(`${dir}/holding-detail.tsx`, "utf8");
    const formularios = readFileSync(`${dir}/inversiones-forms.tsx`, "utf8");
    expect(detalle).toContain("precioPorUnidad(alertLive.price, alertLive.currency)");
    expect(detalle).toContain("precioPorUnidad(alertTarget, cur)");
    expect(detalle).toMatch(/precioPorUnidad\(a\.targetPrice \?\? 0, a\.currency \?\? ""\)/);
    expect(formularios).toContain("precioPorUnidad(p.livePrice, p.livePriceCurrency)");
  });
});

describe("el centro del anillo dice lo que muestra", () => {
  it("«valor actual», que es la cifra que lleva, y no «invertido»", () => {
    const pagina = readFileSync("src/app/(mobile)/m/(app)/inversiones/page.tsx", "utf8");
    expect(pagina).toMatch(
      /centerValue=\{formatCompact\(a\.totalPortfolioValue, currency\)\}\s+centerLabel="valor actual"/,
    );
  });
});

describe("un rendimiento de 0,0 % no es ganancia ni pérdida, en la lista y en la hoja", () => {
  /** Clase y texto del porcentaje en la hoja. */
  const enLaHoja = (precio: number, costo = 25) => {
    const html = vistas({ averageCost: costo }, precio).hojaHtml();
    const m = html.match(/class="mono (pos|neg|muted)"[^>]*>([^<]*(?:<!-- -->[^<]*)*%)/);
    return m && { clase: m[1], texto: m[2]!.replace(/<!-- -->/g, "") };
  };

  it("en neutro y sin signo cuando vale lo que costó", () => {
    expect(enLaHoja(25)).toEqual({ clase: "muted", texto: "0.0%" });
  });

  it("también cuando la diferencia es tan chica que se lee 0,0", () => {
    expect(enLaHoja(25.001)).toEqual({ clase: "muted", texto: "0.0%" });
    expect(enLaHoja(24.999)).toEqual({ clase: "muted", texto: "0.0%" });
    expect(vistas({}, 25.001).lista).toMatch(/\$250 0\.0%/);
  });

  it("con ganancia o pérdida, los colores y signos de la lista", () => {
    expect(enLaHoja(30)).toEqual({ clase: "pos", texto: "+20.0%" });
    expect(enLaHoja(20)).toEqual({ clase: "neg", texto: "−20.0%" });
    expect(vistas({}, 20).lista).toContain("−20.0%");
  });
});

describe("el precio promedio es lo invertido entre las unidades que quedan", () => {
  it("después de editar la posición, no el promedio de las compras registradas", () => {
    h.compras = [
      { id: "c1", occurredOn: "2026-01-05", amount: 200, quantity: 10, currency: "USD" },
    ];
    const v = vistas({ quantity: 10, averageCost: 25 }, 30);
    expect(v.hoja).toContain("Precio promedio $25,00");
    expect(v.hoja).toContain("prom. $20,00");
  });
});
