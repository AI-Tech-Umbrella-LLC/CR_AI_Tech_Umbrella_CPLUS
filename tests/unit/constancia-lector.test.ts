/**
 * De dónde salen los días de la constancia: qué se consulta, qué se deja afuera y cuánto se lee.
 * La base es un doble que guarda los filtros y responde por tabla.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const reloj = { hoy: "2026-12-10", tz: "America/Costa_Rica" };
vi.mock("@/lib/time/user-time", () => ({
  resolveUserTz: async () => reloj.tz,
  userToday: async () => reloj.hoy,
}));

type Fila = Record<string, unknown>;
type Paso = [string, ...unknown[]];
const base: { filas: Record<string, Fila[]>; error: string | null; pedidos: [string, Paso[]][] } = {
  filas: {},
  error: null,
  pedidos: [],
};

/** Aplica de verdad los rangos y las páginas; el resto de los filtros solo se anota. */
function consulta(tabla: string) {
  const pasos: Paso[] = [];
  base.pedidos.push([tabla, pasos]);
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "neq", "gte", "lt", "not", "contains", "order", "range"]) {
    q[m] = (...a: unknown[]) => {
      pasos.push([m, ...a]);
      return q;
    };
  }
  q.then = (listo: (r: unknown) => unknown) => {
    let data = base.filas[tabla] ?? [];
    for (const [m, a, b] of pasos) {
      if (m === "gte") data = data.filter((f) => String(f[a as string] ?? "~") >= String(b));
      if (m === "lt") data = data.filter((f) => String(f[a as string]) < String(b));
      if (m === "range") data = data.slice(a as number, (b as number) + 1);
    }
    return Promise.resolve(
      listo(base.error ? { data: null, error: { message: base.error } } : { data, error: null }),
    );
  };
  return q;
}
vi.mock("@/lib/auth/auth-context", () => ({
  resolveAuth: async () => ({ db: { from: consulta }, userId: "persona-1" }),
}));

import { leerConstancia } from "@/lib/constancia/leer";

const mov = (id: string, created_at: string): Fila => ({ id, created_at });
const pasosDe = (tabla: string) => base.pedidos.filter(([t]) => t === tabla).map(([, p]) => p);

beforeEach(() => {
  base.filas = {};
  base.error = null;
  base.pedidos = [];
  reloj.hoy = "2026-12-10";
});

describe("qué cuenta", () => {
  it("un movimiento o un «Hoy no gasté», cada uno en su día", async () => {
    base.filas.transactions = [
      mov("a", "2026-12-10T15:00:00.000Z"),
      mov("b", "2026-12-09T04:00:00.000Z"), // 8 de diciembre, 10 p. m. en Costa Rica
    ];
    base.filas.product_events = [{ local_day: "2026-12-09" }];
    expect(await leerConstancia()).toMatchObject({ seguidos: 3, hoyCuenta: true });
  });

  it("solo lo de la persona, sin lo recurrente, y solo la respuesta «Hoy no gasté»", async () => {
    await leerConstancia();
    for (const tabla of ["transactions", "product_events", "holding_contributions"]) {
      for (const pasos of pasosDe(tabla)) {
        expect(pasos).toContainEqual(["eq", "user_id", "persona-1"]);
      }
    }
    expect(pasosDe("transactions")[0]).toContainEqual(["neq", "origin", "recurring"]);
    expect(pasosDe("product_events")[0]).toEqual(
      expect.arrayContaining([
        ["eq", "name", "aviso_respondido"],
        ["contains", "props", { aviso: "registro_diario", respuesta: "descartar" }],
      ]),
    );
    // Abrir la app deja `dia_activo`: nadie lo pide.
    expect(JSON.stringify(base.pedidos)).not.toContain("dia_activo");
  });

  it("el aporte del mes que la app registra sola al abrir una pantalla no cuenta", async () => {
    base.filas.transactions = [mov("aporte", "2026-12-10T15:00:00.000Z")];
    base.filas.holding_contributions = [
      { transaction_id: "aporte", created_at: "2026-12-10T15:00:00.000Z" },
    ];
    expect(await leerConstancia()).toMatchObject({ seguidos: 0, hoyCuenta: false });
  });

  it("no pide montos, comercios ni descripciones", async () => {
    await leerConstancia();
    expect(pasosDe("transactions")[0]![0]).toEqual(["select", "id, created_at"]);
  });
});

describe("cuánto lee", () => {
  it("cuenta nueva: una sola lectura, el mes anterior y este", async () => {
    await leerConstancia();
    expect(pasosDe("transactions")).toHaveLength(1);
    expect(pasosDe("transactions")[0]).toContainEqual([
      "gte",
      "created_at",
      "2026-10-31T00:00:00.000Z",
    ]);
  });

  it("si la cuenta viene de antes, sigue hacia atrás hasta encontrar dónde empezó", async () => {
    base.filas.transactions = Array.from({ length: 100 }, (_, i) =>
      mov(`t${i}`, new Date(Date.UTC(2026, 11, 10 - i, 15)).toISOString()),
    );
    expect(await leerConstancia()).toMatchObject({ seguidos: 100, oMas: false });
    expect(pasosDe("transactions")).toHaveLength(2);
  });

  it("con más de mil movimientos en el tramo, lee todas las páginas", async () => {
    // Cuarenta días con treinta movimientos cada uno.
    base.filas.transactions = Array.from({ length: 1200 }, (_, i) =>
      mov(`t${i}`, new Date(Date.UTC(2026, 11, 10 - Math.floor(i / 30), 15)).toISOString()),
    );
    expect(await leerConstancia()).toMatchObject({ seguidos: 40, oMas: false });
  });

  it("más de un año: para en el tope y lo dice", async () => {
    base.filas.transactions = Array.from({ length: 500 }, (_, i) =>
      mov(`t${i}`, new Date(Date.UTC(2026, 11, 10 - i, 15)).toISOString()),
    );
    expect(await leerConstancia()).toMatchObject({ oMas: true });
    expect(pasosDe("transactions")).toHaveLength(3);
  });
});

it("si la lectura falla: null, sin romper Hoy", async () => {
  base.error = "sin conexión";
  await expect(leerConstancia()).resolves.toBeNull();
});
