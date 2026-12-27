/**
 * Contrato de los planes nuevos (Essential, Essential+, Pro y Max) junto a los anteriores
 * (Esencial+, Pro+, Max+): qué permite cada uno, cuántas cuentas da, cuánto rinde y cuáles se
 * venden según la bandera.
 */
import { describe, it, expect } from "vitest";
import {
  can,
  HOUSEHOLD_MEMBER_LIMITS,
  PAID_PLANS,
  PLAN_BENEFITS,
  PLAN_LABEL,
  PLAN_PRICE_REFERIDO,
  PLAN_PRICE_USD,
  PLAN_PROMISE,
  PLAN_RANK,
  PLAN_SEATS,
  planesEnVenta,
  esPlanEnVenta,
  precioPara,
  PERIODOS,
  type Plan,
} from "@/lib/plan";
import { consultasAlMes } from "@/lib/planes/vitrina";
import { PLAN_SCAN_LIMITS, PLAN_TOKEN_LIMITS, scanLimit } from "@/lib/ai/limits";

const NUEVOS = ["ess", "essplus", "progrupo", "wealth"] as const;

describe("feature «crecimiento»", () => {
  const esperado: Record<Plan, boolean> = {
    ninguno: false,
    ess: false,
    essplus: false,
    esencial: true,
    pro: true,
    max: true,
    progrupo: true,
    wealth: true,
  };
  for (const [plan, valor] of Object.entries(esperado) as [Plan, boolean][]) {
    it(`${plan} → ${valor}`, () => {
      expect(can(plan, "crecimiento")).toBe(valor);
    });
  }
});

describe("features de los planes nuevos", () => {
  it("los cuatro tienen chat, recibo, correo y hogar", () => {
    for (const p of NUEVOS) {
      for (const f of ["ai_chat", "receipt_scanner", "email_ingest", "household"] as const) {
        expect(can(p, f), `${p}.${f}`).toBe(true);
      }
    }
  });

  it("simulador y revisiones solo en progrupo y wealth", () => {
    for (const f of ["advanced_simulator", "investment_review", "insurance_review"] as const) {
      expect(NUEVOS.filter((p) => can(p, f))).toEqual(["progrupo", "wealth"]);
    }
  });

  it("experto y marketplace solo en wealth", () => {
    for (const f of ["expert_review", "marketplace"] as const) {
      expect(NUEVOS.filter((p) => can(p, f))).toEqual(["wealth"]);
    }
  });
});

describe("PLAN_SEATS", () => {
  it("cuentas por suscripción, titular incluido", () => {
    expect(PLAN_SEATS).toEqual({
      ninguno: 1,
      esencial: 1,
      pro: 1,
      max: 3,
      ess: 2,
      essplus: 6,
      progrupo: 6,
      wealth: 6,
    });
  });

  it("HOUSEHOLD_MEMBER_LIMITS toma esos valores en los planes nuevos", () => {
    for (const p of NUEVOS) expect(HOUSEHOLD_MEMBER_LIMITS[p]).toBe(PLAN_SEATS[p]);
  });

  it("los planes anteriores no cambian su límite de hogar", () => {
    expect(HOUSEHOLD_MEMBER_LIMITS.ninguno).toBe(1);
    expect(HOUSEHOLD_MEMBER_LIMITS.esencial).toBe(1);
    expect(HOUSEHOLD_MEMBER_LIMITS.pro).toBe(1);
    expect(HOUSEHOLD_MEMBER_LIMITS.max).toBe(3);
  });
});

describe("cupos de los planes nuevos", () => {
  it("PLAN_TOKEN_LIMITS crece de ess a wealth", () => {
    const cupos = NUEVOS.map((p) => PLAN_TOKEN_LIMITS[p]);
    for (let i = 1; i < cupos.length; i++) expect(cupos[i]!).toBeGreaterThan(cupos[i - 1]!);
  });

  it("PLAN_SCAN_LIMITS crece de ess a wealth", () => {
    const cupos = NUEVOS.map((p) => PLAN_SCAN_LIMITS[p]);
    for (let i = 1; i < cupos.length; i++) expect(cupos[i]!).toBeGreaterThan(cupos[i - 1]!);
  });

  it("scanLimit lee la tabla y un plan desconocido no tiene cupo", () => {
    expect(scanLimit("ninguno")).toBe(0);
    expect(scanLimit("pro")).toBe(300);
    expect(scanLimit("wealth")).toBe(1000);
    expect(scanLimit("premium")).toBe(0);
  });
});

