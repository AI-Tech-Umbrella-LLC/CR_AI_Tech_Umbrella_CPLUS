/**
 * La tabla de inversiones de la web (`/patrimonio`) y su detalle dicen los mismos números que la hoja
 * de la misma posición en `/m/inversiones`. La cuenta está en colones, a ₡500 por dólar. Datos
 * sintéticos.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("next/dynamic", () => ({ default: () => "diferido" }));
vi.mock("nuqs", () => ({
  parseAsStringLiteral: () => ({ withDefault: () => ({ withOptions: () => null }) }),
  useQueryState: () => ["portafolio", () => {}],
}));
vi.mock("@/components/charts/lazy", () => ({ DonutChart: "dona", PerformanceChart: "linea" }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => () => {} }));
vi.mock("@/components/tz/timezone-context", () => ({ useCaptureToday: () => () => "2026-12-30" }));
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
const h = vi.hoisted(() => ({
  compras: [] as object[],
  pagos: [] as object[],
  valuaciones: [] as object[],
  registrar: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/modules/wealth/api/actions", () => {
  const vacia = async () => [];
  return {
    getHoldingDetailAction: async () => ({
      alertas: [],
      compras: h.compras,
      dividendos: h.pagos,
      valuaciones: [],
      alDiaHasta: null,
      rentas: [],
    }),
    listHoldingPurchasesAction: async () => h.compras,
    listDividendsAction: async () => h.pagos,
    addDividendAction: h.registrar,
    listRentalPaymentsAction: vacia,
    listHoldingValuationsAction: async () => h.valuaciones,
    getPlanPaidUntilAction: async () => null,
    listLinkableDebtsAction: vacia,
  };
});

import { HoldingDetailSheet } from "@/app/(mobile)/m/(app)/inversiones/holding-detail";
import { convertCurrency } from "@/lib/fx";
import { HoldingDetailModal } from "@/modules/wealth/components/holding-detail-modal";
import { InvRow, PortfolioView } from "@/modules/wealth/components/portfolio-view";
import { computePortfolioAnalytics } from "@/modules/wealth/engine/portfolio-engine";
import { normalizeHoldings } from "@/modules/wealth/services/portfolio-service";
import { comoNativo, type Holding } from "@/modules/wealth/types";
import { buscar, dibujar, reiniciar } from "../stubs/ganchos";

const TASAS = { USD: 1, CRC: 500 };
const base: Holding = {
  id: "p1",
  symbol: "AAA",
  assetType: "etf",
  quantity: 10,
  averageCost: 25,
  currency: "USD",
  label: "Posición de prueba",
};

/** El texto que se lee, en orden, con los espacios de más quitados. */
const texto = (n: unknown): string => {
  const crudo = (x: unknown): string =>
    Array.isArray(x)
      ? x.map(crudo).join("")
      : typeof x === "string" || typeof x === "number"
        ? String(x)
        : x && typeof x === "object" && "props" in x
          ? crudo((x as { props: { children?: unknown } }).props.children)
          : "";
  return crudo(n).replace(/\s+/g, " ").trim();
};
const espera = () => new Promise((r) => setTimeout(r));

