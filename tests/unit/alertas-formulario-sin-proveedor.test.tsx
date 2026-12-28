/**
 * El formulario de alertas de precio con los proveedores caídos, en la web y en `/m`. El servidor no
 * crea una alerta con solo un precio guardado (`asOf`), así que el formulario no lo muestra como
 * actual ni ofrece crearla: dice lo mismo que diría el servidor y deja reintentar. Datos sintéticos.
 *
 * Sin jsdom: la primera pasada corre de verdad el efecto que lee el precio (con `fetch` simulado) y
 * la segunda dibuja el estado que dejó.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  estado: "na" as string,
  correrEfecto: false,
  objetivo: 105 as number | undefined,
}));

vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  return {
    ...real,
    useState: (inicial: unknown) => {
      if (inicial === "na") return [h.estado, (v: string) => void (h.estado = v)];
      // El campo del objetivo: texto en la web, número en `/m`.
      if (inicial === "") return [h.objetivo === undefined ? "" : String(h.objetivo), () => {}];
      if (inicial === undefined) return [h.objetivo, () => {}];
      return [real.useState(inicial)[0], () => {}];
    },
    useEffect: (efecto: () => void) => {
      if (h.correrEfecto && efecto.toString().includes("/api/market-price")) efecto();
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/modules/wealth/api/actions", () => ({}));
vi.mock("@/components/ui/toast", () => ({ useToast: () => () => {} }));
vi.mock("@/app/(mobile)/m/(app)/inversiones/inversiones-forms", () => ({
  DividendForm: () => null,
}));
vi.mock("@/app/(mobile)/m/components/m-scrub-chart", () => ({ MScrubChart: () => null }));
vi.mock("@/app/(mobile)/m/components/form-kit", () => ({
  BottomSheet: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ConfirmDialog: () => null,
  DateField: () => null,
  MoneyField: () => null,
  SheetSelect: () => null,
  useToast: () => ({ show: () => {} }),
}));

import { HoldingDetailSheet } from "@/app/(mobile)/m/(app)/inversiones/holding-detail";
import { AlertManager } from "@/modules/wealth/components/alert-manager";
import { SIN_PRECIO_EN_VIVO } from "@/modules/wealth/engine/price-alerts";

const inversion = {
  id: "h1",
  symbol: "AAA",
  assetType: "accion",
  quantity: 2,
  averageCost: 90,
  currency: "USD",
  label: "Inversión de prueba",
  purchaseDate: null,
  returnPct: 0,
  currentPrice: 100,
};

const formularios: Record<string, () => ReactNode> = {
  web: () => (
    <AlertManager
      holding={{ ...inversion, purchaseDate: null, name: "Inversión de prueba" }}
      compact
    />
  ),
  "/m": () => (
    <HoldingDetailSheet
      holding={inversion as never}
      raw={inversion as never}
      currency="USD"
      tasas={{ USD: 1 }}
      contribution={null}
      onClose={() => {}}
      onEdit={() => {}}
      onSell={() => {}}
      onDelete={() => {}}
    />
  ),
};

/** Botón del formulario de alertas: su texto y si está apagado (con `aria-disabled`: conserva el foco). */
function boton(html: string): { texto: string; apagado: boolean } {
  const m = html.match(/<button([^>]*)>(Crear alerta|Reintentar)<\/button>/);
  if (!m) throw new Error("no está el botón del formulario");
  return { texto: m[2]!, apagado: /\saria-disabled="true"/.test(m[1]!) };
}

/** Lee el precio con esta respuesta y devuelve cómo queda dibujado el formulario. */
async function conRespuesta(form: () => ReactNode, res: Partial<Response>): Promise<string> {
  const fetchFalso = vi.fn(async () => res as Response);
  vi.stubGlobal("fetch", fetchFalso);
  h.correrEfecto = true;
  renderToStaticMarkup(form());
  h.correrEfecto = false;
  await vi.waitFor(() => expect(h.estado).not.toBe("loading"));
  expect(fetchFalso).toHaveBeenCalledOnce();
  return renderToStaticMarkup(form());
}
const json = (cuerpo: unknown): Partial<Response> => ({ ok: true, json: async () => cuerpo });

beforeEach(() => {
  h.estado = "na";
  h.correrEfecto = false;
  h.objetivo = 105;
});
afterEach(() => vi.unstubAllGlobals());

describe.each(Object.entries(formularios))("formulario de alertas · %s", (_, form) => {
  it.each([
    [
      "solo el precio guardado",
      json({ price: 100, currency: "USD", cached: true, asOf: "2026-12-18T21:17:00Z" }),
    ],
    ["ningún precio", { ok: false } as Partial<Response>],
  ])("con %s dice que no se pudo leer y no ofrece crearla", async (_caso, res) => {
    const html = await conRespuesta(form, res);
    expect(html).toContain(SIN_PRECIO_EN_VIVO);
    expect(html).not.toContain("Precio actual");
    expect(html).not.toContain("Te avisaremos cuando");
    expect(html).not.toContain("Crear alerta");
    expect(boton(html)).toEqual({ texto: "Reintentar", apagado: false });
  });

  it("se puede reintentar aunque todavía no haya objetivo", async () => {
    h.objetivo = undefined;
    const html = await conRespuesta(form, { ok: false });
    expect(boton(html)).toEqual({ texto: "Reintentar", apagado: false });
  });

  it("con el precio en vivo se crea como siempre", async () => {
    const html = await conRespuesta(form, json({ price: 100, currency: "USD", cached: true }));
    expect(html).not.toContain(SIN_PRECIO_EN_VIVO);
    expect(html).toContain("Te avisaremos cuando AAA llegue a");
    expect(boton(html)).toEqual({ texto: "Crear alerta", apagado: false });
  });

  it("mientras lee el precio no se crea: un doble toque en «Reintentar» no crea la alerta", () => {
    h.estado = "loading";
    expect(boton(renderToStaticMarkup(form()))).toEqual({ texto: "Crear alerta", apagado: true });
  });
});
