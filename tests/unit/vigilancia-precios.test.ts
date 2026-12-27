/**
 * Vigilancia de los precios guardados (/api/market-data/salud): abre un incidente una vez, no repite
 * el correo, avisa la recuperación y no da falsas alarmas con el mercado cerrado.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { evaluarSalud } from "@/lib/market-data/vigilancia";

const log = vi.hoisted(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

const env = vi.hoisted(() => ({ OPS_ALERT_EMAIL: undefined as string | undefined }));
vi.mock("@/lib/env", () => ({ getServerEnv: () => env }));

type Correo = { to: string; subject: string; html: string };
const correo = vi.hoisted(() => ({ enviados: [] as unknown[], ok: true }));
vi.mock("@/lib/email/send", () => ({
  sendEmail: async (c: unknown) => {
    if (!correo.ok) return { ok: false, error: "smtp" };
    correo.enviados.push(c);
    return { ok: true };
  },
}));
const enviados = () => correo.enviados as Correo[];

const db = vi.hoisted(() => ({
  holdings: [] as { symbol: string; asset_type: string }[],
  filas: [] as { symbol: string; asset_type: string; fetched_at: string }[],
  error: null as { message: string } | null,
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (tabla: string) => ({
      select: () => ({
        in: () =>
          Promise.resolve(
            tabla === "investment_holdings"
              ? { data: db.holdings }
              : { data: db.error ? null : db.filas, error: db.error },
          ),
        eq: () => ({ eq: () => Promise.resolve({ data: [] }) }),
      }),
    }),
  }),
}));

const MIN = 60_000;
/** Martes 5-ene-2027, 11:00 en Nueva York: mercado abierto hace rato. */
const MARTES = Date.parse("2027-01-05T16:00:00Z");
const DOMINGO = Date.parse("2027-01-03T16:00:00Z");

const fila = (symbol: string, asset_type: string, ahora: number, minutos: number) => ({
  symbol,
  asset_type,
  fetched_at: new Date(ahora - minutos * MIN).toISOString(),
});

function redisFalso() {
  const datos = new Map<string, unknown>();
  const comandos: string[] = [];
  return {
    datos,
    comandos,
    async get<T>(k: string) {
      comandos.push("get");
      // Upstash devuelve una copia (JSON), no la misma referencia.
      return datos.has(k) ? (structuredClone(datos.get(k)) as T) : null;
    },
    async set(k: string, v: unknown, _o?: unknown) {
      comandos.push("set");
      // El candado vence solo: acá cada corrida es de otro momento, así que nunca está tomado.
      if (!k.startsWith("candado:")) datos.set(k, structuredClone(v));
      return "OK";
    },
  };
}

let vigilar: typeof import("@/lib/market-data/vigilancia").vigilarPrecios;
let redis: ReturnType<typeof redisFalso>;
beforeEach(async () => {
  vi.resetModules();
  ({ vigilarPrecios: vigilar } = await import("@/lib/market-data/vigilancia"));
  redis = redisFalso();
  env.OPS_ALERT_EMAIL = "guardia@example.com";
  correo.enviados = [];
  correo.ok = true;
  Object.assign(db, { holdings: [], filas: [], error: null });
  Object.values(log).forEach((f) => f.mockClear());
});
afterEach(() => vi.unstubAllEnvs());

/** Una corrida a los `min` minutos de `base`, con BTC de `edad` minutos. */
async function conBtc(base: number, min: number, edad: number) {
  const ahora = base + min * MIN;
  db.filas = [fila("BTC", "crypto", ahora, edad)];
  return vigilar({ ahora: () => ahora, redis });
}

describe("evaluarSalud", () => {
  const cripto = (symbol: string) => ({ symbol, marketType: "crypto" as const });
  const etf = (symbol: string) => ({ symbol, marketType: "etf" as const });
  const btc = (ahora: number, min = 1) => fila("BTC", "crypto", ahora, min);

  it.each([
    [10, "al-dia"],
    [11, "viejo"],
  ])("BTC con %i minutos → %s", (min, estado) => {
    const s = evaluarSalud({ filas: [btc(DOMINGO, min)], objetivos: [], ahora: DOMINGO });
    expect(s.cripto).toMatchObject({ estado, minutos: min });
  });

  it("BTC sin precio guardado es viejo", () => {
    const s = evaluarSalud({ filas: [], objetivos: [], ahora: DOMINGO });
    expect(s.cripto).toMatchObject({ estado: "viejo", minutos: null });
  });

  it("un BTC guardado como ETF no cuenta como el precio de BTC", () => {
    const filas = [fila("BTC", "etf", DOMINGO, 1)];
    expect(evaluarSalud({ filas, objetivos: [], ahora: DOMINGO }).cripto.estado).toBe("viejo");
  });

  it("las demás monedas: viejo si pasa de 30 minutos la mayoría, no una sola", () => {
    const objetivos = ["BTC", "ETH", "SOL", "RARA"].map(cripto);
    const con = (eth: number, sol: number) =>
      evaluarSalud({
        filas: [btc(DOMINGO), fila("ETH", "crypto", DOMINGO, eth), fila("SOL", "crypto", DOMINGO, sol)],
        objetivos,
        ahora: DOMINGO,
      }).cripto;
    expect(con(2, 2)).toMatchObject({ estado: "al-dia", viejos: 1, total: 4 }); // RARA no la cotiza nadie
    expect(con(2, 31)).toMatchObject({ estado: "viejo", viejos: 2 });
  });

  it("acciones: 31 minutos con el mercado abierto es viejo; un domingo no se evalúa", () => {
    const con = (ahora: number, min: number) =>
      evaluarSalud({
        filas: [btc(ahora), fila("VOO", "etf", ahora, min)],
        objetivos: [etf("VOO")],
        ahora,
      }).acciones.estado;
    expect(con(MARTES, 31)).toBe("viejo");
    expect(con(MARTES, 29)).toBe("al-dia");
    expect(con(DOMINGO, 60 * 48)).toBe("sin-evaluar");
  });

  it("la primera media hora de mercado no se evalúa: el precio es del día anterior", () => {
    const estado = (iso: string) => {
      const ahora = Date.parse(iso);
      const filas = [btc(ahora), fila("VOO", "etf", ahora, 17 * 60)];
      return evaluarSalud({ filas, objetivos: [etf("VOO")], ahora }).acciones.estado;
    };
    expect(estado("2027-01-05T14:35:00Z")).toBe("sin-evaluar");
    expect(estado("2027-01-05T15:00:00Z")).toBe("viejo");
  });
});

