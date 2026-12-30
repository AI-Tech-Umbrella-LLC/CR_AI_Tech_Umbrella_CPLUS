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
  createInvestmentAlertAction: vi.fn(async () => ({ ok: true })),
  listInvestmentAlertsAction: vi.fn(async () => []),
  getHoldingDetailAction: vi.fn(async () => ({
    alertas: [],
    compras: [],
    dividendos: [],
    valuaciones: [
      { id: "v1", asOf: "2026-10-01", value: 900, currency: "USD" },
      { id: "v2", asOf: "2026-11-01", value: 950, currency: "USD" },
    ],
    alDiaHasta: null,
    rentas: [],
  })),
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
const pintar = (h: object, crudo: object = h) =>
  dibujar(HoldingDetailSheet, {
    holding: h as never,
    raw: crudo as never,
    currency: "USD",
    tasas: { USD: 1 },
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
  });

  it("un plan conserva el suyo: son los valores de su estado de cuenta", async () => {
    const hoja = await abrir(posicion("fondo", { category: "plan_inversion" }));
    const [grafico] = buscar(hoja, (n) => n.type === "grafico");
    expect(grafico!.props.points).toMatchObject([
      { fecha: "2026-10-01", value: 900 },
      { fecha: "2026-11-01", value: 950 },
    ]);
  });
});

describe("las lecturas", () => {
  it.each([
    ["etf", {}, { cotizada: true, nota: false, plan: false, renta: false }],
    [
      "fondo",
      { category: "plan_inversion" },
      { cotizada: false, nota: false, plan: true, renta: false },
    ],
    ["inmueble", {}, { cotizada: false, nota: false, plan: false, renta: true }],
    ["nota_estructurada", {}, { cotizada: false, nota: true, plan: false, renta: false }],
  ])("%s: una sola llamada, con lo que esa hoja muestra", async (tipo, mas, pide) => {
    await abrir(posicion(tipo, mas));
    expect(acciones.getHoldingDetailAction.mock.calls).toEqual([["h1", pide]]);
  });

  it("no se repiten cuando solo cambió el precio; sí al abrir otra posición", async () => {
    await abrir(posicion("etf"));
    await abrir(posicion("etf", { returnPct: 0.12, currentPrice: 100.8 }));
    expect(acciones.getHoldingDetailAction).toHaveBeenCalledTimes(1);
    await abrir(posicion("etf", { id: "h2" }));
    expect(acciones.getHoldingDetailAction).toHaveBeenCalledTimes(2);
  });
});

describe("los pagos de un plan a plazo", () => {
  const plan = posicion("fondo", { category: "plan_inversion" });
  const pago = { id: "p1", amount: 25, currency: "USD", paymentDate: "2026-12-15" };
  const eliminar = (hoja: unknown) =>
    buscar(hoja, (n) => n.type === "button" && n.props.children === "Eliminar" && !!n.props.style);

  it("sin pagos la hoja queda como estaba", async () => {
    expect(eliminar(await abrir(plan))).toEqual([]);
  });

  it("el que se acaba de registrar aparece sin cerrar la hoja, con su única lectura", async () => {
    const hoja = await abrir(plan);
    const [registrar] = buscar(
      hoja,
      (n) =>
        n.type === "button" && Array.isArray(n.props.children) && n.props.children[0] === "Registrar ",
    );
    (registrar!.props.onClick as () => void)();
    const [form] = buscar(pintar(plan), (n) => n.type === "form");
    const lectura = await acciones.getHoldingDetailAction();
    acciones.getHoldingDetailAction.mockClear();
    acciones.getHoldingDetailAction.mockResolvedValueOnce({
      ...lectura,
      dividendos: [pago],
    } as never);
    (form!.props.onSuccess as () => void)();
    await new Promise((r) => setTimeout(r));

    const despues = pintar(plan);
    expect(acciones.getHoldingDetailAction).toHaveBeenCalledTimes(1);
    expect(eliminar(despues)).toHaveLength(1);
    expect(JSON.stringify(despues)).toContain("2026-12-15");
  });
});

describe("«Crear alerta»", () => {
  const boton = (hoja: unknown) => {
    const [b] = buscar(hoja, (n) => n.type === "button" && n.props.children === "Crear alerta");
    return b!.props as { "aria-disabled": boolean; disabled: boolean; onClick: () => void };
  };
  it.each(["etf", "accion", "cripto"])("%s: con un precio se habilita y crea", async (tipo) => {
    const h = posicion(tipo);
    let hoja = await abrir(h);
    expect(boton(hoja)["aria-disabled"]).toBe(true);
    boton(hoja).onClick();
    expect(acciones.createInvestmentAlertAction).not.toHaveBeenCalled();

    const [campo] = buscar(hoja, (n) => n.props.name === "alertTarget");
    (campo!.props.onChange as (v: number) => void)(110.5);
    hoja = pintar(h);
    expect(boton(hoja)).toMatchObject({ "aria-disabled": false, disabled: false });
    boton(hoja).onClick();
    expect(acciones.createInvestmentAlertAction.mock.calls).toEqual([
      [
        {
          kind: "price",
          holdingId: "h1",
          symbol: "AAA",
          assetType: tipo,
          targetPrice: 110.5,
          currency: "USD",
        },
      ],
    ]);
  });
});

it("«Registrar renta» propone la renta en la moneda del activo, no la convertida", async () => {
  // El perfil está en colones: `holding` trae la renta convertida y `raw`, la de US$800.
  const crudo = posicion("inmueble", { rentalIncome: 800 });
  const convertido = { ...crudo, rentalIncome: 400_000 };
  const [abrirRenta] = buscar(
    pintar(convertido, crudo),
    (n) => n.type === "button" && n.props.children === "Registrar renta",
  );
  (abrirRenta!.props.onClick as () => void)();
  const [monto] = buscar(pintar(convertido, crudo), (n) => n.props.name === "rentAmount");
  expect(monto!.props).toMatchObject({ value: 800, currency: "USD" });
});
