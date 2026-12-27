/**
 * Una deuda tiene UN saldo. Planes · Deudas mostraba ₡32.002.531 y Patrimonio ₡32.864.047 para las
 * mismas deudas: Planes aplicaba la tasa variable de HOY a los pagos de meses anteriores.
 */
import { describe, expect, it } from "vitest";
import { anclaParaSaldo, saldoDeHoy } from "@/modules/control/engine/saldo-deuda";
import type { PaymentRecord } from "@/modules/control/engine/amortization";

const cuota = (paymentDate: string, amount: number, extraAmount = 0): PaymentRecord => ({
  paymentDate,
  amount,
  extraAmount,
  kind: "ordinario",
});
const abono = (paymentDate: string, amount: number): PaymentRecord => ({
  paymentDate,
  amount,
  kind: "extraordinario",
});

describe("saldoDeHoy", () => {
  it("usa la tasa guardada: no hay forma de pasarle la del índice de hoy", () => {
    expect(saldoDeHoy.length).toBe(2);
    // 1.000.000 al 12 %: 10.000 de interés, 90.000 de capital.
    expect(saldoDeHoy({ balance: 1_000_000, apr: 12 }, [cuota("2026-01-01", 100_000)])).toBe(
      910_000,
    );
  });

  it("un préstamo registrado a medio pagar baja desde lo que se debía, no desde el original", () => {
    // Prestaron 10 millones, se debían 6 al registrarlo. Antes, el primer pago lo dejaba en 9,9.
    const deuda = { balance: 6_000_000, originalAmount: 10_000_000, apr: 0 };
    expect(saldoDeHoy(deuda, [])).toBe(6_000_000);
    expect(saldoDeHoy(deuda, [cuota("2026-01-01", 100_000)])).toBe(5_900_000);
  });

  it("no depende del orden en que la base devuelva los pagos, ni siquiera el mismo día", () => {
    const pagos = [cuota("2026-01-01", 100_000), abono("2026-01-01", 200_000)];
    const deuda = { balance: 1_000_000, apr: 12 };
    expect(saldoDeHoy(deuda, pagos)).toBe(saldoDeHoy(deuda, [...pagos].reverse()));
  });

  it("aplicarlo sobre una deuda que ya trae su saldo de hoy no descuenta los pagos dos veces", () => {
    const pagos = [cuota("2026-01-01", 100_000)];
    const viva = { balance: 910_000, saldoAncla: 1_000_000, apr: 12 };
    expect(saldoDeHoy(viva, pagos)).toBe(910_000);
  });
});

describe("anclaParaSaldo · corregir el «Saldo actual» de una deuda con pagos", () => {
  const historias: [string, number | null, PaymentRecord[]][] = [
    ["sin pagos", 12, []],
    ["cuotas", 12, [cuota("2026-01-01", 100_000), cuota("2026-02-01", 100_000)]],
    ["cuotas con extra y abono", 24, [cuota("2026-01-01", 90_000, 50_000), abono("2026-01-01", 1)]],
    ["sin tasa", null, [cuota("2026-01-01", 100_000)]],
    ["una cuota que no cubre ni el interés", 60, [cuota("2026-01-01", 10)]],
  ];
  it.each(historias)("%s: queda exactamente lo que la persona escribió", (_n, apr, pagos) => {
    for (const saldo of [0, 1, 750_000, 27_639_265.43]) {
      const ancla = anclaParaSaldo(saldo, apr, pagos);
      expect(Math.abs(saldoDeHoy({ balance: ancla, apr }, pagos) - saldo)).toBeLessThan(0.02);
    }
  });

  it("guardar el formulario sin tocar nada no mueve el saldo, tampoco diez veces seguidas", () => {
    const pagos = [cuota("2026-01-01", 100_000), abono("2026-02-01", 50_000)];
    let ancla = 1_000_000;
    const antes = saldoDeHoy({ balance: ancla, apr: 18 }, pagos);
    for (let i = 0; i < 10; i++) {
      ancla = anclaParaSaldo(saldoDeHoy({ balance: ancla, apr: 18 }, pagos), 18, pagos);
    }
    expect(saldoDeHoy({ balance: ancla, apr: 18 }, pagos)).toBeCloseTo(antes, 1);
  });
});
