/**
 * «Varía ±N %» se calcula solo con meses completos: el mes en que la persona empezó a usar la app no
 * cuenta si empezó después del día 1. Las barras lo siguen mostrando.
 *
 * Servicios y motor reales sobre una base en memoria; hoy es el 18 de diciembre de 2026.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({}) }));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getDisplayCurrency: async () => "CRC",
}));

import { flujoIngresosV2 } from "@/app/(mobile)/m/lib/flujo-ingresos-v2";
import type { AuthContext } from "@/lib/auth/auth-context";
import { withSimClock } from "@/lib/time/clock";
import { estabilidadDe } from "@/modules/financial-base/engine/ingresos-inteligencia";
import { getInteligenciaDeIngreso } from "@/modules/financial-base/services/ingresos-inteligencia-service";

type Fila = Record<string, unknown>;

/** Solo los verbos que usan estos servicios. `falla`: la tabla que no responde. */
function baseCon(tablas: Record<string, Fila[]>, falla?: string) {
  const consulta = (tabla: string, filtros: ((f: Fila) => boolean)[], tope = Infinity) => {
    const con = (p: (f: Fila) => boolean) => consulta(tabla, [...filtros, p], tope);
    const correr = () =>
      tabla === falla
        ? { data: null, error: { message: "base caída" } }
        : {
            data: (tablas[tabla] ?? []).filter((f) => filtros.every((p) => p(f))).slice(0, tope),
            error: null,
          };
    const q = {
      select: () => q,
      order: () => q,
      eq: (c: string, v: unknown) => con((f) => f[c] === v),
      not: (c: string, _op: "in", lista: string) =>
        con((f) => !lista.slice(1, -1).split(",").includes(String(f[c]))),
      in: (c: string, v: unknown[]) => con((f) => v.includes(f[c])),
      lt: (c: string, v: string | number) => con((f) => (f[c] as string | number) < v),
      gte: (c: string, v: string | number) => con((f) => (f[c] as string | number) >= v),
      lte: (c: string, v: string | number) => con((f) => (f[c] as string | number) <= v),
      limit: (n: number) => consulta(tabla, filtros, n),
      maybeSingle: async () => {
        const r = correr();
        return { data: r.data?.[0] ?? null, error: r.error };
      },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(correr()).then(ok),
    };
    return q;
  };
  return { from: (t: string) => consulta(t, []) };
}

const ANA = "ana";
const BETO = "beto";
const ingreso = (occurred_on: string, amount: number, user_id = ANA): Fila => ({
  id: `${user_id}-${occurred_on}-${amount}`,
  kind: "ingreso",
  user_id,
  occurred_on,
  amount,
  currency: "CRC",
  linked_kind: "none",
});
const HOGAR = [ANA, BETO].map((user_id) => ({
  household_id: "h1",
  user_id,
  role: user_id === ANA ? "owner" : "adult",
  status: "active",
}));

async function leer({
  alta,
  ingresos,
  hogar = [],
  quien = ANA,
  zona = "America/Costa_Rica",
  falla,
}: {
  /** El alta de quien mira, en UTC como la guarda la base. */
  alta: string;
  ingresos: Fila[];
  hogar?: Fila[];
  quien?: string;
  zona?: string | null;
  falla?: string;
}) {
  const db = baseCon(
    {
      transactions: ingresos,
      budget_items: [],
      household_members: hogar,
      profiles: [{ id: quien, created_at: alta }],
      user_settings: [{ user_id: quien, timezone: zona }],
    },
    falla,
  );
  const ctx = { db, userId: quien } as unknown as AuthContext;
  const datos = await withSimClock(new Date("2026-12-18T18:00:00Z"), () =>
    getInteligenciaDeIngreso(ctx),
  );
  const vm = flujoIngresosV2({ ...datos, enCurso: true, hoy: 18, diasDelMes: 31 }, (n) => `₡${n}`);
  return { datos, vm, comoAntes: estabilidadDe(datos.meses.map((m) => m.total)) };
}

/** Empezó en agosto: ese mes entró la mitad, y después lo de siempre con algo de variación. */
const DESDE_AGOSTO = [
  ingreso("2026-08-30", 500_000),
  ingreso("2026-09-15", 1_000_000),
  ingreso("2026-10-15", 1_100_000),
  ingreso("2026-11-15", 900_000),
];