describe("incidente", () => {
  it("con los precios al día no escribe ni manda nada", async () => {
    const r = await conBtc(DOMINGO, 0, 1);
    expect(r).toMatchObject({ abiertos: [], recuperados: [], correo: null });
    expect(enviados()).toEqual([]);
    expect(log.error).not.toHaveBeenCalled();
    expect(redis.comandos).toEqual(["set", "get"]); // el candado y la lectura del estado
  });

  it("abre una vez: un correo, y después solo el registro", async () => {
    for (const min of [0, 5, 10, 15]) await conBtc(DOMINGO, min, 12 + min);
    expect(enviados()).toHaveLength(1);
    expect(enviados()[0]).toMatchObject({
      to: "guardia@example.com",
      subject: "CARTERA+: precios sin actualizar (cripto)",
    });
    expect(enviados()[0]!.html).toContain("tiene 12 minutos");
    expect(log.error.mock.calls.map(([m]) => m)).toEqual(Array(4).fill("PRECIOS_VIEJOS"));
  });

  it("avisa la recuperación una vez, cuando lleva 15 minutos al día", async () => {
    await conBtc(DOMINGO, 0, 12);
    for (const min of [5, 10, 15]) await conBtc(DOMINGO, min, 1);
    expect(enviados()).toHaveLength(1);
    const r = await conBtc(DOMINGO, 20, 1);
    expect(r).toMatchObject({ recuperados: ["cripto"], abiertos: [], correo: "enviado" });
    expect(enviados()[1]!.subject).toBe("CARTERA+: precios al día otra vez (cripto)");
    expect(enviados()[1]!.html).toMatch(/3\/1\/27,? 10:00.*hora de Costa Rica/); // 16:00 UTC
    await conBtc(DOMINGO, 25, 1);
    expect(enviados()).toHaveLength(2);
  });

  it("otra caída después de recuperarse es otro incidente", async () => {
    await conBtc(DOMINGO, 0, 12);
    for (const min of [5, 10, 15, 20]) await conBtc(DOMINGO, min, 1);
    await conBtc(DOMINGO, 60, 12);
    expect(enviados()).toHaveLength(3);
  });

  it("con solo el colector por hora vivo no hay un correo por hora", async () => {
    // El precio se refresca en el minuto 17 de cada hora y envejece hasta la siguiente.
    for (let min = 0; min < 6 * 60; min += 5) await conBtc(DOMINGO, min, (min + 43) % 60);
    expect(enviados()).toHaveLength(1);
  });

  it("acciones: lo mismo durante toda la rueda", async () => {
    db.holdings = [{ symbol: "VOO", asset_type: "etf" }];
    const apertura = Date.parse("2027-01-05T14:30:00Z");
    for (let min = 0; min < 390; min += 5) {
      const ahora = apertura + min * MIN;
      const edad = (min + 30 + 43) % 60;
      db.filas = [fila("BTC", "crypto", ahora, 1), fila("VOO", "etf", ahora, edad)];
      await vigilar({ ahora: () => ahora, redis });
    }
    expect(enviados().map((c) => c.subject)).toEqual([
      "CARTERA+: precios sin actualizar (acciones y ETF)",
    ]);
  });

  it("cerrar el mercado no cuenta como recuperación, y no tapa una caída de cripto", async () => {
    db.holdings = [{ symbol: "VOO", asset_type: "etf" }];
    const correrEn = async (ahora: number, voo: number, btc: number) => {
      db.filas = [fila("BTC", "crypto", ahora, btc), fila("VOO", "etf", ahora, voo)];
      return vigilar({ ahora: () => ahora, redis });
    };
    await correrEn(Date.parse("2027-01-08T20:55:00Z"), 40, 1); // viernes, por cerrar
    const sabado = Date.parse("2027-01-09T16:00:00Z");
    expect(await correrEn(sabado, 900, 1)).toMatchObject({ abiertos: ["acciones"], correo: null });
    await correrEn(sabado + 60 * MIN, 960, 15);
    expect(enviados().map((c) => c.subject)).toEqual([
      "CARTERA+: precios sin actualizar (acciones y ETF)",
      "CARTERA+: precios sin actualizar (cripto)",
    ]);
  });

  it("domingo con cripto al día y acciones del viernes: ninguna alarma", async () => {
    db.holdings = [{ symbol: "VOO", asset_type: "etf" }];
    db.filas = [fila("BTC", "crypto", DOMINGO, 1), fila("VOO", "etf", DOMINGO, 43 * 60)];
    await vigilar({ ahora: () => DOMINGO, redis });
    expect(enviados()).toEqual([]);
    expect(log.error).not.toHaveBeenCalled();
  });

  it("cripto y acciones caídas a la vez van en un solo correo", async () => {
    db.holdings = [{ symbol: "VOO", asset_type: "etf" }];
    db.filas = [fila("BTC", "crypto", MARTES, 50), fila("VOO", "etf", MARTES, 50)];
    await vigilar({ ahora: () => MARTES, redis });
    expect(enviados().map((c) => c.subject)).toEqual([
      "CARTERA+: precios sin actualizar (cripto, acciones y ETF)",
    ]);
  });
});

