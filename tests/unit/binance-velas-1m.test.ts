/**
 * binanceVelas1m: velas de 1 minuto para el barrido de alertas de precio cripto. Con fetch
 * mockeado: parsea [openTime, open, high, low, close, ...], descarta las inválidas, prueba el par
 * siguiente cuando uno no existe (400) y no insiste con otro par ante un 451 (bloqueo por región).
 */
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ COINGECKO_API_KEY: "", COINGECKO_API_PLAN: "demo" }),
}));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

import { binanceVelas1m, BINANCE_API } from "@/lib/market-data/providers";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const MIN = 60_000;
const START = 1_765_700_000_000;

afterEach(() => {
  vi.unstubAllGlobals();
  log.info.mockClear();
});

describe("binanceVelas1m", () => {
  it("parsea las velas (high/low/close como string) y descarta las inválidas", async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      json(200, [
        [START, "100", "105.5", "99.5", "104", "12", START + MIN - 1],
        [START + MIN, "104", "110", "103", "108.25", "9", START + 2 * MIN - 1],
        [START + 2 * MIN, "108", "abc", "107", "108", "3"], // high inválido
        ["no-es-numero", "1", "2", "1", "1", "1"], // openTime inválido
        "basura",
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    const velas = await binanceVelas1m("btc", START);

    expect(velas).toEqual([
      { openTime: START, high: 105.5, low: 99.5, close: 104 },
      { openTime: START + MIN, high: 110, low: 103, close: 108.25 },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toBe(
      `${BINANCE_API}/api/v3/klines?symbol=BTCUSDT&interval=1m&startTime=${START}&limit=60`,
    );
    expect(log.info).toHaveBeenCalledWith("binance.call", {
      endpoint: "klines1m",
      pair: "BTCUSDT",
      status: 200,
      ms: expect.any(Number),
    });
  });

  it("si USDT devuelve 400 (par inexistente) prueba USDC", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("symbol=XYZUSDT")
        ? json(400, { code: -1121, msg: "Invalid symbol." })
        : json(200, [[START, "1", "2", "0.5", "1.5", "7"]]),
    );
    vi.stubGlobal("fetch", fetchMock);

    const velas = await binanceVelas1m("XYZ", START);

    expect(velas).toEqual([{ openTime: START, high: 2, low: 0.5, close: 1.5 }]);
    expect(fetchMock.mock.calls.map((c) => String(c[0]).match(/symbol=(\w+)/)?.[1])).toEqual([
      "XYZUSDT",
      "XYZUSDC",
    ]);
  });

  it("ante 451 corta: no prueba otros pares y devuelve []", async () => {
    const fetchMock = vi.fn(async (_url: string) => json(451, { msg: "restricted location" }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await binanceVelas1m("BTC", START)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sin velas en ningún par → []", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(400, { msg: "Invalid symbol." })),
    );
    expect(await binanceVelas1m("NADA", START)).toEqual([]);
  });
});
