/**
 * Al aportar a una cotizada se sugiere el precio de mercado, en la moneda de la posición. Antes era
 * el promedio: aceptarlo sumaba unidades a un precio que ya no existe. Todo inventado.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/wealth/api/actions", () => ({}));

import { ContributeHoldingForm } from "@/app/(mobile)/m/(app)/inversiones/inversiones-forms";
import { ToastProvider } from "@/app/(mobile)/m/components/form-kit";
import { precioSugerido } from "@/modules/wealth/engine/holding-contribution";
import { computeHoldingPerformance } from "@/modules/wealth/engine/portfolio-engine";
import { comoNativo, type Holding } from "@/modules/wealth/types";

const VOO: Holding = {
  id: "v",
  symbol: "VOO",
  assetType: "etf",
  quantity: 8,
  averageCost: 512.5,
  currency: "USD",
};
/** La posición como la entrega el motor: todo en colones, a 500 por dólar. */
const enColones = (h: Holding, precio?: number) =>
  computeHoldingPerformance({ ...h, averageCost: h.averageCost * 500 }, precio && precio * 500);

describe("precioSugerido", () => {
  it("es el de mercado, en la moneda de la posición", () => {
    expect(precioSugerido(VOO, enColones(VOO, 681.234), "CRC")).toEqual({
      precio: 681.23,
      esActual: true,
    });
    expect(precioSugerido(VOO, computeHoldingPerformance(VOO, 681.2), "USD").precio).toBe(681.2);
  });

  it("también en una vendida entera y en una cripto de menos de un dólar", () => {
    const cerrada = { ...VOO, quantity: 0 };
    expect(precioSugerido(cerrada, enColones(cerrada, 700), "CRC").precio).toBe(700);
    const cripto: Holding = { ...VOO, assetType: "cripto", averageCost: 0.07 };
    expect(precioSugerido(cripto, enColones(cripto, 0.06812), "CRC").precio).toBeCloseTo(
      0.06812,
      8,
    );
  });

  it("sin precio de mercado, el promedio, y lo dice", () => {
    for (const p of [null, enColones(VOO)]) {
      expect(precioSugerido(VOO, p, "CRC")).toEqual({ precio: 512.5, esActual: false });
    }
  });
});

it("el formulario se abre con ese precio y dice cuál es", () => {
  const html = (precio?: number) =>
    renderToStaticMarkup(
      <ToastProvider>
        <ContributeHoldingForm
          holding={comoNativo(VOO)}
          posicion={enColones(VOO, precio)}
          currency="CRC"
          onSuccess={() => {}}
        />
      </ToastProvider>,
    );
  expect(html(681.2)).toContain('value="681.2"');
  expect(html(681.2)).toContain("Es el precio actual");
  expect(html()).toContain('value="512.5"');
  expect(html()).toContain("Es tu precio promedio");
});
