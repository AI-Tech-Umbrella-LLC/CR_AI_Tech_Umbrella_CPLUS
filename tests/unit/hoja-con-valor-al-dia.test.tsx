/**
 * Con la hoja de una inversión abierta, registrar un aporte o una valuación refresca la pantalla: la
 * hoja tiene que mostrar el valor nuevo, no el de cuando se tocó la fila. Datos sintéticos.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/tz/timezone-context", () => ({
  useCaptureToday: () => () => "2026-12-28",
}));
vi.mock("@/app/(mobile)/m/(app)/inversiones/holding-detail", () => ({
  HoldingDetailSheet: "detalle",
}));
vi.mock("@/app/(mobile)/m/(app)/inversiones/inversiones-forms", () => ({
  ContributeHoldingForm: "aportar",
  HoldingPickerSheet: "selector",
  HoldingWizardSheet: "alta",
  SellHoldingForm: "vender",
}));
vi.mock("@/app/(mobile)/m/components/form-kit", () => ({
  BottomSheet: "hoja",
  ConfirmDialog: "confirmar",
  Fab: "fab",
  PlusChoiceSheet: "opciones",
  SwipeRow: "fila",
  useToast: () => ({ show: () => {} }),
}));
vi.mock("@/modules/wealth/api/actions", () => ({ removeHoldingAction: vi.fn() }));

import { InversionesManager } from "@/app/(mobile)/m/(app)/inversiones/inversiones-manager";
import { computeHoldingPerformance } from "@/modules/wealth/engine/portfolio-engine";
import { comoNativo, type Holding } from "@/modules/wealth/types";
import { buscar, dibujar, reiniciar } from "../stubs/ganchos";

const FONDO: Holding = {
  id: "h1",
  symbol: "FONDO",
  label: "Fondo de prueba",
  assetType: "fondo",
  quantity: 1,
  averageCost: 1000,
  currentValueManual: 1000,
  currency: "USD",
};
const pintar = (posiciones: Holding[]) =>
  dibujar(InversionesManager, {
    holdings: posiciones.map((h) => computeHoldingPerformance(h)),
    rawHoldings: posiciones.map(comoNativo),
    currency: "USD",
    tasas: { USD: 1 },
    openContributions: [],
  });
const hoja = (arbol: unknown) => buscar(arbol, (n) => n.type === "detalle")[0]?.props;
/** Toca la fila de la primera posición. */
function tocar(arbol: unknown) {
  const fila = buscar(arbol, (n) => /^Movimientos de/.test(String(n.props.ariaLabel)))[0]!;
  (fila.props.onClick as () => void)();
}

describe("la hoja abierta sigue a la posición", () => {
  beforeEach(reiniciar);

  it("después de un aporte muestra el valor nuevo", () => {
    tocar(pintar([FONDO]));
    expect(hoja(pintar([FONDO]))?.holding).toMatchObject({ currentValue: 1000 });
    const conAporte = { ...FONDO, averageCost: 1400, currentValueManual: 1400 };
    expect(hoja(pintar([conAporte]))).toMatchObject({
      holding: { currentValue: 1400, costBasis: 1400 },
      raw: { currentValueManual: 1400 },
    });
  });

  it("si la posición ya no está, la hoja se cierra", () => {
    tocar(pintar([FONDO, { ...FONDO, id: "h2" }]));
    expect(hoja(pintar([{ ...FONDO, id: "h2" }]))).toBeUndefined();
  });
});