describe("empezó el 15: ese mes no cuenta en el porcentaje", () => {
  it("el porcentaje sale de los tres meses completos", async () => {
    const { datos, vm, comoAntes } = await leer({
      alta: "2026-08-15T16:00:00Z",
      ingresos: DESDE_AGOSTO,
    });
    expect(comoAntes).toEqual({ nivel: "irregular", cv: 0.26, meses: 4 });
    expect(datos.estabilidad).toEqual({ nivel: "estable", cv: 0.082, meses: 3 });
    expect(vm.estabilidad).toEqual({ texto: "Varía ±8 % en 3 meses", tono: "pos" });
  });

  it("las barras y el promedio no cambian: el mes se sigue viendo", async () => {
    const parcial = await leer({ alta: "2026-08-15T16:00:00Z", ingresos: DESDE_AGOSTO });
    const entero = await leer({ alta: "2026-08-01T16:00:00Z", ingresos: DESDE_AGOSTO });
    expect(parcial.vm.meses).toEqual(entero.vm.meses);
    expect(parcial.vm.descripcionDeMeses).toBe(entero.vm.descripcionDeMeses);
    expect(parcial.vm.meses.find((m) => m.mes === "2026-08")).toMatchObject({
      alto: 45,
      texto: "Ago · ₡500000",
    });
    // Todo lo demás que entrega el servicio es idéntico.
    expect({ ...parcial.datos, estabilidad: null }).toEqual({ ...entero.datos, estabilidad: null });
  });

  it("si sin ese mes no llega a tres, dice lo mismo que cuando faltan meses", async () => {
    const { vm, comoAntes } = await leer({
      alta: "2026-09-02T16:00:00Z",
      ingresos: DESDE_AGOSTO.slice(1),
    });
    expect(comoAntes.meses).toBe(3);
    expect(vm.estabilidad).toEqual({ texto: "Todavía sin historia", tono: "neu" });
  });
});

describe("igual que antes para quien no tiene un primer mes parcial", () => {
  const MESES_DE_UN_ANIO = Array.from({ length: 12 }, (_, i) => {
    const [anio, mes] = i === 0 ? [2025, 12] : [2026, i];
    return ingreso(`${anio}-${String(mes).padStart(2, "0")}-15`, 1_000_000 + (i % 3) * 150_000);
  });

  it.each([
    ["empezó el día 1", { alta: "2026-08-01T16:00:00Z", ingresos: DESDE_AGOSTO }],
    [
      "empezó el 31 a la noche en su país, que en la base es el día siguiente",
      { alta: "2026-08-01T03:00:00Z", ingresos: DESDE_AGOSTO },
    ],
    [
      "empezó un mes antes de su primer ingreso",
      { alta: "2026-07-20T16:00:00Z", ingresos: DESDE_AGOSTO },
    ],
    ["cuenta vieja, con 12 meses", { alta: "2024-03-15T16:00:00Z", ingresos: MESES_DE_UN_ANIO }],
    [
      "cargó ingresos de meses anteriores a su alta",
      { alta: "2026-10-15T16:00:00Z", ingresos: DESDE_AGOSTO },
    ],
    [
      "cargó ingresos de antes de los 12 meses que se miran",
      {
        alta: "2025-12-15T16:00:00Z",
        ingresos: [ingreso("2025-06-15", 1_000_000), ...MESES_DE_UN_ANIO],
      },
    ],
    [
      "entró a un hogar que ya tenía ingresos ese mes",
      { alta: "2026-08-15T16:00:00Z", ingresos: DESDE_AGOSTO, hogar: HOGAR, quien: BETO },
    ],
    [
      "no se conoce su zona horaria",
      { alta: "2026-08-15T16:00:00Z", ingresos: DESDE_AGOSTO, zona: null },
    ],
    [
      "no se pudo leer el alta",
      { alta: "2026-08-15T16:00:00Z", ingresos: DESDE_AGOSTO, falla: "profiles" },
    ],
  ])("%s", async (_n, caso) => {
    const { datos, comoAntes } = await leer(caso);
    expect(comoAntes.cv).not.toBeNull();
    expect(datos.estabilidad).toEqual(comoAntes);
  });

  it("los 12 meses entran todos", async () => {
    const { datos } = await leer({ alta: "2024-03-15T16:00:00Z", ingresos: MESES_DE_UN_ANIO });
    expect(datos.estabilidad.meses).toBe(12);
  });
});

it("en un hogar, el mes no cuenta para quien lo empezó a mitad con sus propios ingresos", async () => {
  const { datos } = await leer({
    alta: "2026-08-15T16:00:00Z",
    ingresos: DESDE_AGOSTO,
    hogar: HOGAR,
  });
  expect(datos.estabilidad.meses).toBe(3);
});

it("una venta de una inversión de antes del alta no es historia de ingresos", async () => {
  const venta = { ...ingreso("2026-06-10", 5_000_000), linked_kind: "holding" };
  const { datos } = await leer({
    alta: "2026-08-15T16:00:00Z",
    ingresos: [venta, ...DESDE_AGOSTO],
  });
  expect(datos.estabilidad.meses).toBe(3);
});

it("un cero en el medio sigue contando", async () => {
  const { datos } = await leer({
    alta: "2026-07-10T16:00:00Z",
    ingresos: [ingreso("2026-07-30", 500_000), ...DESDE_AGOSTO.slice(1)],
  });
  // Julio no cuenta; agosto (0), setiembre, octubre y noviembre, sí.
  expect(datos.estabilidad).toMatchObject({ nivel: "irregular", meses: 4 });
});