describe("cuando algo falla", () => {
  it("sin OPS_ALERT_EMAIL solo queda el registro", async () => {
    env.OPS_ALERT_EMAIL = undefined;
    expect(await conBtc(DOMINGO, 0, 12)).toMatchObject({ correo: "sin-destinatario" });
    for (const min of [5, 10, 15, 20]) await conBtc(DOMINGO, min, 1);
    expect(enviados()).toEqual([]);
    expect(log.error).toHaveBeenCalledWith("PRECIOS_VIEJOS", expect.anything());
    expect(log.info).toHaveBeenCalledWith("PRECIOS_RECUPERADOS", expect.anything());
  });

  it("si el correo no sale, lo intenta en la corrida siguiente", async () => {
    correo.ok = false;
    expect(await conBtc(DOMINGO, 0, 12)).toMatchObject({ correo: "fallo" });
    correo.ok = true;
    await conBtc(DOMINGO, 5, 17);
    await conBtc(DOMINGO, 10, 22);
    expect(enviados()).toHaveLength(1);
  });

  it("si no sale el de recuperación, tampoco se pierde", async () => {
    await conBtc(DOMINGO, 0, 12);
    for (const min of [5, 10, 15]) await conBtc(DOMINGO, min, 1);
    correo.ok = false;
    await conBtc(DOMINGO, 20, 1);
    correo.ok = true;
    await conBtc(DOMINGO, 25, 1);
    expect(enviados()).toHaveLength(2);
  });

  it("con Upstash caído avisa igual y no repite en la misma instancia", async () => {
    const roto = {
      get: () => Promise.reject(new Error("cuota")),
      set: () => Promise.reject(new Error("cuota")),
    };
    for (const min of [0, 5, 10]) {
      const ahora = DOMINGO + min * MIN;
      db.filas = [fila("BTC", "crypto", ahora, 12 + min)];
      await vigilar({ ahora: () => ahora, redis: roto });
    }
    expect(enviados()).toHaveLength(1);
  });

  it("si la base no responde es un error, no una recuperación", async () => {
    await conBtc(DOMINGO, 0, 12);
    db.error = { message: "caída" };
    await expect(vigilar({ ahora: () => DOMINGO + 5 * MIN, redis })).rejects.toThrow("la base");
    expect(redis.datos.get("vigilancia:precios")).toMatchObject({ cripto: { bienDesde: null } });
  });

  it("la dirección de guardia no aparece en los registros", async () => {
    await conBtc(DOMINGO, 0, 12);
    expect(JSON.stringify(Object.values(log).map((f) => f.mock.calls))).not.toContain("guardia");
  });
});

describe("GET /api/market-data/salud", () => {
  const pedir = async (auth?: string) => {
    const { GET } = await import("@/app/api/market-data/salud/route");
    return GET(
      new Request("http://localhost/api/market-data/salud", {
        headers: auth ? { authorization: auth } : {},
      }),
    );
  };
  beforeEach(() => vi.stubEnv("CRON_SECRET", "secreto-de-prueba"));

  it("solo cron: sin el secreto, 401", async () => {
    expect((await pedir()).status).toBe(401);
  });

  it("200 al día, 503 con precios viejos", async () => {
    db.filas = [fila("BTC", "crypto", Date.now(), 1)];
    expect((await pedir("Bearer secreto-de-prueba")).status).toBe(200);
    vi.resetModules();
    db.filas = [fila("BTC", "crypto", Date.now(), 20)];
    expect((await pedir("Bearer secreto-de-prueba")).status).toBe(503);
  });
});
