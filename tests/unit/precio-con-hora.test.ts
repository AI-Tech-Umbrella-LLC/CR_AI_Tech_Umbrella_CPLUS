/**
 * La hora del precio en Inversiones: cuándo se dice, en qué zona y que llega hasta la posición. Los
 * precios y las posiciones son sintéticos.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
const h = vi.hoisted(() => ({
  posiciones: [] as Record<string, unknown>[],
  filas: [] as Record<string, unknown>[],
  tz: "America/Costa_Rica" as string | null,
}));
vi.mock("@/lib/auth/auth-context", () => {
  const q = {
    select: () => q,
    in: () => q,
    then: (r: (v: unknown) => unknown) => r({ data: h.filas }),
  };
  return { resolveAuth: async () => ({ db: { from: () => q }, userId: "u1" }) };
});
vi.mock("@/lib/time/user-time", () => ({ knownUserTz: async () => h.tz }));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({ USD: 1, CRC: 500 }) }));
vi.mock("@/modules/financial-base", () => ({ getPrimaryCurrency: async () => "USD" }));
vi.mock("@/modules/wealth/services/holdings-service", () => ({
  listHoldings: async () => h.posiciones,
}));
vi.mock("@/modules/wealth/services/dividend-service", () => ({ listDividends: async () => [] }));
vi.mock("@/modules/wealth/services/wealth-service", () => ({
  getWealthSummary: async () => ({ readiness: { score: 50, checklist: [] } }),
}));

import { precioConHora, precioReciente } from "@/modules/wealth/engine/precio-con-hora";
import { getPortfolioReport } from "@/modules/wealth/services/portfolio-service";

const t = (iso: string) => Date.parse(iso);
/** «Precio del 26 dic, 14:05» con los espacios duros que lleva la fecha. */
const dice = (cuando: string) => `Precio del ${cuando.replaceAll(" ", "\u00a0")}`;
// Sábado 26 de diciembre de 2026, 14:20 en Costa Rica. El viernes 25 cuenta como sesión (sin
// calendario de feriados): el último cierre es el 25 a las 21:00 UTC.
const AHORA = "2026-12-26T20:20:00Z";

describe("precioReciente", () => {
  it.each([
    ["cripto de 90 min", "crypto", "2026-12-26T18:50:00Z", true],
    ["cripto de 91 min", "crypto", "2026-12-26T18:49:00Z", false],
    [
      "acción posterior al último cierre, aunque pasó un día",
      "stock",
      "2026-12-25T21:17:00Z",
      true,
    ],
    ["ETF de 90 min antes del cierre", "etf", "2026-12-25T19:30:00Z", true],
    ["ETF de 91 min antes del cierre", "etf", "2026-12-25T19:29:00Z", false],
  ] as const)("%s → %s", (_n, tipo, hora, esperado) => {
    expect(precioReciente(tipo, hora, t(AHORA))).toBe(esperado);
  });
});

describe("precioReciente alrededor del cierre (16:00 en Nueva York, 21:00 UTC)", () => {
  // Recién cerrado, el último precio es de minutos antes: no falló nada y no se dice la hora.
  it.each(["stock", "etf"] as const)("%s de las 15:55, visto a las 16:10", (tipo) => {
    expect(precioReciente(tipo, "2026-12-23T20:55:00Z", t("2026-12-23T21:10:00Z"))).toBe(true);
  });

  it("el cierre de ayer deja de ser reciente cuando cierra hoy", () => {
    const ayer = "2026-12-22T21:17:00Z";
    expect(precioReciente("stock", ayer, t("2026-12-23T20:59:00Z"))).toBe(true);
    expect(precioReciente("stock", ayer, t("2026-12-23T21:10:00Z"))).toBe(false);
  });
});

describe("precioConHora", () => {
  it("fecha corta y hora de 24 h, en la zona de la persona", () => {
    expect(precioConHora("2026-12-26T20:05:00Z", "America/Costa_Rica")).toBe(dice("26 dic, 14:05"));
  });

  it("el día también es el de la persona, no el de UTC", () => {
    expect(precioConHora("2026-12-27T03:07:00Z", "America/Costa_Rica")).toBe(dice("26 dic, 21:07"));
    expect(precioConHora("2026-12-27T06:03:00Z", "America/Costa_Rica")).toBe(dice("27 dic, 00:03"));
  });
});

describe("getPortfolioReport pone la hora solo donde hace falta", () => {
  const posicion = (id: string, symbol: string, assetType: string) => ({
    id,
    symbol,
    assetType,
    currency: "USD",
    quantity: 2,
    averageCost: 10,
    currentValueManual: null,
  });
  const fila = (symbol: string, asset_type: string, fetched_at: string) => ({
    symbol,
    asset_type,
    price: 12,
    currency: "USD",
    fetched_at,
  });
  const leer = async () => {
    const r = await getPortfolioReport();
    return Object.fromEntries(r.analytics.holdingsWithPerformance.map((p) => [p.id, p]));
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: t(AHORA) });
    h.tz = "America/Costa_Rica";
  });
  afterEach(() => vi.useRealTimers());

  it("con precios recientes la posición sale igual que siempre, sin el campo", async () => {
    h.posiciones = [posicion("a", "AAA", "accion"), posicion("b", "BBB", "cripto")];
    h.filas = [
      fila("AAA", "stock", "2026-12-25T21:17:00Z"),
      fila("BBB", "crypto", "2026-12-26T20:15:00Z"),
    ];
    const r = await leer();
    expect(r.a).not.toHaveProperty("precioConHora");
    expect(r.b).not.toHaveProperty("precioConHora");
  });

  it("con un precio viejo lleva la hora y conserva su valor", async () => {
    h.posiciones = [posicion("a", "AAA", "etf"), posicion("b", "BBB", "cripto")];
    h.filas = [
      fila("AAA", "etf", "2026-12-24T20:17:00Z"),
      fila("BBB", "crypto", "2026-12-26T20:15:00Z"),
    ];
    const r = await leer();
    expect(r.a).toMatchObject({
      precioConHora: dice("24 dic, 14:17"),
      priceUnavailable: false,
      currentValue: 24,
    });
    expect(r.b).not.toHaveProperty("precioConHora");
  });

  it("sin precio guardado: «no disponible», sin hora", async () => {
    h.posiciones = [posicion("a", "AAA", "accion")];
    h.filas = [];
    const r = await leer();
    expect(r.a!.priceUnavailable).toBe(true);
    expect(r.a).not.toHaveProperty("precioConHora");
  });

  it("la hora es la de su tipo: la fila del mismo símbolo como ETF no cuenta para la acción", async () => {
    h.posiciones = [posicion("a", "AAA", "accion")];
    h.filas = [
      fila("AAA", "etf", "2026-12-20T20:17:00Z"),
      fila("AAA", "stock", "2026-12-25T21:17:00Z"),
    ];
    expect((await leer()).a).not.toHaveProperty("precioConHora");
  });

  it("sin zona guardada usa la de Costa Rica, no UTC", async () => {
    h.tz = null;
    h.posiciones = [posicion("a", "AAA", "cripto")];
    h.filas = [fila("AAA", "crypto", "2026-12-26T18:00:00Z")];
    expect((await leer()).a!.precioConHora).toBe(dice("26 dic, 12:00"));
  });
});
