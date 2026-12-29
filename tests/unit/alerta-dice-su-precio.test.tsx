/** Una alerta de precio se lee con los decimales con que se guardó, en la web y en `/m`. Datos sintéticos. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => () => {} }));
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
const h = vi.hoisted(() => ({ alertas: [] as object[], crear: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/modules/wealth/api/actions", () => ({
  listInvestmentAlertsAction: async () => h.alertas,
  getHoldingDetailAction: async () => ({
    alertas: h.alertas,
    compras: [],
    dividendos: [],
    valuaciones: [],
    alDiaHasta: null,
    rentas: [],
  }),
  createInvestmentAlertAction: h.crear,
}));

import { HoldingDetailSheet } from "@/app/(mobile)/m/(app)/inversiones/holding-detail";
import { AlertManager } from "@/modules/wealth/components/alert-manager";
import { buscar, dibujar, reiniciar } from "../stubs/ganchos";

const inversion = {
  id: "h1",
  symbol: "AAA",
  label: "Inversión de prueba",
  assetType: "etf",
  quantity: 10,
  averageCost: 50,
  currency: "USD",
  purchaseDate: null,
  returnPct: 0,
  currentPrice: 50,
};
const nada = () => {};

/** Cada formulario: cómo se dibuja y cómo se escribe el precio objetivo. */
const formularios = {
  web: {
    pintar: () =>
      dibujar(AlertManager, { holding: { ...inversion, name: "Inversión de prueba" } as never }),
    escribir: (arbol: unknown, precio: number) => {
      const [campo] = buscar(arbol, (n) => n.type === "input" && n.props.type === "number");
      (campo!.props.onChange as (e: object) => void)({ target: { value: String(precio) } });
    },
  },
  "/m": {
    pintar: () =>
      dibujar(HoldingDetailSheet, {
        holding: inversion as never,
        raw: inversion as never,
        currency: "USD",
        tasas: { USD: 1 },
        contribution: null,
        onClose: nada,
        onEdit: nada,
        onSell: nada,
        onDelete: nada,
      }),
    escribir: (arbol: unknown, precio: number) => {
      const [campo] = buscar(arbol, (n) => n.props.name === "alertTarget");
      (campo!.props.onChange as (v: number) => void)(precio);
    },
  },
};

/** El texto que se lee, en orden. */
const texto = (n: unknown): string =>
  Array.isArray(n)
    ? n.map(texto).join("")
    : typeof n === "string" || typeof n === "number"
      ? String(n)
      : n && typeof n === "object" && "props" in n
        ? texto((n as { props: { children?: unknown } }).props.children)
        : "";

beforeEach(() => {
  reiniciar();
  h.alertas = [];
  h.crear.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ price: 52.25, currency: "USD" }) })),
  );
});

describe.each(Object.entries(formularios))("alertas de precio · %s", (_, { pintar, escribir }) => {
  const abrir = async () => {
    pintar();
    await new Promise((r) => setTimeout(r));
    return pintar();
  };

  it("el precio actual y el objetivo no se redondean", async () => {
    escribir(await abrir(), 60.5);
    const leido = texto(pintar());
    expect(leido).toContain("Precio actual: $52,25.");
    expect(leido).toContain("Te avisaremos cuando AAA llegue a $60,50.");
  });

  it("una alerta guardada dice su precio", async () => {
    const alerta = { kind: "price", currency: "USD", active: true };
    h.alertas = [
      { ...alerta, id: "a1", direction: "above", targetPrice: 60.5 },
      { ...alerta, id: "a2", direction: "below", targetPrice: 0.1495 },
    ];
    const leido = texto(await abrir());
    expect(leido).toContain("Sube a $60,50");
    expect(leido).toContain("Baja a $0,1495");
  });
});