/** Lo que dicen la fila y el detalle de la web, y la hoja del teléfono, de UNA posición. */
async function leer(posicion: Partial<Holding>, precioUSD: number | null) {
  reiniciar();
  const raw = comoNativo({ ...base, ...posicion });
  const precios: Record<string, number> =
    precioUSD === null ? {} : { [raw.symbol]: convertCurrency(precioUSD, "USD", "CRC", TASAS) };
  const { holdingsWithPerformance } = computePortfolioAnalytics(
    normalizeHoldings([raw], "CRC", TASAS),
    precios,
  );
  const perf = holdingsWithPerformance[0]!;

  const pintarFila = () =>
    dibujar(InvRow, { h: perf, raw, currency: "CRC", rates: TASAS, period: "all" as const });
  const fila = pintarFila();
  const abrir = (opcion: string) => {
    buscar(fila, (n) => n.props.className === "kebab").forEach((b) =>
      (b.props.onClick as () => void)(),
    );
    const [boton] = buscar(
      pintarFila(),
      (n) => n.type === "button" && texto(n.props.children) === opcion,
    );
    (boton!.props.onClick as () => void)();
    return pintarFila();
  };
  const celda = (clase: string) => {
    const [c] = buscar(fila, (n) => n.props.className === clase);
    return c ? texto(c) : null;
  };
  const rendimiento = buscar(fila, (n) => /^inv-amt (pos|neg|muted)$/.test(`${n.props.className}`));
  const ganancia = buscar(fila, (n) => /^cell-sub (pos|neg)$/.test(`${n.props.className}`));
  const enFila = {
    invertido: celda("inv-amt"),
    valor: celda("inv-amt c-valor"),
    aporte: celda("inv-amt c-aporte"),
    rendimiento: rendimiento[0] ? texto(rendimiento[0]) : null,
    ganancia: ganancia[0] ? texto(ganancia[0]) : null,
  };

  const textoDeLaFila = texto(fila);

  // «Ver dashboard», con lo que de verdad le pasa la fila.
  const [modal] = buscar(abrir("Ver dashboard"), (n) => n.type === HoldingDetailModal);
  const [valoracion] = buscar(
    abrir("Valoración de la inversión"),
    (n) => typeof n.type === "function" && n.type.name === "ValuationModal",
  );
  reiniciar();
  const pintarModal = () => dibujar(HoldingDetailModal, modal!.props as never);
  pintarModal();
  await espera();
  const detalle = pintarModal();
  const metrica = (rotulo: string) =>
    buscar(detalle, (n) => n.props.label === rotulo)[0]?.props.value ?? null;

  reiniciar();
  const pintarValoracion = () => dibujar(valoracion!.type as never, valoracion!.props as never);
  pintarValoracion();
  await espera();
  const textoDeLaValoracion = texto(pintarValoracion());

  reiniciar();
  const nada = () => {};
  const pintarHoja = () =>
    dibujar(HoldingDetailSheet, {
      holding: perf,
      raw,
      currency: "CRC",
      tasas: TASAS,
      contribution: null,
      onClose: nada,
      onEdit: nada,
      onSell: nada,
      onDelete: nada,
    });
  pintarHoja();
  await espera();
  return {
    fila: enFila,
    textoDeLaFila,
    detalle: {
      valor: metrica("Valor actual"),
      ganancia: metrica("Ganancia / pérdida"),
      rendimiento: metrica("ROI"),
      costo: metrica("Costo promedio"),
      precio: metrica("Precio actual"),
    },
    textoDelDetalle: texto(detalle),
    arbolDelDetalle: detalle,
    textoDeLaValoracion,
    telefono: texto(pintarHoja()),
  };
}

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => {
  reiniciar();
  h.compras = [];
  h.pagos = [];
  h.valuaciones = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: false })),
  );
});

