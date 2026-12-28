/**
 * El freno de los avisos en una cuenta sin filas. Corre `refreshInsights` de verdad sobre una base
 * en memoria; una pasada se cuenta por la lectura de metas, que es lo primero que hace.
 *
 * El defecto que fija: la frescura sale de las filas de `user_insights`, así que una pasada que no
 * escribía ninguna no dejaba rastro y los detectores volvían a correr en cada visita.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Fila = Record<string, unknown> & { kind: string; status: string; updated_at: string };

const f = vi.hoisted(() => ({
  pasadas: 0,
  rituales: 0,
  /** Lo que hoy detecta la pasada: una deuda cara, o nada. */
  deuda: false,
  fallaLaPasada: false,
  redis: new Map<string, unknown>(),
  redisFalla: false as false | "error" | "cuelga",
}));

vi.mock("@upstash/redis", () => ({
  Redis: class {
    private async paso() {
      if (f.redisFalla === "error") throw new Error("sin Upstash");
      if (f.redisFalla === "cuelga") await new Promise(() => {});
    }
    async get(k: string) {
      await this.paso();
      return f.redis.get(k) ?? null;
    }
    async set(k: string, v: unknown) {
      await this.paso();
      f.redis.set(k, v);
      return "OK";
    }
  },
}));
vi.mock("@/modules/control/services/control-service", () => ({
  listGoals: async () => {
    f.pasadas += 1;
    if (f.fallaLaPasada) throw new Error("sin base");
    return [];
  },
  listDebts: async () => [],
  deriveDebtsForEngine: () => [],
}));
vi.mock("@/modules/control/services/debts-service", () => ({
  getCurrentDebtBalances: async () => [],
}));
vi.mock("@/modules/wealth/services/contribution-service", () => ({
  listOpenContributions: async () => [],
}));
vi.mock("@/modules/wealth/services/dividend-service", () => ({
  listDividendosPorCobrar: async () => [],
}));
vi.mock("@/modules/wealth/services/holdings-service", () => ({ listHoldings: async () => [] }));
vi.mock("@/modules/wealth", () => ({
  getDefenseFundsReport: async () => {
    throw new Error("no hace falta acá");
  },
  getPatrimonioReport: async () => {
    f.rituales += 1;
    return {};
  },
  buildDailyPatrimonioInsight: () => ({
    kind: "ritual_patrimonio",
    severity: "info",
    title: "t",
    body: "b",
  }),
}));
vi.mock("@/modules/financial-base", () => ({}));
vi.mock("@/modules/financial-base/services/categories-service", () => ({
  listCategories: async () => [],
}));
vi.mock("@/modules/financial-base/services/gasto-analitica-service", () => ({}));
vi.mock("@/lib/rhythm/rhythm-service", () => ({ getFotoDelMes: async () => null }));
vi.mock("@/lib/household/active", () => ({ getActiveHouseholdId: async () => null }));
vi.mock("@/lib/insights/detectors", async (real) => ({
  ...(await real<object>()),
  runDetectors: () =>
    f.deuda
      ? [{ kind: "deuda_cara", severity: "accionar", title: "t", body: "b", relatedId: "d1" }]
      : [],
}));

const T0 = new Date("2026-12-28T12:00:00Z");
let filas: Fila[] = [];
let reloj = T0;
let rechazaEscrituras = false;

/** `user_insights` en memoria: los filtros que usa el servicio y el sello de `updated_at`. */
function base() {
  const tabla = () => {
    const filtros: ((x: Fila) => boolean)[] = [];
    let orden = false;
    let cambio: Partial<Fila> | null = null;
    const leer = () => {
      const r = filas.filter((x) => filtros.every((p) => p(x)));
      if (orden) r.sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
      if (cambio) r.forEach((x) => Object.assign(x, cambio, { updated_at: reloj.toISOString() }));
      return r;
    };
    const q = {
      select: () => q,
      limit: () => q,
      order: () => ((orden = true), q),
      eq: (c: string, v: unknown) => (filtros.push((x) => x[c] === v), q),
      gte: () => q,
      lte: () => q,
      in: (c: string, v: readonly unknown[]) => (filtros.push((x) => v.includes(x[c])), q),
      update: (c: Partial<Fila>) => ((cambio = c), q),
      insert: async (x: Fila) => {
        filas.push({ ...x, id: `i${filas.length}`, updated_at: reloj.toISOString() });
        return { error: null };
      },
      upsert: async (nuevas: Fila[]) => {
        if (rechazaEscrituras) return { error: { message: "rechazado" } };
        for (const n of nuevas) {
          const ya = filas.find((x) => x.kind === n.kind && x.related_id === n.related_id);
          if (ya) Object.assign(ya, n, { updated_at: reloj.toISOString() });
          else filas.push({ ...n, id: `i${filas.length}`, updated_at: reloj.toISOString() });
        }
        return { error: null };
      },
      maybeSingle: async () => ({ data: leer()[0] ?? null, error: null }),
      then: (ok: (r: unknown) => void) => ok({ data: leer(), error: null }),
    };
    return q;
  };
  return { from: tabla } as never;
}

