/**
 * La foto del mes (`monthly_snapshots`) no se guarda si falla CUALQUIERA de sus lecturas: queda la
 * que ya estaba. Antes, una lectura fallida se tomaba como «no hay nada» y los ceros pisaban los
 * datos buenos.
 *
 * El cliente de Supabase es el de verdad; lo falso es la red, que responde como PostgREST. Las
 * lecturas no están escritas a mano: se graban en una corrida sana y se hace fallar cada una, así
 * que una lectura nueva entra sola.
 */
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const U = "11111111-1111-4111-8111-111111111111";
const OTRO = "22222222-2222-4222-8222-222222222222";
const f = vi.hoisted(() => ({ db: null as unknown, switch: null as string | null }));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => f.db }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => f.db }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: U }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (f.switch ? { value: f.switch } : undefined) }),
}));
vi.mock("@/lib/market-data/fx-rates", async (real) => ({
  ...(await real<object>()),
  getFxRates: async () => ({ USD: 1, CRC: 500 }),
}));

import { monthPeriod } from "@/modules/financial-base/engine/period";
import {
  generateMonthlySnapshot,
  generateSnapshotsForAllUsers,
  tryGenerateMonthlySnapshot,
} from "@/modules/financial-base/services/snapshot-service";

const NOVIEMBRE = monthPeriod(2026, 11);
const TABLAS: Record<string, Record<string, unknown>[]> = {
  profiles: [{ id: U }, { id: OTRO }],
  household_members: [
    { household_id: "h1", role: "owner", user_id: U },
    { household_id: "h1", role: "adult", user_id: OTRO },
  ],
  user_settings: [{ primary_currency: "USD" }],
  expense_categories: [{ id: "c1", name: "Comida" }],
  recurring_items: [{ id: "r1", next_date: null }],
  budget_items: [
    { id: "b1", type: "income", amount: 2000, currency: "USD", frequency: "mensual" },
    { id: "b2", type: "expense", amount: 250_000, currency: "CRC", frequency: "mensual" },
  ].map((b) => ({ ...b, name: b.id, source_kind: "manual", recurring_item_id: "r1" })),
  transactions: [
    { id: "t1", kind: "ingreso", amount: 1900, currency: "USD" },
    { id: "t2", kind: "gasto", amount: 200_000, currency: "CRC", category_id: "c1" },
  ].map((t) => ({ ...t, status: "confirmed", counts_in_budget: true, occurred_on: "2026-11-05" })),
};
/** La correcta, en la moneda principal (USD). */
const FOTO = {
  user_id: U,
  period: "2026-11-01",
  income_monthly: 1900,
  expense_monthly: 400,
  free_cashflow: 1500,
  breakdown: { budgetIncome: 2000, budgetExpense: 500, realIncome: 1900, realExpense: 400 },
};

type Falla = "error de la base" | "red caída";
let lecturas: string[] = [];
let guardadas: Record<string, unknown>[] = [];
/** Qué lectura falla (por su número de orden, desde 0) y cómo. */
let falla: ((numero: number, url: URL) => Falla | false) | null = null;
const SECRETO = "Comercio privado 98765";

async function red(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  const tabla = url.pathname.split("/").at(-1)!;
  if ((init?.method ?? "GET") !== "GET") {
    guardadas.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(null, { status: 201 });
  }
  const numero = lecturas.push(`${tabla}${url.search}`) - 1;
  const como = falla?.(numero, url);
  if (como === "red caída") throw new TypeError(`fetch failed ${SECRETO}`);
  if (como)
    return Response.json(
      { code: "57014", message: `statement timeout ${SECRETO}`, details: SECRETO, hint: null },
      { status: 500 },
    );
  if (!(tabla in TABLAS)) throw new Error(`tabla sin simular: ${tabla}`);
  return Response.json(TABLAS[tabla]);
}

let consola: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  lecturas = [];
  guardadas = [];
  falla = null;
  f.switch = null;
  // Node 20 (el del CI) no trae `WebSocket`, y sin él el cliente no se puede crear. Acá no se abre
  // ninguno.
  vi.stubGlobal("WebSocket", class {});
  // Sin reintentos: acá importa qué pasa cuando la lectura falla, no cuántas veces se intenta.
  f.db = createClient("http://127.0.0.1:1", "clave-sintetica", {
    global: { fetch: red },
    db: { retry: false },
    auth: { persistSession: false, autoRefreshToken: false },
  } as Parameters<typeof createClient>[2]);
  consola = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const registros = () => consola.mock.calls.map((c: unknown[]) => String(c[0]));