describe("la web dice lo mismo que el teléfono", () => {
  it.each<[string, Partial<Holding>, number | null, Record<string, string>]>([
    [
      "cotizada en dólares",
      {},
      28.1,
      {
        invertido: "$250",
        valor: "$281",
        ganancia: "+$31",
        rendimiento: "+12.4%",
        costo: "$25,00",
        precio: "$28,10",
      },
    ],
    [
      "cotizada registrada en colones",
      { averageCost: 12_500, currency: "CRC" },
      28.1,
      {
        invertido: "$250",
        valor: "$281",
        ganancia: "+$31",
        rendimiento: "+12.4%",
        costo: "$25,00",
        precio: "$28,10",
      },
    ],
    [
      "con costo cero",
      { averageCost: 0 },
      28.1,
      {
        invertido: "$0",
        valor: "$281",
        ganancia: "+$281",
        rendimiento: "0.0%",
        costo: "$0,00",
        precio: "$28,10",
      },
    ],
    [
      "cripto de menos de un centavo",
      { assetType: "cripto", quantity: 100_000, averageCost: 0.005 },
      0.0046,
      {
        invertido: "$500",
        valor: "$460",
        ganancia: "−$40",
        rendimiento: "−8.0%",
        costo: "$0,005",
        precio: "$0,0046",
      },
    ],
    [
      "vendida entera, con un valor escrito a mano que le quedó",
      { assetType: "negocio", quantity: 0, averageCost: 1_000, currentValueManual: 900 },
      null,
      { invertido: "$0", valor: "$0", ganancia: "+$0", rendimiento: "0.0%" },
    ],
    [
      "manual con su valor",
      { assetType: "negocio", quantity: 1, averageCost: 1_000, currentValueManual: 1_250 },
      null,
      {
        invertido: "$1.000",
        valor: "$1.250",
        ganancia: "+$250",
        rendimiento: "+25.0%",
        costo: "$1.000",
      },
    ],
    [
      "manual con su valor y costo cero",
      { assetType: "negocio", quantity: 1, averageCost: 0, currentValueManual: 1_250 },
      null,
      { invertido: "$0", valor: "$1.250", ganancia: "+$1.250", rendimiento: "0.0%" },
    ],
  ])("%s", async (_caso, posicion, precio, dice) => {
    const { fila, detalle, telefono } = await leer(posicion, precio);
    const { invertido, valor, ganancia, rendimiento } = dice;
    expect(fila).toMatchObject({ invertido, valor, ganancia, rendimiento });
    expect(detalle).toMatchObject({ valor, ganancia, rendimiento });
    if (dice.costo) expect(detalle.costo).toBe(dice.costo);
    expect(detalle.precio).toBe(dice.precio ?? null);
    expect(telefono).toContain(`${valor}Invertido ${invertido} · ${ganancia}`);
    expect(telefono).toContain(rendimiento);
  });

  it("cotizada sin precio: ni valor, ni ganancia, ni rendimiento inventados", async () => {
    const { fila, detalle, telefono } = await leer({}, null);
    expect(fila).toMatchObject({
      invertido: "$250",
      valor: "—",
      ganancia: null,
      rendimiento: null,
    });
    expect(detalle).toMatchObject({ valor: "—", ganancia: "—", rendimiento: "—", precio: null });
    expect(telefono).toContain("Precio no disponibleInvertido $250");
  });

  it("el aporte mensual de una cotizada registrada en colones va en dólares, como su fila", async () => {
    const enColones = { averageCost: 12_500, currency: "CRC", isRecurring: true };
    const { fila } = await leer({ ...enColones, monthlyContribution: 50_000 }, 28.1);
    expect(fila.aporte).toBe("$100/mes");
  });

  it("las compras y lo cobrado, en el detalle", async () => {
    h.compras = [
      { id: "c1", occurredOn: "2026-11-02", amount: 100, quantity: 4, currency: "USD" },
      { id: "c2", occurredOn: "2026-12-02", amount: 150, quantity: 6, currency: "USD" },
    ];
    h.pagos = [
      { id: "d1", paymentDate: "2026-11-15", amount: 10, currency: "USD" },
      { id: "d2", paymentDate: "2026-12-15", amount: 5_000, currency: "CRC" },
    ];
    const { textoDelDetalle, telefono } = await leer({}, 28.1);
    expect(textoDelDetalle).toContain("Precio promedio acumulado: $25,00");
    expect(textoDelDetalle).toContain("@ $25,00prom. $25,00");
    expect(textoDelDetalle).toContain("Total recibido: $20");
    expect(telefono).toContain("Precio promedio $25,00");
    expect(telefono).toContain("Dividendos cobrados$20");
  });
});

it("un dividendo por rendimiento se calcula y se guarda en la moneda registrada", async () => {
  // Vale US$281, que son ₡140.500: el 4 % anual son ₡5.620, y se registra en colones.
  const { arbolDelDetalle } = await leer({ averageCost: 12_500, currency: "CRC" }, 28.1);
  const [formulario] = buscar(arbolDelDetalle, (n) => "onAdded" in n.props);
  reiniciar();
  const pintar = () => dibujar(formulario!.type as never, formulario!.props as never);
  const boton = (rotulo: string) =>
    buscar(pintar(), (n) => n.type === "button" && texto(n.props.children) === rotulo)[0]!.props;
  (boton("Por rendimiento (%)").onClick as () => void)();
  const [porcentaje] = buscar(pintar(), (n) => n.props.placeholder === "2.5");
  (porcentaje!.props.onChange as (e: object) => void)({ target: { value: "4" } });
  expect(texto(pintar())).toContain("Monto por pago: ₡5.620");
  const guardar = buscar(
    pintar(),
    (n) => n.type === "button" && /^Registrar|^Agregar|^Guardar/.test(texto(n.props.children)),
  );
  await (guardar[0]!.props.onClick as () => Promise<void>)();
  expect(h.registrar).toHaveBeenCalledWith(
    expect.objectContaining({ amount: 5_620, currency: "CRC" }),
  );
});