describe("planesEnVenta", () => {
  it("bandera apagada: los tres planes de hoy, en orden", () => {
    expect(planesEnVenta(false)).toEqual(["esencial", "pro", "max"]);
  });

  it("bandera encendida: Essential, Essential+, Pro y Max, en ese orden", () => {
    expect(planesEnVenta(true)).toEqual(["ess", "essplus", "progrupo", "wealth"]);
    expect(planesEnVenta(true).map((p) => PLAN_LABEL[p])).toEqual([
      "Essential",
      "Essential+",
      "Pro",
      "Max",
    ]);
  });

  it("van de menor a mayor: por rango, por precio y por cupos", () => {
    for (const v2 of [false, true]) {
      const planes = planesEnVenta(v2);
      for (let i = 1; i < planes.length; i++) {
        const [abajo, arriba] = [planes[i - 1]!, planes[i]!];
        expect(PLAN_RANK[arriba]).toBeGreaterThan(PLAN_RANK[abajo]);
        for (const per of PERIODOS) {
          for (const cod of [false, true]) {
            expect(precioPara(arriba, per, cod)).toBeGreaterThan(precioPara(abajo, per, cod));
          }
        }
        expect(PLAN_TOKEN_LIMITS[arriba]).toBeGreaterThan(PLAN_TOKEN_LIMITS[abajo]);
        expect(scanLimit(arriba)).toBeGreaterThan(scanLimit(abajo));
      }
    }
  });

  it("esPlanEnVenta solo acepta lo que se vende en ese modo", () => {
    expect(esPlanEnVenta("pro", false)).toBe(true);
    expect(esPlanEnVenta("ess", false)).toBe(false);
    expect(esPlanEnVenta("ess", true)).toBe(true);
    expect(esPlanEnVenta("max", true)).toBe(false);
    expect(esPlanEnVenta("wealth", true)).toBe(true);
    expect(esPlanEnVenta("wealth", false)).toBe(false);
    expect(esPlanEnVenta(undefined, false)).toBe(false);
  });

  it("todo lo que se vende es un plan de pago", () => {
    for (const v2 of [false, true]) {
      for (const p of planesEnVenta(v2)) expect(PAID_PLANS).toContain(p);
    }
  });
});

describe("lo que promete Max", () => {
  const texto = [PLAN_PROMISE.wealth, ...PLAN_BENEFITS.wealth].join("\n");

  it("«el doble de consultas que en Pro» es verdad en el cupo y en el texto", () => {
    expect(texto).toContain("Cada persona tiene el doble de consultas que en Pro");
    expect(PLAN_TOKEN_LIMITS.wealth).toBe(2 * PLAN_TOKEN_LIMITS.progrupo);
    expect(Number(consultasAlMes("wealth"))).toBe(2 * Number(consultasAlMes("progrupo")));
  });

  it("no promete lo que no existe: acompañamiento de una persona ni marketplace", () => {
    expect(texto).not.toMatch(/acompañamiento|personalizad|marketplace|expert/i);
  });
});

describe("PLAN_RANK", () => {
  it("no tiene dos planes con el mismo número", () => {
    const numeros = Object.values(PLAN_RANK);
    expect(new Set(numeros).size).toBe(numeros.length);
  });

  it("PAID_PLANS lista los siete planes de pago", () => {
    expect([...PAID_PLANS].sort()).toEqual(
      (Object.keys(PLAN_RANK) as Plan[]).filter((p) => p !== "ninguno").sort(),
    );
  });
});

describe("precios de los planes nuevos", () => {
  it("lista: los mismos precios que Stripe y las tiendas", () => {
    expect(PLAN_PRICE_USD.ess).toEqual({ mensual: 14.99, anual: 149.99 });
    expect(PLAN_PRICE_USD.essplus).toEqual({ mensual: 24.99, anual: 249.99 });
    expect(PLAN_PRICE_USD.progrupo).toEqual({ mensual: 99.99, anual: 799.99 });
    expect(PLAN_PRICE_USD.wealth).toEqual({ mensual: 169.99, anual: 999.99 });
  });

  it("ninguno pasa el tope de precio de las tiendas", () => {
    for (const p of PAID_PLANS) {
      for (const per of PERIODOS) expect(PLAN_PRICE_USD[p][per]).toBeLessThanOrEqual(999.99);
    }
  });

  it("el anual de lista es menor que doce mensuales", () => {
    for (const p of NUEVOS) {
      expect(PLAN_PRICE_USD[p].anual, p).toBeLessThan(PLAN_PRICE_USD[p].mensual * 12);
    }
  });

  it("el anual con código es menor que el anual de lista", () => {
    for (const p of NUEVOS) {
      expect(PLAN_PRICE_REFERIDO[p].anual, p).toBeLessThan(PLAN_PRICE_USD[p].anual);
    }
  });

  it("los planes anteriores no cambian de precio", () => {
    expect(PLAN_PRICE_USD.esencial).toEqual({ mensual: 16.99, anual: 159.99 });
    expect(PLAN_PRICE_USD.pro).toEqual({ mensual: 33.99, anual: 319.99 });
    expect(PLAN_PRICE_USD.max).toEqual({ mensual: 46.99, anual: 449.99 });
  });

  it("con código de referido", () => {
    expect(PLAN_PRICE_REFERIDO).toEqual({
      ess: { mensual: 13.49, anual: 134.99 },
      essplus: { mensual: 22.49, anual: 224.99 },
      progrupo: { mensual: 89.99, anual: 719.99 },
      wealth: { mensual: 152.99, anual: 899.99 },
    });
  });

  it("el precio con código siempre es menor que el de lista", () => {
    for (const p of NUEVOS) {
      for (const per of PERIODOS) {
        expect(PLAN_PRICE_REFERIDO[p][per]).toBeLessThan(PLAN_PRICE_USD[p][per]);
      }
    }
  });
});

describe("precioPara", () => {
  it("sin código: el de lista, en todos los planes", () => {
    for (const p of PAID_PLANS) {
      for (const per of PERIODOS) expect(precioPara(p, per, false)).toBe(PLAN_PRICE_USD[p][per]);
    }
  });

  it("con código: el de referido en los planes nuevos", () => {
    for (const p of NUEVOS) {
      for (const per of PERIODOS) {
        expect(precioPara(p, per, true)).toBe(PLAN_PRICE_REFERIDO[p][per]);
      }
    }
  });

  it("con código en un plan anterior: el de lista (no tiene precio de referido)", () => {
    for (const p of ["esencial", "pro", "max"] as const) {
      for (const per of PERIODOS) expect(precioPara(p, per, true)).toBe(PLAN_PRICE_USD[p][per]);
    }
  });
});
