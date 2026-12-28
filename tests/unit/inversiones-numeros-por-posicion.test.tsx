/**
 * Los números de cada posición en «Administrar inversiones» (`/m/inversiones?administrar=1`): la fila
 * de la lista, el selector de «Aportar» y la hoja. Se dibujan las tres con el mismo motor de la
 * pantalla (`normalizeHoldings` + `computePortfolioAnalytics`) y datos sintéticos.
 */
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
