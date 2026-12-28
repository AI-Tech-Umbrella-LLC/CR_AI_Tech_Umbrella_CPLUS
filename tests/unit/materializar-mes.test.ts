/**
 * Flujo · Resumen y Recurrentes dejaron de armar la vista completa: materializan el mes y leen lo
 * suyo. Acá se comparan los DOS caminos, el de antes (`loadBaseView`) y el de ahora (la página de
 * verdad), sobre la misma base en memoria: lo que recibe la pantalla, las escrituras y cómo queda la
 * base. Servicios de verdad; lo falso es Supabase, el reloj y las tasas.
 */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { supabaseEnMemoria, type Fila } from "../stubs/supabase-en-memoria";

const U = "11111111-1111-4111-8111-111111111111";
const f = vi.hoisted(() => ({ base: null as unknown as { cliente: unknown } }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => f.base.cliente,
}));
vi.mock("@/lib/market-data/fx-rates", async (real) => ({
  ...(await real<object>()),
  getFxRates: async () => ({ USD: 1, CRC: 500 }),
}));

import Resumen from "@/app/(mobile)/m/(app)/mi-base-financiera/page";
import Recurrentes from "@/app/(mobile)/m/(app)/recurrentes/page";
import { FlujoRecurrentesV2 } from "@/app/(mobile)/m/components/v2/flujo-recurrentes-v2";
import { FlujoResumenV2 } from "@/app/(mobile)/m/components/v2/flujo-resumen-v2";
import { getFlujoRecurrentesV2 } from "@/app/(mobile)/m/lib/flujo-recurrentes-datos";
import { getFlujoResumenV2 } from "@/app/(mobile)/m/lib/flujo-resumen-datos";
import { formatMoney } from "@/lib/format";
import { loadBaseView } from "@/modules/financial-base/services/base-view";

const linea = (id: string, mes: number, x: Fila): Fila => ({
  id,
  user_id: U,
  household_id: null,
  currency: "CRC",
  frequency: "mensual",
  category_id: null,
  period_year: 2026,
  period_month: mes,
  source_kind: "manual",
  source_id: null,
  recurring_item_id: null,
  income_type: null,
  created_at: `2026-${mes}-01T00:00:00Z`,
  ...x,
});
const mov = (
  id: string,
  dia: string,
  kind: string,
  amount: number,
  category_id: string | null,
) => ({
  id,
  user_id: U,
  kind,
  amount,
  currency: "CRC",
  occurred_on: dia,
  category_id,
  description: `Movimiento ${id}`,
  merchant_or_source: `Comercio ${id}`,
  status: "confirmed",
  origin: "manual",
  linked_kind: "none",
  linked_id: null,
  counts_in_budget: true,
  created_at: `${dia}T12:00:00Z`,
});
const categoria = (
  id: string,
  name: string,
  parent_id: string | null,
  type: string,
  key: string,
) => ({
  id,
  user_id: null,
  parent_id,
  name,
  type,
  key,
  is_system: true,
  is_active: true,
  sort_order: 1,
});

