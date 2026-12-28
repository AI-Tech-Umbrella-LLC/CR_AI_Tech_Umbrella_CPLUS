/**
 * Configurar · Defensa: el objetivo y el aporte de un fondo se guardan en la moneda del fondo. El
 * dimensionado llega en la principal; antes se escribía tal cual con la moneda del fondo, y un
 * objetivo de ₡500.000 quedaba en $500.000. Se monta el asistente de verdad. Todo inventado.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  editar: vi.fn(async (_id: string, _carga: Record<string, unknown>) => ({ ok: true })),
  crear: vi.fn(async (_carga: Record<string, unknown>) => ({ ok: true })),
  /** Los formularios y los campos de monto, en el orden en que se pintan. */
  enviar: [] as (() => unknown)[],
  campos: [] as { value: number | null; currency: string }[],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/control/api/actions", () => ({
  addGoalAction: h.crear,
  editGoalAction: h.editar,
}));
vi.mock("@/modules/wealth/api/actions", () => ({}));
vi.mock("@/modules/setup/components/setup-wizard", () => ({
  SetupWizard: ({ steps }: { steps: { id: string; render: () => ReactNode }[] }) =>
    steps.map((s) => <section key={s.id}>{s.render()}</section>),
}));
vi.mock("@/modules/setup/components/setup-fields", async (real) => ({
  ...(await real<object>()),
  MoneyInput: (p: { value: number | null; currency: string }) => {
    h.campos.push(p);
    return <i>{`[campo ${p.currency} ${p.value}]`}</i>;
  },
  InlineForm: ({ onSubmit }: { onSubmit: () => unknown }) => {
    h.enviar.push(onSubmit);
    return null;
  },
}));

import { DefensaWizard } from "@/modules/setup/components/wizards/defensa-wizard";
import { fondoEnSuMoneda } from "@/modules/setup/engine/fondo-en-su-moneda";
import type { SetupFund, SetupGoal, SetupSnapshot } from "@/modules/setup/types";

const TASAS = { USD: 1, CRC: 500 };

const fondo = (target: number, current: number): SetupFund => ({
  target,
  current,
  gap: target - current,
  progressPct: current / target,
  covered: false,
  recommendedMonthly: (target - current) / 12,
  registered: true,
});
const meta = (o: Partial<SetupGoal> = {}): SetupGoal => ({
  id: "g1",
  name: "Mi colchón",
  kind: "meta",
  goalType: "defensa:fondo_emergencia",
  targetAmount: 0,
  currentAmount: 0,
  monthlyContribution: 0,
  recurrence: "ninguna",
  currency: "CRC",
  ...o,
});
const foto = (o: Partial<SetupSnapshot>): SetupSnapshot =>
  ({
    currency: "CRC",
    rates: TASAS,
    goals: [],
    policies: [],
    emergency: null,
    peace: null,
    essentialMonthly: 0,
    ...o,
  }) as unknown as SetupSnapshot;

/** Abre el asistente y guarda el primer fondo que se pueda guardar. */
function abrir(snapshot: SetupSnapshot) {
  h.enviar.length = 0;
  h.campos.length = 0;
  const html = renderToStaticMarkup(
    <DefensaWizard snapshot={snapshot} exitHref="/" conSeguros={false} />,
  );
  return { html, guardar: () => h.enviar[0]!() };
}
const loGuardado = () => h.editar.mock.calls.at(-1)![1];

beforeEach(() => vi.clearAllMocks());

