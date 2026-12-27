/**
 * Las acciones que comparan y agregan, con una base en memoria que se porta como la de verdad: corta
 * las lecturas en una página e ignora un id repetido. Más lo que se dibuja. Datos inventados.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Fila = Record<string, unknown> & { id: string; occurred_on: string };
const TOPE = 100;

const h = vi.hoisted(() => ({
  tablas: {
    transactions: [] as Fila[],
    ingest_proposals: [] as Fila[],
    household_members: [] as Fila[],
  } as Record<string, Fila[]>,
  usuarios: null as string[] | null,
  falla: null as string | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: "u-1" }),
}));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "hh-1",
  householdMemberIds: async () => ["u-1", "u-2"],
}));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getPrimaryCurrency: async () => "CRC",
  getDisplayCurrency: async () => "CRC",
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (tabla: string) => {
      const filtros: ((f: Fila) => boolean)[] = [];
      let rango: [number, number] = [0, Infinity];
      const q = {
        select: () => q,
        eq: (col: string, v: unknown) => (filtros.push((f) => f[col] === v), q),
        order: () => q,
        in: (col: string, xs: unknown[]) => {
          if (col === "user_id") h.usuarios = xs as string[];
          filtros.push((f) => xs.includes(f[col]));
          return q;
        },
        gte: (col: string, v: string) => (filtros.push((f) => String(f[col]) >= v), q),
        lte: (col: string, v: string) => (filtros.push((f) => String(f[col]) <= v), q),
        range: (a: number, b: number) => ((rango = [a, b]), q),
        then: (ok: (v: unknown) => unknown) => {
          if (h.falla === tabla)
            return Promise.resolve({ data: null, count: null, error: { message: "x" } }).then(ok);
          const todas = h.tablas[tabla]!.filter((f) => filtros.every((g) => g(f)));
          const data = todas.slice(rango[0], Math.min(rango[1] + 1, rango[0] + TOPE));
          return Promise.resolve({ data, count: todas.length, error: null }).then(ok);
        },
        upsert: (filas: Fila[], o: { onConflict: string; ignoreDuplicates: boolean }) => {
          expect(o).toEqual({ onConflict: "id", ignoreDuplicates: true });
          const t = h.tablas[tabla]!;
          const nuevas = filas.filter((f) => !t.some((x) => x.id === f.id));
          t.push(...nuevas);
          return { select: async () => ({ data: nuevas.map((f) => ({ id: f.id })), error: null }) };
        },
      };
      return q;
    },
  }),
}));

import { PreguntaDeMontos } from "@/modules/financial-base/components/v2/archivo-del-banco/pregunta-de-montos";
import { ResultadoDelArchivo } from "@/modules/financial-base/components/v2/archivo-del-banco/resultado-del-archivo";
import {
  agregarDelArchivoAction,
  compararArchivoAction,
} from "@/modules/financial-base/api/comparar-archivo-actions";

const fila = (occurredOn: string, description: string, amount: number) => ({
  kind: "gasto",
  currency: "CRC",
  occurredOn,
  description,
  amount,
});
const archivo = (filas: unknown[], sinEntender = 0) => ({ filas, sinEntender });
const comparar = async (filas: unknown[], sinEntender = 0) => {
  const r = await compararArchivoAction(archivo(filas, sinEntender));
  if (!r.ok) throw new Error(r.message);
  return r.comparacion;
};

beforeEach(() => {
  h.tablas = {
    transactions: [],
    ingest_proposals: [],
    household_members: [
      { id: "m1", occurred_on: "", household_id: "hh-1", user_id: "u-1", status: "active" },
      { id: "m2", occurred_on: "", household_id: "hh-1", user_id: "u-2", status: "active" },
    ],
  };
  h.usuarios = null;
  h.falla = null;
});

describe("comparar", () => {
  it("un mes con más movimientos que el tope de lectura se lee entero, y del hogar", async () => {
    const mes = Array.from({ length: 350 }, (_, i) =>
      fila(`2026-11-${String((i % 30) + 1).padStart(2, "0")}`, `Comercio ${i}`, 100 + i),
    );
    h.tablas.transactions = mes.map((f, i) => ({
      id: `t${i}`,
      user_id: i % 2 ? "u-1" : "u-2",
      kind: f.kind,
      amount: f.amount,
      currency: f.currency,
      occurred_on: f.occurredOn,
      merchant_or_source: f.description,
      description: null,
    }));
    expect(await comparar(mes)).toMatchObject({ registradas: 350, completa: true });
    expect(h.usuarios).toEqual(["u-1", "u-2"]);
  });

  it.each(["transactions", "ingest_proposals", "household_members"])(
    "si falla la lectura de %s, lo dice: no da todo por faltante",
    async (tabla) => {
      h.falla = tabla;
      const r = await compararArchivoAction(archivo([fila("2026-11-05", "Soda", 2500)]));
      expect(r).toMatchObject({ ok: false, message: expect.stringContaining("No se guardó nada") });
    },
  );

  it("las filas se validan otra vez en el servidor y las que no valen se cuentan", async () => {
    const c = await comparar(
      [
        fila("2026-11-05", "Soda", 2500),
        fila("2026-02-31", "Soda", 2500),
        fila("2026-11-05", "Soda", -1),
        { ...fila("2026-11-05", "Soda", 10), currency: undefined },
        null,
      ],
      2,
    );
    expect(c).toMatchObject({ total: 1, sinEntender: 6, completa: false });
  });

  it("un archivo vacío o enorme no se compara", async () => {
    expect((await compararArchivoAction(archivo([]))).ok).toBe(false);
    const enorme = Array.from({ length: 5001 }, () => fila("2026-11-05", "Soda", 2500));
    expect(await compararArchivoAction(archivo(enorme))).toMatchObject({
      ok: false,
      message: expect.stringContaining("Subilo en partes"),
    });
  });
});

describe("agregar", () => {
  const FILAS = [
    fila("2026-11-05", "Café Luna", 1800),
    fila("2026-11-05", "Café Luna", 1800),
    fila("2026-11-06", "Pago de tarjeta", 40000),
    fila("2026-11-07", "Feria", 6000),
  ];

  it("guarda solo lo marcado y vuelve con la cuenta al día", async () => {
    const r = await agregarDelArchivoAction(archivo(FILAS), [0, 1]);
    expect(r).toMatchObject({ ok: true, agregados: 2, sinAgregar: 0 });
    expect(r.ok && r.comparacion.registradas).toBe(2);
    expect(r.ok && r.comparacion.faltantes.map((f) => f.indice)).toEqual([3]);
    expect(h.tablas.transactions).toHaveLength(2);
    // Como siempre: por revisar, sin sobre y con el hogar.
    expect(h.tablas.transactions![0]).toMatchObject({
      status: "pending_review",
      origin: "imported",
      category_id: null,
      household_id: "hh-1",
    });
  });

  it("doble toque y el mismo archivo otra vez no duplican", async () => {
    await Promise.all([
      agregarDelArchivoAction(archivo(FILAS), [0, 1, 3]),
      agregarDelArchivoAction(archivo(FILAS), [0, 1, 3]),
    ]);
    expect(h.tablas.transactions).toHaveLength(3);
    const otra = await agregarDelArchivoAction(archivo(FILAS), [0, 1, 3]);
    expect(otra).toMatchObject({ ok: true, agregados: 0, sinAgregar: 0 });
    expect(await comparar([FILAS[0], FILAS[1], FILAS[3]])).toMatchObject({ completa: true });
  });

  it("si el pago entró por otro lado mientras se miraba la lista, no se repite", async () => {
    h.tablas.transactions!.push({
      id: "del-banco",
      user_id: "u-2",
      kind: "gasto",
      amount: 6000,
      currency: "CRC",
      occurred_on: "2026-11-07",
      merchant_or_source: "FERIA",
      description: null,
    });
    expect(await agregarDelArchivoAction(archivo(FILAS), [3])).toMatchObject({ agregados: 0 });
    expect(h.tablas.transactions).toHaveLength(1);
  });

  it("lo que está sin marcar se agrega solo si la persona lo pide", async () => {
    const r = await agregarDelArchivoAction(archivo(FILAS), [2]);
    expect(r).toMatchObject({ ok: true, agregados: 1 });
  });
});

/** El texto entre etiquetas, en orden. */
const textoDe = (html: string) => [...html.matchAll(/>([^<]+)</g)].map((m) => m[1]).join("");

