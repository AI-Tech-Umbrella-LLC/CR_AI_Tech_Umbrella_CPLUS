/**
 * Día de pago (`@/lib/dia-de-pago/reparto`): la cuenta. Lo que hay que demostrar: que lo sugerido
 * nunca se pasa del ingreso, que sigue el orden sobres → fondos → metas, que cada monto queda en la
 * moneda de su destino y que solo se guardan los aportes.
 */
import { describe, expect, it } from "vitest";

import {
  aportesARegistrar,
  equivale,
  estadoDelReparto,
  faltaDelAporte,
  faltaDelSobre,
  separarPorConversion,
  sugerirReparto,
  type Destino,
} from "@/lib/dia-de-pago/reparto";

const TASAS = { USD: 1, CRC: 500, EUR: 0.9 };
const destino = (o: Partial<Destino> & Pick<Destino, "id" | "tipo">): Destino => ({
  nombre: o.id,
  moneda: "CRC",
  plan: o.falta ?? 0,
  falta: 0,
  aportes: [],
  ...o,
});
const crc = (monto: number) => ({ monto, moneda: "CRC" });

const COMIDA = destino({ id: "comida", tipo: "sobre", falta: 200_000 });
const CASA = destino({ id: "casa", tipo: "sobre", falta: 100_000 });
const EMERGENCIA = destino({ id: "emergencia", tipo: "fondo", falta: 50_000 });
const VIAJE = destino({ id: "viaje", tipo: "meta", falta: 40_000 });
const TODOS = [VIAJE, COMIDA, EMERGENCIA, CASA];

describe("cuánto falta", () => {
  it("a un sobre, su límite menos lo gastado; sin límite o pasado, nada", () => {
    expect(faltaDelSobre(200_000, 50_000)).toBe(150_000);
    expect(faltaDelSobre(200_000, 250_000)).toBe(0);
    expect(faltaDelSobre(0, 10_000)).toBe(0);
    // Un sobre con devoluciones de más no pide más que su límite.
    expect(faltaDelSobre(200_000, -5_000)).toBe(200_000);
  });

  it("a un fondo o una meta, lo que falta del aporte del mes", () => {
    const base = { aporteMensual: 50_000, aportadoEsteMes: 0, ahorrado: 0, objetivo: 1_000_000 };
    expect(faltaDelAporte(base)).toBe(50_000);
    expect(faltaDelAporte({ ...base, aportadoEsteMes: 30_000 })).toBe(20_000);
    expect(faltaDelAporte({ ...base, aportadoEsteMes: 80_000 })).toBe(0);
    expect(faltaDelAporte({ ...base, aporteMensual: 0 })).toBe(0);
  });

  it("la última cuota no pasa del objetivo, y sin objetivo no hay tope", () => {
    const base = { aporteMensual: 50_000, aportadoEsteMes: 0, ahorrado: 990_000 };
    expect(faltaDelAporte({ ...base, objetivo: 1_000_000 })).toBe(10_000);
    expect(faltaDelAporte({ ...base, objetivo: 0 })).toBe(50_000);
  });
});

