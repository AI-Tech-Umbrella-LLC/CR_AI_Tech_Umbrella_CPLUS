/**
 * Saldo de una deuda. Puro: se prueba sin BD.
 *
 * `debts.balance` guarda un ANCLA: lo que se debía antes de los pagos registrados en la app. Lo que
 * se debe hoy es el ancla menos el capital de esos pagos. Toda pantalla tiene que mostrar este
 * mismo número, así que se calcula acá y en ningún otro lado.
 *
 * LA TASA ES LA GUARDADA EN LA DEUDA, nunca la del índice de hoy. Si la hipoteca es variable y la
 * TBP baja, eso cambia lo que falta pagar, no los intereses de los meses que ya pasaron. Aplicar la
 * tasa de hoy a los pagos viejos hacía que Planes y Patrimonio dieran dos saldos de la misma deuda.
 *
 * EL MONTO ORIGINAL NO ENTRA. Es cuánto prestó el banco, y sirve para la barra de avance. Quien
 * registra un préstamo a medio pagar (original 10 millones, saldo 6) debe 6: arrancar del original
 * hacía que el primer pago le devolviera el saldo a casi 10.
 */
import {
  ordenDePagos,
  recomputeFromPayments,
  type PaymentRecord,
} from "@/modules/control/engine/amortization";

type DeudaConAncla = { balance: number; saldoAncla?: number; apr: number | null };

export function saldoDeHoy(deuda: DeudaConAncla, pagos: PaymentRecord[]): number {
  const ancla = deuda.saldoAncla ?? deuda.balance;
  if (pagos.length === 0) return ancla;
  return recomputeFromPayments({ balance: ancla, apr: deuda.apr ?? 0 }, pagos).currentBalance;
}

/**
 * El ancla que hace que `saldoDeHoy` dé exactamente `saldo` con esos pagos: la cuenta al revés, del
 * último pago al primero. Es lo que hay que guardar cuando la persona corrige el «Saldo actual» de
 * una deuda que ya tiene pagos; guardar el saldo tal cual los descontaría otra vez.
 */
export function anclaParaSaldo(saldo: number, apr: number | null, pagos: PaymentRecord[]): number {
  const r = (apr ?? 0) / 100 / 12;
  const alReves = [...pagos].sort((a, b) => ordenDePagos(b, a));
  let ancla = saldo;
  for (const p of alReves) {
    if (p.kind === "extraordinario") {
      ancla += p.amount;
      continue;
    }
    const pagado = p.amount + (p.extraAmount ?? 0);
    // Un pago que no cubre ni el interés no baja el saldo (igual que en el cálculo directo).
    ancla = Math.max(ancla, (ancla + pagado) / (1 + r));
  }
  return Math.round(ancla * 100) / 100;
}