describe("con una sola moneda, todo igual", () => {
  // 380.001 / 12 no da redondo: el aporte sugerido tampoco se redondea.
  const emergency = fondo(500_001, 120_000);

  it("muestra y guarda el dimensionado tal cual, sin aviso de conversión", () => {
    const goals = [meta({ currentAmount: 120_000, monthlyContribution: 20_000 })];
    const { html, guardar } = abrir(foto({ emergency, goals }));
    expect(html).toContain("₡120.000 de ₡500.001");
    expect(html).toContain("Te faltan ₡380.001.");
    expect(html).toContain("Usar ₡31.667");
    expect(html).toContain("[campo CRC 20000]");
    expect(html).not.toContain("tipo de cambio");
    guardar();
    expect(h.editar.mock.calls).toEqual([
      [
        "g1",
        {
          name: "Mi colchón",
          kind: "meta",
          goalType: "defensa:fondo_emergencia",
          targetAmount: 500_001,
          currentAmount: 120_000,
          monthlyContribution: 20_000,
          currency: "CRC",
          recurrence: "ninguna",
        },
      ],
    ]);
  });

  it("un fondo nuevo nace en la principal, con el aporte sugerido sin tocar", () => {
    abrir(foto({ emergency })).guardar();
    expect(h.crear.mock.calls[0]![0]).toMatchObject({
      targetAmount: 500_001,
      monthlyContribution: 380_001 / 12,
      currency: "CRC",
    });
  });

  it("no depende de las tasas", () => {
    expect(fondoEnSuMoneda(emergency, "CRC", { currency: "CRC", rates: {} })).toBe(emergency);
  });
});

describe("con el fondo en otra moneda", () => {
  it("fondo en dólares, principal en colones", () => {
    const goals = [meta({ currency: "USD", currentAmount: 240, monthlyContribution: 35.5 })];
    const { html, guardar } = abrir(foto({ emergency: fondo(500_000, 120_000), goals }));
    expect(html).toContain("$240 de $1.000");
    expect(html).toContain("Te faltan $760.");
    expect(html).toContain("Usar $63");
    expect(html).not.toContain("₡");
    // El aporte ya estaba en la moneda del fondo: no se convierte, se rotula bien.
    expect(html).toContain("[campo USD 35.5]");
    expect(html).toContain("Este fondo está en USD.");
    guardar();
    expect(loGuardado()).toMatchObject({
      targetAmount: 1_000,
      currentAmount: 240,
      monthlyContribution: 35.5,
      currency: "USD",
    });
  });

  it("fondo en colones, principal en dólares", () => {
    const goals = [meta({ currentAmount: 120_000, monthlyContribution: 20_000 })];
    const snapshot = foto({ currency: "USD", emergency: fondo(1_000, 240), goals });
    const { html, guardar } = abrir(snapshot);
    expect(html).toContain("₡120.000 de ₡500.000");
    expect(html).toContain("Usar ₡31.667");
    expect(html).not.toContain("$");
    guardar();
    expect(loGuardado()).toMatchObject({
      targetAmount: 500_000,
      monthlyContribution: 20_000,
      currency: "CRC",
    });
  });

  it("el fondo de paz pasa por lo mismo", () => {
    const peace = { ...fondo(3_000_000, 0), months: 3, blockedByEmergency: false };
    const goals = [meta({ id: "g2", goalType: "defensa:fondo_paz", currency: "USD" })];
    abrir(foto({ peace, goals })).guardar();
    expect(h.editar.mock.calls[0]![0]).toBe("g2");
    expect(loGuardado()).toMatchObject({ targetAmount: 6_000, currency: "USD" });
  });

  it("guardar dos veces seguidas no vuelve a convertir", () => {
    const emergency = fondo(500_000, 120_000);
    const antes = meta({ currency: "USD", currentAmount: 240, monthlyContribution: 35.5 });
    abrir(foto({ emergency, goals: [antes] })).guardar();
    const primera = loGuardado();
    // Lo que se relee después de guardar.
    abrir(foto({ emergency, goals: [{ ...antes, ...primera } as SetupGoal] })).guardar();
    expect(h.editar).toHaveBeenCalledTimes(2);
    expect(loGuardado()).toEqual(primera);
  });

  it("lo convertido se guarda con centavos, no con una cola de decimales", () => {
    const f = fondoEnSuMoneda(fondo(1_234_567, 0), "USD", { currency: "CRC", rates: TASAS })!;
    expect([f.target, f.recommendedMonthly]).toEqual([2_469.13, 205.76]);
  });

  it.each<Record<string, number>>([{}, { CRC: 500 }, { USD: 1 }])(
    "sin la tasa (%o) no se guarda nada",
    (rates) => {
      const goals = [meta({ currency: "USD" })];
      const { html } = abrir(foto({ rates, emergency: fondo(500_000, 0), goals }));
      expect(html).toContain("No pudimos convertir el objetivo a USD, la moneda de este fondo.");
      expect(h.enviar).toHaveLength(0);
    },
  );
});