describe("lo que se dibuja", () => {
  it("la frase, las casillas y los grupos sin marcar", async () => {
    h.tablas.ingest_proposals!.push({
      id: "p1",
      kind: "gasto",
      amount: null,
      status: "sin_monto",
      currency: "CRC",
      occurred_on: "2026-11-07",
      merchant: "Feria",
    });
    const c = await comparar([
      fila("2026-11-05", "Café Luna", 123456789.5),
      fila("2026-11-06", "Pago de tarjeta", 40000),
      fila("2026-11-07", "Feria Central", 6000),
    ]);
    const html = renderToStaticMarkup(
      <ResultadoDelArchivo
        comparacion={c}
        marcadas={new Set(c.faltantes.map((f) => f.indice))}
        alternar={() => {}}
        quieta={false}
        error={null}
        hrefPagos="/m/transacciones"
        alSalir={() => {}}
      />,
    );
    expect(textoDe(html)).toContain("Tenés 0 de 3 movimientos. Falta 1.");
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain("−₡123.456.789,50");
    expect(html).toContain("Puede ser este: Feria, que llegó sin el monto.");
    expect(html).toContain('href="/m/transacciones"');
  });

  it.each([
    [true, "gasto", 1],
    [false, null, 0],
  ] as const)("la pregunta de los montos (de tarjeta: %s)", (deTarjeta, respuesta, elegidas) => {
    const html = renderToStaticMarkup(
      <PreguntaDeMontos
        pregunta={{
          ejemplo: {
            occurredOn: "2026-11-05",
            description: "Soda",
            amount: 2500.5,
            currency: "CRC",
          },
          deTarjeta,
        }}
        respuesta={respuesta}
        contestar={() => {}}
        quieta={false}
        error={null}
      />,
    );
    const texto = textoDe(html);
    expect(texto).toContain("¿Qué son los montos de este archivo?");
    expect(texto).toContain("Compras y gastos");
    expect(texto).toContain("Dinero que entró");
    expect(texto).toContain("₡2.500,50");
    expect(texto).not.toMatch(/[−+]\s*₡/);
    expect(html.match(/checked=""/g) ?? []).toHaveLength(elegidas);
    expect(texto.includes("tarjeta de crédito")).toBe(deTarjeta);
  });

  it("la hoja de /m y la ventana de la web usan la misma lógica", () => {
    for (const archivo of [
      "src/app/(mobile)/m/(app)/transacciones/csv-import-hoja.tsx",
      "src/modules/financial-base/components/v2/archivo-del-banco/ventana-del-archivo.tsx",
    ]) {
      const codigo = readFileSync(archivo, "utf8");
      expect(codigo).toContain("useArchivoDelBanco(");
      expect(codigo).toContain("<ResultadoDelArchivo");
      expect(codigo).toContain("<PreguntaDeMontos");
    }
  });
});
