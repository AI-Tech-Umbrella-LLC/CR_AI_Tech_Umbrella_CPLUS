/** La hoja de una inversión de `/m/inversiones`. Datos sintéticos. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/tz/timezone-context", () => ({
  useCaptureToday: () => () => "2026-12-28",
}));
vi.mock("@/app/(mobile)/m/(app)/inversiones/inversiones-forms", () => ({ DividendForm: "form" }));
vi.mock("@/app/(mobile)/m/components/m-scrub-chart", () => ({ MScrubChart: "grafico" }));
vi.mock("@/app/(mobile)/m/components/form-kit", () => ({
  BottomSheet: "hoja",
  ConfirmDialog: "confirmar",
  DateField: "fecha",
  MoneyField: "monto",
  SheetSelect: "lista",
  useToast: () => ({ show: () => {} }),
}));
const acciones = vi.hoisted(() => ({
  listHoldingPurchasesAction: vi.fn(async () => []),
  listDividendsAction: vi.fn(async () => []),
  listHoldingValuationsAction: vi.fn(async () => [
    { id: "v1", asOf: "2026-10-01", value: 900, currency: "USD" },
    { id: "v2", asOf: "2026-11-01", value: 950, currency: "USD" },
  ]),
  listRentalPaymentsAction: vi.fn(async () => []),
  getPlanPaidUntilAction: vi.fn(async () => null),
  listInvestmentAlertsAction: vi.fn(async () => []),
  getHoldingHistoryAction: vi.fn(async () => [
    { date: "2026-12-01", value: 250_000_000 },
    { date: "2026-12-02", value: 100_000 },
  ]),
}));
vi.mock("@/modules/wealth/api/actions", () => acciones);

import { HoldingDetailSheet } from "@/app/(mobile)/m/(app)/inversiones/holding-detail";
import { buscar, dibujar, reiniciar } from "../stubs/ganchos";

const posicion = (assetType: string, mas: object = {}) => ({
  id: "h1",
  symbol: "AAA",
  label: "Inversión de prueba",
  assetType,
  quantity: 10,
  averageCost: 90,
  currency: "USD",
  purchaseDate: "2026-10-01",
  returnPct: 0.1,
  currentPrice: 99,
  ...mas,
});
const pintar = (h: object) =>
  dibujar(HoldingDetailSheet, {
    holding: h as never,
    raw: h as never,
    currency: "USD",
    contribution: null,
    onClose: () => {},
    onEdit: () => {},
    onSell: () => {},
    onDelete: () => {},
  });
/** Abre la hoja y espera sus lecturas. */
async function abrir(h: object) {
  pintar(h);
  await new Promise((r) => setTimeout(r));
  return pintar(h);
}

beforeEach(() => {
  reiniciar();
  vi.clearAllMocks();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ price: 99, currency: "USD" }) })),
  );
});

describe("el gráfico", () => {
  it.each(["etf", "accion", "cripto"])("una posición en %s no dibuja ninguno", async (tipo) => {
    // Lo que hay guardado es de toda la cartera: no es la evolución de esta posición.
    const hoja = await abrir(posicion(tipo));
    expect(buscar(hoja, (n) => n.type === "grafico")).toEqual([]);
    expect(acciones.getHoldingHistoryAction).not.toHaveBeenCalled();
  });

  it("un plan conserva el suyo: son los valores de su estado de cuenta", async () => {
    const hoja = await abrir(posicion("fondo", { category: "plan_inversion" }));
    const [grafico] = buscar(hoja, (n) => n.type === "grafico");
    expect((grafico!.props.points as { value: number }[]).map((p) => p.value)).toEqual([900, 950]);
  });
});