/** Otra instancia del servidor: módulos y memoria nuevos. Upstash es el mismo. */
async function instancia() {
  vi.resetModules();
  delete (globalThis as { __caMarcaDePasada?: unknown }).__caMarcaDePasada;
  const { withSimClock } = await import("@/lib/time/clock");
  const s = await import("@/lib/insights/insights-service");
  const a = <T>(horas: number, fn: () => Promise<T>) => {
    reloj = new Date(T0.getTime() + horas * 3_600_000);
    return withSimClock(reloj, fn);
  };
  return {
    visita: (horas: number, userId = "u1") =>
      a(horas, () => s.refreshInsights({ db: base(), userId })),
    ritual: (horas: number) =>
      a(horas, () => s.refreshDailyPatrimonioInsight({ db: base(), userId: "u1" })),
  };
}

const fila = (kind: string, status: string, horas: number): Fila => ({
  id: `f-${kind}`,
  user_id: "u1",
  kind,
  related_id: "d1",
  status,
  updated_at: new Date(T0.getTime() + horas * 3_600_000).toISOString(),
});

beforeEach(() => {
  Object.assign(f, { pasadas: 0, rituales: 0, deuda: false, fallaLaPasada: false });
  f.redisFalla = false;
  f.redis.clear();
  filas = [];
  rechazaEscrituras = false;
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://upstash.ejemplo.test");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "sintetico");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("cuenta sin filas", () => {
  it("dos visitas seguidas: la segunda no recalcula, tampoco en otra instancia", async () => {
    const app = await instancia();
    await app.visita(0);
    expect(f.pasadas).toBe(1);
    await app.visita(0.01);
    await (await instancia()).visita(0.02);
    expect(f.pasadas).toBe(1);
  });

  it("pasado el plazo recalcula, y el aviso nuevo aparece", async () => {
    const app = await instancia();
    await app.visita(0);
    f.deuda = true;
    await app.visita(0.9);
    expect(filas).toEqual([]);
    await app.visita(1);
    expect(f.pasadas).toBe(2);
    expect(filas.map((x) => [x.kind, x.status])).toEqual([["deuda_cara", "activo"]]);
  });

  it("la marca de una cuenta no frena a otra", async () => {
    const app = await instancia();
    await app.visita(0, "u1");
    await app.visita(0, "u2");
    expect(f.pasadas).toBe(2);
  });

  it("sin Upstash alcanza con la memoria de la instancia", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    const app = await instancia();
    await app.visita(0);
    await app.visita(0.01);
    expect(f.pasadas).toBe(1);
  });
});

describe("cuenta con filas: igual que antes", () => {
  it("con un aviso activo manda su fila: 12 horas, y sin marca", async () => {
    f.deuda = true;
    const app = await instancia();
    await app.visita(0);
    await app.visita(11.9);
    expect(f.pasadas).toBe(1);
    await app.visita(12.1);
    expect(f.pasadas).toBe(2);
    expect(f.redis.size).toBe(0);
  });

  it("si la pasada resuelve el último aviso, esa fila marca las 12 horas", async () => {
    filas = [fila("deuda_cara", "activo", -13)];
    const app = await instancia();
    await app.visita(0);
    expect(filas[0]?.status).toBe("resuelto");
    expect(f.redis.size).toBe(0);
    await app.visita(11.9);
    expect(f.pasadas).toBe(1);
  });

  it.each(["resuelto", "descartado"])(
    "con todo %s hace días, tampoco recalcula en cada visita",
    async (status) => {
      filas = [fila("deuda_cara", status, -72)];
      f.deuda = status === "descartado"; // Se sigue detectando, pero la persona lo descartó.
      const app = await instancia();
      await app.visita(0);
      await app.visita(0.01);
      expect(f.pasadas).toBe(1);
      expect(filas[0]?.status).toBe(status);
    },
  );
});

describe("ante un error, se recalcula", () => {
  it.each(["error", "cuelga"] as const)("Upstash: %s", async (modo) => {
    await (await instancia()).visita(0);
    f.redisFalla = modo;
    f.deuda = true;
    await (await instancia()).visita(0.01);
    expect(f.pasadas).toBe(2);
    expect(filas).toHaveLength(1);
  });

  it("una pasada que se cae no se anota", async () => {
    f.fallaLaPasada = true;
    const app = await instancia();
    await app.visita(0);
    await app.visita(0.01);
    expect(f.pasadas).toBe(2);
  });

  it("un aviso que la base rechazó tampoco", async () => {
    f.deuda = true;
    rechazaEscrituras = true;
    const app = await instancia();
    await app.visita(0);
    await app.visita(0.01);
    expect(f.pasadas).toBe(2);
  });

  it("una marca del futuro no vale", async () => {
    const app = await instancia();
    await app.visita(5);
    await app.visita(0);
    expect(f.pasadas).toBe(2);
  });
});

describe("el aviso diario de patrimonio ya tenía freno", () => {
  it("siempre deja su fila: en una cuenta sin filas, la segunda visita no recalcula", async () => {
    const app = await instancia();
    await app.ritual(0);
    await app.ritual(19.9);
    expect(f.rituales).toBe(1);
    await app.ritual(20.1);
    expect(f.rituales).toBe(2);
  });
});