describe("el reparto sugerido", () => {
  it("si alcanza, cada uno recibe lo que le falta y el resto queda sin asignar", () => {
    const montos = sugerirReparto(crc(500_000), TODOS, TASAS);
    expect(montos).toEqual({ comida: 200_000, casa: 100_000, emergencia: 50_000, viaje: 40_000 });
    expect(estadoDelReparto(crc(500_000), TODOS, montos, TASAS)).toEqual({
      porGrupo: { sobre: 300_000, fondo: 50_000, meta: 40_000 },
      asignado: 390_000,
      queda: 110_000,
      exceso: 0,
    });
  });

  it("ingreso menor que lo sugerido: los sobres primero, en proporción, y nada para los demás", () => {
    const montos = sugerirReparto(crc(150_000), TODOS, TASAS);
    expect(montos).toEqual({ comida: 100_000, casa: 50_000 });
    expect(estadoDelReparto(crc(150_000), TODOS, montos, TASAS).queda).toBe(0);
  });

  it("si alcanza para los sobres y no para el resto, el fondo recibe lo que queda", () => {
    const montos = sugerirReparto(crc(330_000), TODOS, TASAS);
    expect(montos).toEqual({ comida: 200_000, casa: 100_000, emergencia: 30_000 });
  });

  it("sin fondos ni metas reparte a los sobres; sin presupuesto, a los fondos y metas", () => {
    expect(sugerirReparto(crc(500_000), [COMIDA, CASA], TASAS)).toEqual({
      comida: 200_000,
      casa: 100_000,
    });
    expect(sugerirReparto(crc(60_000), [EMERGENCIA, VIAJE], TASAS)).toEqual({
      emergencia: 50_000,
      viaje: 10_000,
    });
  });

  it("sin destinos, sin nada que cubrir o con ingreso cero no propone nada", () => {
    expect(sugerirReparto(crc(500_000), [], TASAS)).toEqual({});
    expect(sugerirReparto(crc(500_000), [destino({ id: "x", tipo: "meta" })], TASAS)).toEqual({});
    expect(sugerirReparto(crc(0), TODOS, TASAS)).toEqual({});
  });

  it("al redondear no se pierde ni se pasa: tres partes iguales de ₡100.000", () => {
    const tres = ["a", "b", "c"].map((id) => destino({ id, tipo: "meta", falta: 70_000 }));
    const montos = sugerirReparto(crc(100_000), tres, TASAS);
    expect(Object.values(montos).every(Number.isInteger)).toBe(true);
    expect(Object.values(montos).reduce((s, n) => s + n, 0)).toBe(100_000);
  });

  it("una cuota con céntimos se cubre completa, con sus céntimos", () => {
    const d = destino({ id: "a", tipo: "meta", falta: 83_333.33 });
    expect(sugerirReparto(crc(100_000), [d], TASAS)).toEqual({ a: 83_333.33 });
  });

  it("nunca se pasa del ingreso, con montos y monedas de todo tipo", () => {
    const monedas = ["CRC", "USD", "EUR"];
    let semilla = 7;
    const azar = () => (semilla = (semilla * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (let i = 0; i < 400; i++) {
      const destinos = Array.from({ length: 1 + Math.floor(azar() * 8) }, (_, j) => {
        const moneda = monedas[Math.floor(azar() * 3)]!;
        const falta = Math.round(azar() * (moneda === "CRC" ? 40_000_000 : 80_000)) / 100;
        return destino({
          id: `d${j}`,
          tipo: (["sobre", "fondo", "meta"] as const)[j % 3]!,
          moneda,
          falta,
        });
      });
      const moneda = monedas[i % 3]!;
      const ingreso = { moneda, monto: Math.round(azar() * (moneda === "CRC" ? 1e8 : 2e5)) / 100 };
      const montos = sugerirReparto(ingreso, destinos, TASAS);
      expect(estadoDelReparto(ingreso, destinos, montos, TASAS).exceso).toBe(0);
      for (const d of destinos) expect(montos[d.id] ?? 0).toBeLessThanOrEqual(d.falta);
    }
  });
});

describe("dos monedas", () => {
  const EN_DOLARES = destino({ id: "viaje-usd", tipo: "meta", moneda: "USD", falta: 100 });

  it("un ingreso en colones a una meta en dólares: el aporte va en dólares", () => {
    const montos = sugerirReparto(crc(80_000), [EN_DOLARES], TASAS);
    expect(montos).toEqual({ "viaje-usd": 100 });
    expect(estadoDelReparto(crc(80_000), [EN_DOLARES], montos, TASAS).queda).toBe(30_000);
  });

  it("si no alcanza, en dólares con centavos y sin pasarse", () => {
    const montos = sugerirReparto(crc(12_345), [EN_DOLARES], TASAS);
    expect(montos).toEqual({ "viaje-usd": 24.69 });
    expect(estadoDelReparto(crc(12_345), [EN_DOLARES], montos, TASAS)).toMatchObject({
      queda: 0,
      exceso: 0,
    });
  });

  it("un ingreso en dólares a un sobre en colones: el monto va en colones", () => {
    const montos = sugerirReparto({ monto: 100, moneda: "USD" }, [COMIDA], TASAS);
    expect(montos).toEqual({ comida: 50_000 });
  });

  it("sin tasa no hay equivalencia, y ese destino no se ofrece ni se cuenta como si fuera igual", () => {
    expect(equivale(100, "GBP", "CRC", TASAS)).toBeNull();
    expect(equivale(1, "BTC", "BTC", TASAS)).toBeNull();
    const enLibras = destino({ id: "libras", tipo: "meta", moneda: "GBP", falta: 100 });
    const r = separarPorConversion(crc(1), [COMIDA, enLibras], TASAS);
    expect(r.repartibles).toEqual([COMIDA]);
    expect(r.sinConversion).toEqual([enLibras]);
  });
});

describe("no pasarse del ingreso", () => {
  it("dice por cuánto se pasó, y un céntimo cuenta", () => {
    expect(estadoDelReparto(crc(100_000), [VIAJE], { viaje: 120_000 }, TASAS)).toMatchObject({
      queda: 0,
      exceso: 20_000,
    });
    expect(estadoDelReparto(crc(100), [VIAJE], { viaje: 100.01 }, TASAS).exceso).toBe(0.01);
  });
});

describe("lo que se guarda", () => {
  it("un aporte por fondo o meta con monto, en su moneda; los sobres no", () => {
    const meta = { ...VIAJE, moneda: "USD", aportes: [{ id: "t1", monto: 5, moneda: "USD" }] };
    expect(
      aportesARegistrar([COMIDA, EMERGENCIA, meta], { comida: 100, emergencia: 0, viaje: 12.5 }),
    ).toEqual([{ id: "viaje", nombre: "viaje", monto: 12.5, moneda: "USD", previos: ["t1"] }]);
  });
});
