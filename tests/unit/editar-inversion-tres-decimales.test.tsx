/**
 * Abrir «Editar» con el campo de monto DE VERDAD. `MoneyField` lee «49.995» como miles, no reconoce
 * el número con el que lo sembraron y entra en bucle: la hoja no abre. Datos sintéticos.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/modules/wealth/api/actions", () => ({}));
vi.mock("@/app/(mobile)/m/components/form-kit/toast", () => ({
  useToast: () => ({ show: () => {} }),
}));

// En el servidor el portal no dibuja nada, y la prueba pasaría en falso.
vi.mock("@/app/(mobile)/m/components/mobile-portal", () => ({
  MobilePortal: ({ children }: { children: ReactNode }) => children,
}));

import {
  ContributeHoldingForm,
  HoldingWizardSheet,
} from "@/app/(mobile)/m/(app)/inversiones/inversiones-forms";
import { comoNativo, type Holding } from "@/modules/wealth/types";

const posicion = (h: Partial<Holding>) =>
  comoNativo({
    id: "p1",
    symbol: "AAA",
    assetType: "accion",
    quantity: 1.5,
    averageCost: 33.33,
    currency: "USD",
    label: "Posición de prueba",
    ...h,
  });
/** Lo que dice cada campo de monto, en orden, sin los vacíos. */
const montos = (html: string) =>
  [...html.matchAll(/<input[^>]*m-money-inp[^>]*>/g)]
    .map((m) => m[0].match(/value="([^"]*)"/)?.[1])
    .filter(Boolean);
const editar = (h: Partial<Holding>) =>
  renderToStaticMarkup(
    <HoldingWizardSheet
      open
      onClose={() => {}}
      primaryCurrency="USD"
      prefill={posicion(h)}
      editId="p1"
    />,
  );

describe("abrir «Editar» cuando el monto o el precio dan tres decimales", () => {
  it("1,5 × 33,33 = 49,995", () => {
    expect(montos(editar({}))).toEqual(["50", "33.33"]);
  });

  it("un promedio de 36,125", () => {
    expect(montos(editar({ quantity: 2, averageCost: 36.125 }))).toEqual(["72.25", "36.13"]);
  });

  it("aportar a una con promedio de 36,125", () => {
    const html = renderToStaticMarkup(
      <ContributeHoldingForm
        holding={posicion({ quantity: 2, averageCost: 36.125 })}
        posicion={null}
        currency="USD"
        onSuccess={() => {}}
      />,
    );
    expect(html).toContain('value="36.13"');
  });
});