it("una posición vendida entera lo dice en la fila y en el detalle; una por completar, no", async () => {
  const vendida = await leer({ quantity: 0 }, 28.1);
  expect(vendida.textoDeLaFila).toContain("Vendida entera");
  expect(vendida.textoDelDetalle).toContain("Vendida entera");
  // Cero unidades porque le falta el detalle: su valor es real.
  const porCompletar = await leer({ quantity: 0, needsDetail: true }, 28.1);
  expect(porCompletar.textoDeLaFila).toContain("Crecimiento patrimonial");
  expect(porCompletar.textoDeLaFila + porCompletar.textoDelDetalle).not.toContain("Vendida");
});

describe("el historial es el de la posición, nunca el de la cartera", () => {
  const serie = (arbol: unknown) => buscar(arbol, (n) => n.type === "linea")[0]!.props.data;

  it("sin valores propios no dibuja nada ni lista valoraciones ajenas", async () => {
    const { arbolDelDetalle, textoDelDetalle, textoDeLaValoracion } = await leer({}, 28.1);
    expect(serie(arbolDelDetalle)).toEqual([]); // el gráfico dice que no hay historial suficiente
    expect(textoDelDetalle).not.toContain("Serie sintética");
    expect(textoDeLaValoracion).toContain("Aún no hay valoraciones registradas.");
    expect(textoDeLaValoracion).not.toContain("250.000.000");
  });

  it("un plan dibuja y lista los valores de su estado de cuenta", async () => {
    h.valuaciones = [
      { id: "v1", asOf: "2026-10-01", value: 900, currency: "USD" },
      { id: "v2", asOf: "2026-11-01", value: 950, currency: "USD" },
    ];
    const plan = { assetType: "fondo", category: "plan_inversion", quantity: 1 } as const;
    const { arbolDelDetalle, textoDeLaValoracion } = await leer(
      { ...plan, averageCost: 800 },
      null,
    );
    expect(serie(arbolDelDetalle)).toEqual([
      { date: "2026-10-01", value: 900 },
      { date: "2026-11-01", value: 950 },
    ]);
    expect(textoDeLaValoracion).toContain("1 Nov 2026$9501 Oct 2026$900");
  });
});

it("las dos donas van en la moneda en que se muestran, no en la principal", () => {
  vi.stubGlobal("window", { location: { hash: "" }, addEventListener: () => {} });
  // Principal en colones y la cuenta mirando en dólares: ₡100.000 son US$200.
  const raw = comoNativo({ ...base, category: "etf_crecimiento", nature: "growth" });
  const analytics = computePortfolioAnalytics(normalizeHoldings([raw], "CRC", TASAS), {
    AAA: 10_000,
  });
  const [panel] = buscar(
    dibujar(PortfolioView, {
      report: { analytics, holdings: [raw], currency: "CRC" },
      snapshots: [],
      dividends: [],
      summary: {},
      investmentRate: 0,
      displayCurrency: "USD",
      rates: TASAS,
      openContributions: [],
    } as never),
    (n) => typeof n.type === "function" && "report" in n.props,
  );
  reiniciar();
  const donas = buscar(
    dibujar(panel!.type as never, panel!.props as never),
    (n) => "slices" in n.props,
  );
  expect(donas.map((d) => d.props.currency)).toEqual(["USD", "USD"]);
  for (const dona of donas) {
    const valores = (dona.props.slices as { value: number }[]).map((x) => x.value);
    expect(valores.filter((v) => v > 0)).toEqual([200]);
  }
});
