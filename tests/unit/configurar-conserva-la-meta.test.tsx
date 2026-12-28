/**
 * Guardar un aporte desde Configurar no borra nada más de la meta ni del fondo. `updateGoal`
 * reescribe la fila entera, y los asistentes no le mandaban la fecha, la prioridad, el lugar de la
 * plata, la póliza ni la marca de esencial: quedaban en blanco.
 *
 * Es el recorrido completo: la fila de la base se lee con el servicio de Configurar, se monta el
 * asistente, se guarda, y se mira la fila que escribe el servicio de verdad. Todo inventado.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Fila = Record<string, unknown>;
const h = vi.hoisted(() => ({
  principal: "CRC",
  fila: null as Record<string, unknown> | null,
  escrita: null as Record<string, unknown> | null,
  enviar: [] as { submitLabel: string; onSubmit: () => unknown }[],
}));

/** La base: una sola meta, y la moneda principal. Lo demás está vacío. */
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (tabla: string) => {
      const filas =
        tabla === "savings_goals"
          ? h.fila
            ? [h.fila]
            : []
          : tabla === "user_settings"
            ? [{ primary_currency: h.principal }]
            : [];
      const consulta: object = new Proxy(
        {},
        {
          get: (_, metodo) => {
            if (metodo === "then")
              return (ok: (v: unknown) => unknown) => ok({ data: filas, error: null });
            if (metodo === "maybeSingle" || metodo === "single")
              return async () => ({ data: filas[0] ?? { id: "nueva" }, error: null });
            return (carga: Fila) => {
              if (metodo === "update" || metodo === "insert") h.escrita = carga;
              return consulta;
            };
          },
        },
      );
      return consulta;
    },
  }),
}));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "u1" }),
  requireUser: async () => ({ id: "u1" }),
}));
vi.mock("@/lib/household/active", async (real) => ({
  ...(await real<object>()),
  getActiveHouseholdId: async () => "h1",
  householdMemberIds: async () => ["u1"],
  householdWriteScope: async () => ["u1"],
}));
vi.mock("@/lib/time/user-time", async (real) => ({
  ...(await real<object>()),
  userToday: async () => "2026-12-28",
}));
vi.mock("@/lib/market-data/fx-rates", () => ({ getFxRates: async () => ({ USD: 1, CRC: 500 }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

/** Las acciones, con su validación y su servicio de verdad. */
vi.mock("@/modules/control/api/actions", async () => {
  const { goalInputSchema } = await import("@/modules/control/schemas");
  const { createGoal, updateGoal } = await import("@/modules/control/services/control-service");
  return {
    editGoalAction: (id: string, raw: unknown) => updateGoal(id, goalInputSchema.parse(raw)),
    addGoalAction: (raw: unknown) => createGoal(goalInputSchema.parse(raw)),
  };
});
vi.mock("@/modules/wealth/api/actions", () => ({}));
vi.mock("@/modules/setup/components/setup-wizard", () => ({
  SetupWizard: ({ steps }: { steps: { id: string; render: () => ReactNode }[] }) =>
    steps.map((s) => <section key={s.id}>{s.render()}</section>),
}));
vi.mock("@/modules/setup/components/setup-fields", async (real) => ({
  ...(await real<object>()),
  InlineForm: (p: { submitLabel: string; onSubmit: () => unknown }) => {
    h.enviar.push(p);
    return null;
  },
}));
// «Aporte», en cada meta, abre su editor al tocarlo: acá arranca abierto.
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  const useState = (inicial: unknown) => react.useState(inicial === false ? true : inicial);
  return { ...react, useState, default: { ...react, useState } };
});

import { ControlWizard } from "@/modules/setup/components/wizards/control-wizard";
import { DefensaWizard } from "@/modules/setup/components/wizards/defensa-wizard";
import { getSetupSnapshot } from "@/modules/setup/services/setup-state";

const POLIZA = "11111111-1111-4111-8111-111111111111";
const CATEGORIA = "22222222-2222-4222-8222-222222222222";

const fila = (o: Fila = {}): Fila => ({
  id: "g1",
  name: "Mi colchón",
  goal_type: "defensa:fondo_emergencia",
  kind: "meta",
  target_amount: 500_000,
  current_amount: 120_000,
  monthly_contribution: 20_000,
  currency: "CRC",
  target_date: "2027-06-30",
  priority: "alta",
  status: "saludable",
  recurrence: "ninguna",
  period_amount: null,
  next_reset_on: null,
  default_category_id: null,
  policy_id: POLIZA,
  is_essential: true,
  stored_in: "Cuenta de prueba",
  ...o,
});
const META = { goal_type: null, name: "Marchamo", default_category_id: CATEGORIA };

/** Guarda desde el asistente y devuelve la fila que se escribe en la base. */
async function guardar(que: "Guardar aporte" | "Guardar" | "Crear el fondo"): Promise<Fila> {
  const snapshot = await getSetupSnapshot();
  const Asistente = que === "Guardar" ? ControlWizard : DefensaWizard;
  h.enviar.length = 0;
  renderToStaticMarkup(<Asistente snapshot={snapshot} exitHref="/" />);
  await h.enviar.find((f) => f.submitLabel === que)!.onSubmit();
  return h.escrita!;
}
/** Lo que cambió de la fila; `last_edited_by` se escribe siempre. */
function cambios(antes: Fila, despues: Fila): Fila {
  return Object.fromEntries(
    Object.entries(despues).filter(([k, v]) => k !== "last_edited_by" && v !== antes[k]),
  );
}

const CONSERVADOS = ["target_date", "priority", "stored_in", "policy_id", "is_essential"] as const;

beforeEach(() => Object.assign(h, { principal: "CRC", fila: null, escrita: null }));

describe("«Guardar aporte» de un fondo", () => {
  it.each(CONSERVADOS)("conserva %s", async (campo) => {
    h.fila = fila();
    expect((await guardar("Guardar aporte"))[campo]).toBe(h.fila[campo]);
  });

  it("con una moneda no cambia nada más que lo que se guarda", async () => {
    h.fila = fila();
    expect(cambios(h.fila, await guardar("Guardar aporte"))).toEqual({});
  });

  it("con el fondo en dólares y la principal en colones, tampoco", async () => {
    h.fila = fila({ currency: "USD", target_amount: 1_000, current_amount: 240 });
    expect(cambios(h.fila, await guardar("Guardar aporte"))).toEqual({});
  });

  it("con el fondo en colones y la principal en dólares, tampoco", async () => {
    h.principal = "USD";
    h.fila = fila();
    expect(cambios(h.fila, await guardar("Guardar aporte"))).toEqual({});
  });

  it("lo que estaba vacío sigue vacío", async () => {
    const vacio = { target_date: null, priority: null, stored_in: null, policy_id: null };
    h.fila = fila({ ...vacio, is_essential: false });
    expect(cambios(h.fila, await guardar("Guardar aporte"))).toEqual({});
  });
});

describe("«Guardar» de una meta", () => {
  it.each([...CONSERVADOS, "default_category_id"])("conserva %s", async (campo) => {
    h.fila = fila(META);
    expect((await guardar("Guardar"))[campo]).toBe(h.fila[campo]);
  });

  it.each(["CRC", "USD"])("no cambia nada más, con la principal en %s", async (principal) => {
    h.principal = principal;
    h.fila = fila(META);
    expect(cambios(h.fila, await guardar("Guardar"))).toEqual({});
  });

  it("si se reinicia cada año, conserva el monto del período aunque quede menos por juntar", async () => {
    h.fila = fila({
      ...META,
      recurrence: "anual",
      target_amount: 90_000,
      period_amount: 150_000,
      next_reset_on: "2027-12-01",
    });
    expect(cambios(h.fila, await guardar("Guardar"))).toEqual({});
  });
});

it("un fondo nuevo se crea como siempre", async () => {
  expect(await guardar("Crear el fondo")).toMatchObject({
    name: "Fondo de emergencia",
    goal_type: "defensa:fondo_emergencia",
    target_amount: 500_000,
    current_amount: 0,
    currency: "CRC",
    target_date: null,
    priority: null,
    stored_in: null,
    policy_id: null,
    is_essential: false,
    recurrence: "ninguna",
  });
});