/** Diciembre recién abierto: nada materializado. Noviembre, con una línea huérfana de una deuda. */
const SIN_MATERIALIZAR: Record<string, Fila[]> = {
  user_settings: [
    {
      user_id: U,
      timezone: "America/Costa_Rica",
      primary_currency: "CRC",
      display_currency: "CRC",
    },
  ],
  expense_categories: [
    categoria("g1", "Hogar", null, "expense", "hogar"),
    categoria("c1", "Vivienda", "g1", "expense", "vivienda"),
    categoria("c2", "Comida", "g1", "expense", "comida"),
  ],
  recurring_items: [
    {
      id: "r1",
      user_id: U,
      kind: "ingreso",
      name: "Salario",
      amount: 1_000_000,
      currency: "CRC",
      frequency: "mensual",
      next_date: null,
      // Así nace una plantilla de ingreso (`createRecurringTemplate`): no la toma el sync.
      active: false,
    },
    {
      id: "r2",
      user_id: U,
      kind: "gasto",
      name: "Internet",
      amount: 24_900.75,
      currency: "CRC",
      frequency: "mensual",
      next_date: null,
      active: true,
    },
  ],
  debts: [
    {
      id: "d1",
      user_id: U,
      name: "Tarjeta",
      currency: "CRC",
      balance: 500_000,
      apr: 32,
      min_payment: 25_000,
      current_payment: 30_000.5,
      is_current: true,
      due_day: 20,
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
  savings_goals: [
    {
      id: "m1",
      user_id: U,
      name: "Viaje",
      currency: "USD",
      target_amount: 900,
      current_amount: 100,
      monthly_contribution: 50,
      status: "viable",
      kind: "meta",
    },
  ],
  insurance_policies: [
    {
      id: "p1",
      user_id: U,
      policy_type: "vida",
      provider: "Seguros X",
      premium: 120_000,
      premium_frequency: "anual",
      currency: "CRC",
    },
  ],
  budget_items: [
    linea("nov-ing", 11, {
      type: "income",
      name: "Salario",
      amount: 1_000_000,
      recurring_item_id: "r1",
    }),
    linea("nov-viv", 11, { type: "expense", name: "Vivienda", amount: 400_000, category_id: "c1" }),
    linea("nov-huerfana", 11, {
      type: "expense",
      name: "Pago — deuda borrada",
      amount: 77_777,
      source_kind: "debt",
      source_id: "ya-no-existe",
    }),
    linea("dic-com", 12, { type: "expense", name: "Comida", amount: 200_000, category_id: "c2" }),
    linea("dic-viv", 12, { type: "expense", name: "Vivienda", amount: 400_000, category_id: "c1" }),
  ],
  transactions: [
    mov("t1", "2026-11-03", "ingreso", 1_000_000, null),
    mov("t2", "2026-11-05", "gasto", 390_000, "c1"),
    mov("t3", "2026-12-02", "gasto", 380_000, "c1"),
    mov("t4", "2026-12-10", "gasto", 45_500, "c2"),
    mov("t5", "2026-12-10", "gasto", 12_500.5, "c2"),
    mov("t6", "2026-12-15", "ingreso", 1_000_000, null),
  ],
  liquidity_ledger: [
    {
      id: "l1",
      user_id: U,
      delta: 250_000,
      currency: "CRC",
      reason: "apertura",
      occurred_on: "2026-11-01",
    },
    {
      id: "l2",
      user_id: U,
      delta: -45_500,
      currency: "CRC",
      reason: "gasto",
      occurred_on: "2026-12-10",
    },
  ],
};
/** Lo que vale noviembre sin la huérfana, que se barre antes de sacar la foto. */
const FOTO_DE_NOVIEMBRE = {
  user_id: U,
  period: "2026-11-01",
  income_monthly: 1_000_000,
  expense_monthly: 390_000,
  free_cashflow: 610_000,
  breakdown: {
    budgetIncome: 1_000_000,
    budgetExpense: 400_000,
    realIncome: 1_000_000,
    realExpense: 390_000,
  },
};

type Base = ReturnType<typeof supabaseEnMemoria>;
/** Lo que queda en vuelo (la foto no se espera) termina antes de mirar. */
const asentar = () => new Promise((listo) => setTimeout(listo, 30));

/** Las propiedades con las que se monta un componente dentro de lo que devolvió la página. */
function propsDe(nodo: ReactNode, tipo: unknown): Record<string, unknown> | null {
  if (Array.isArray(nodo))
    return nodo.map((n) => propsDe(n as ReactNode, tipo)).find(Boolean) ?? null;
  if (!isValidElement(nodo)) return null;
  const el = nodo as ReactElement<{ children?: ReactNode }>;
  return el.type === tipo
    ? (el.props as Record<string, unknown>)
    : propsDe(el.props.children, tipo);
}

/** El camino de ANTES, tal como lo escribían las páginas: la vista entera y después lo suyo. */
const ANTES = {
  resumen: async (mes?: string) => {
    const view = (await loadBaseView())!;
    const { vm, selector, moneda } = await getFlujoResumenV2(mes, "/m/mi-base-financiera");
    const { balance, currency, hasOpening } = view.liquidity;
    return {
      vm,
      selector,
      cifra: formatMoney(1_234_567, moneda, 0),
      liquidez: { saldo: balance, moneda: currency, conSaldoInicial: hasOpening },
    };
  },
  recurrentes: async (mes?: string) => {
    await loadBaseView();
    const datos = await getFlujoRecurrentesV2(mes, "/m/recurrentes");
    return { datos, cifra: formatMoney(1_234_567, datos.moneda, 0) };
  },
};
const cifra = (p: Record<string, unknown>) => (p.fmt as (n: number) => string)(1_234_567);
const AHORA = {
  resumen: async (mes?: string) => {
    const p = propsDe(await Resumen({ searchParams: Promise.resolve({ mes }) }), FlujoResumenV2)!;
    return { vm: p.vm, selector: p.selector, cifra: cifra(p), liquidez: p.liquidez };
  },
  recurrentes: async (mes?: string) => {
    const p = propsDe(
      await Recurrentes({ searchParams: Promise.resolve({ mes }) }),
      FlujoRecurrentesV2,
    )!;
    return { datos: p.datos, cifra: cifra(p) };
  },
};

async function correr(camino: () => Promise<unknown>, datos: Record<string, Fila[]>) {
  const base: Base = supabaseEnMemoria(datos, { id: U });
  f.base = base;
  const pantalla = await camino();
  await asentar();
  return { pantalla, base };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T18:00:00Z") });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-sintetica");
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
  vi.stubEnv("MOBILE_DEMO_PREVIEW", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const PANTALLAS = ["resumen", "recurrentes"] as const;
const MESES = [undefined, "2026-11"];

describe.each(PANTALLAS)("Flujo · %s: antes y ahora", (pantalla) => {
  describe.each(MESES)("mes pedido: %s", (mes) => {
    it("con el mes SIN materializar: misma pantalla, mismas escrituras y misma base", async () => {
      const antes = await correr(() => ANTES[pantalla](mes), SIN_MATERIALIZAR);
      const ahora = await correr(() => AHORA[pantalla](mes), SIN_MATERIALIZAR);
      expect(ahora.pantalla).toEqual(antes.pantalla);
      expect(ahora.base.escrituras).toEqual(antes.base.escrituras);
      expect(ahora.base.tablas).toEqual(antes.base.tablas);
      // Y hubo de todo que materializar: no se comparan dos caminos vacíos.
      const nuevas = ahora.base.tablas.budget_items!.filter((b) => b.period_month === 12);
      expect(nuevas.map((b) => b.name).sort()).toEqual([
        "Aporte — Viaje",
        "Comida",
        "Internet",
        "Pago — Tarjeta",
        "Prima — Seguro de vida (Seguros X)",
        "Salario",
        "Vivienda",
      ]);
      expect(ahora.base.tablas.budget_items!.some((b) => b.id === "nov-huerfana")).toBe(false);
    });

    it("con el mes YA materializado: lo mismo, y la única escritura es la foto", async () => {
      const { base } = await correr(() => ANTES[pantalla](mes), SIN_MATERIALIZAR);
      const listo = structuredClone(base.tablas);
      const antes = await correr(() => ANTES[pantalla](mes), listo);
      const ahora = await correr(() => AHORA[pantalla](mes), listo);
      expect(ahora.pantalla).toEqual(antes.pantalla);
      expect(ahora.base.escrituras).toEqual(antes.base.escrituras);
      expect(ahora.base.escrituras.map((e) => `${e.verbo} ${e.tabla}`)).toEqual([
        "upsert monthly_snapshots",
      ]);
      expect(ahora.base.tablas).toEqual(listo);
      // El motivo del cambio.
      expect(ahora.base.lecturas.length).toBeLessThan(antes.base.lecturas.length);
    });
  });
});

describe("la foto del mes anterior", () => {
  it.each(PANTALLAS)("%s guarda la correcta, ya sin la línea huérfana", async (pantalla) => {
    const { base } = await correr(() => AHORA[pantalla](), SIN_MATERIALIZAR);
    expect(base.tablas.monthly_snapshots).toEqual([expect.objectContaining(FOTO_DE_NOVIEMBRE)]);
    // Va última: primero termina de escribirse el presupuesto del que sale.
    expect(base.escrituras.at(-1)?.tabla).toBe("monthly_snapshots");
  });

  describe.each(["error", "lanza"] as const)("si fallan las lecturas de la vista (%s)", (modo) => {
    it.each(PANTALLAS)("%s: la foto guardada es la correcta, no una a medias", async (pantalla) => {
      const base = supabaseEnMemoria(SIN_MATERIALIZAR, { id: U });
      f.base = base;
      const falladas = new Set<string>();
      // Cae todo lo que lee la pantalla de movimientos, presupuesto y liquidez, menos lo que la
      // propia foto lee de noviembre. La materialización lee de otras tablas, o por mes.
      base.fallas.lectura = (tabla, filtros) => {
        const deLaVista =
          tabla === "liquidity_ledger" ||
          (tabla === "transactions" &&
            !(
              filtros.includes("occurred_on>=2026-11-01") &&
              filtros.includes("occurred_on<=2026-11-30")
            ));
        if (deLaVista) falladas.add(tabla);
        return deLaVista && modo;
      };
      const salio = await AHORA[pantalla]().then(
        () => true,
        () => false,
      );
      await asentar();
      expect(falladas.size).toBeGreaterThan(0);
      if (pantalla === "resumen") expect(salio).toBe(modo === "error");
      expect(base.tablas.monthly_snapshots).toEqual([expect.objectContaining(FOTO_DE_NOVIEMBRE)]);
    });
  });

  it.each(["error", "lanza"] as const)(
    "si falla una lectura de la propia foto (%s), queda lo mismo que antes",
    async (modo) => {
      const fotos = [];
      for (const camino of [ANTES.resumen, AHORA.resumen]) {
        const base = supabaseEnMemoria(SIN_MATERIALIZAR, { id: U });
        f.base = base;
        base.fallas.lectura = (tabla, filtros) =>
          tabla === "budget_items" &&
          filtros.includes("period_month=11") &&
          !filtros.some((x) => x.startsWith("type=")) &&
          modo;
        await camino().catch(() => null);
        await asentar();
        fotos.push(base.tablas.monthly_snapshots ?? null);
      }
      expect(fotos[1]).toEqual(fotos[0]);
    },
  );
});

describe("la sesión y las demás pantallas", () => {
  it.each(PANTALLAS)("%s sin sesión: redirige sin leer ni escribir", async (pantalla) => {
    const base = supabaseEnMemoria(SIN_MATERIALIZAR, null);
    f.base = base;
    const err = (await AHORA[pantalla]().catch((e: unknown) => e)) as { digest?: string };
    await asentar();
    expect(err.digest).toMatch(/^NEXT_REDIRECT;.*;\/login;/);
    expect([base.lecturas, base.escrituras]).toEqual([[], []]);
  });

  it("«Administrar» y el shell v2 apagado siguen con la vista completa", async () => {
    for (const [shell, administrar] of [
      ["1", "1"],
      ["0", undefined],
    ] as const) {
      vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", shell);
      const { pantalla } = await correr(
        () => Resumen({ searchParams: Promise.resolve({ administrar }) }),
        SIN_MATERIALIZAR,
      );
      expect(propsDe(pantalla as ReactNode, FlujoResumenV2)).toBeNull();
    }
  });
});