const MODOS: Falla[] = ["error de la base", "red caída"];

describe("al cargar la app", () => {
  it("con todo sano guarda la foto de siempre, y no registra nada", async () => {
    await tryGenerateMonthlySnapshot(NOVIEMBRE);
    expect(guardadas).toEqual([FOTO]);
    expect(registros()).toEqual([]);
  });

  it("respeta la moneda del switch rápido, como siempre", async () => {
    f.switch = "CRC";
    await tryGenerateMonthlySnapshot(NOVIEMBRE);
    expect(guardadas).toEqual([
      expect.objectContaining({ income_monthly: 950_000, expense_monthly: 200_000 }),
    ]);
  });

  it("un mes de verdad vacío se sigue guardando en cero", async () => {
    const { transactions, budget_items } = TABLAS;
    Object.assign(TABLAS, { transactions: [], budget_items: [] });
    await tryGenerateMonthlySnapshot(NOVIEMBRE);
    Object.assign(TABLAS, { transactions, budget_items });
    expect(guardadas).toEqual([expect.objectContaining({ income_monthly: 0, expense_monthly: 0 })]);
  });

  it.each(MODOS)("si falla cualquiera de sus lecturas (%s), no escribe", async (modo) => {
    await tryGenerateMonthlySnapshot(NOVIEMBRE);
    const sanas = [...lecturas];
    // Están todas: si una deja de grabarse, esta prueba dejaría de cubrirla sin avisar.
    expect([...new Set(sanas.map((l) => l.split("?")[0]))].sort()).toEqual([
      "budget_items",
      "expense_categories",
      "household_members",
      "recurring_items",
      "transactions",
      "user_settings",
    ]);
    for (const lectura of new Set(sanas)) {
      lecturas = [];
      guardadas = [];
      consola.mockClear();
      falla = (_n, url) => `${url.pathname.split("/").at(-1)}${url.search}` === lectura && modo;
      await tryGenerateMonthlySnapshot(NOVIEMBRE);
      expect(guardadas, lectura).toEqual([]);
      expect(registros(), lectura).toHaveLength(1);
      expect(registros()[0]).toContain("foto del mes: falló una lectura, no se guarda");
      expect(registros()[0]).toContain('"periodo":"2026-11"');
      expect(registros()[0]).not.toContain(SECRETO);
      expect(registros()[0]).not.toContain(U);
    }
  });

  it("la ruta que la pide a mano se entera: no responde que salió bien", async () => {
    falla = (_n, url) => url.pathname.endsWith("/transactions") && "error de la base";
    await expect(generateMonthlySnapshot(NOVIEMBRE)).rejects.toMatchObject({ code: "57014" });
    expect(guardadas).toEqual([]);
  });
});

describe("en el cron mensual", () => {
  const DE = (id: string) => ({ ...FOTO, user_id: id });

  it("con todo sano guarda la de cada persona", async () => {
    expect(await generateSnapshotsForAllUsers(NOVIEMBRE)).toEqual({ users: 2, written: 2 });
    expect(guardadas).toEqual([DE(U), DE(OTRO)]);
  });

  it.each(MODOS)(
    "si falla una lectura de una persona (%s), no toca su foto y sigue con las demás",
    async (modo) => {
      for (const tabla of ["user_settings", "budget_items", "transactions"]) {
        guardadas = [];
        consola.mockClear();
        falla = (_n, url) =>
          url.pathname.endsWith(`/${tabla}`) &&
          url.searchParams.get("user_id") === `eq.${U}` &&
          modo;
        expect(await generateSnapshotsForAllUsers(NOVIEMBRE), tabla).toEqual({
          users: 2,
          written: 1,
        });
        expect(guardadas, tabla).toEqual([DE(OTRO)]);
        expect(registros()).toHaveLength(1);
        expect(registros()[0]).not.toContain(SECRETO);
        expect(registros()[0]).not.toContain(U);
      }
    },
  );
});
