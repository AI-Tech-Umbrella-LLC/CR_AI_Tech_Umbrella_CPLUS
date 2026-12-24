/**
 * Flujo · Resumen de `/m` v2: fijar el saldo inicial de la liquidez o ajustarla al saldo real de
 * hoy, sin ir a «Presupuesto y liquidez». Puro; la misma regla de `LiquidityManager`: sin saldo
 * inicial se fija (y se elige su moneda); con saldo, se concilia en la moneda principal.
 */
import { parseMonto } from "@/lib/parse-monto";

export type Liquidez = { saldo: number; moneda: string; conSaldoInicial: boolean };

/** Las monedas que se ofrecen al fijar el saldo inicial (las de `SUPPORTED_CURRENCIES`, sin BTC). */
export const MONEDAS_DEL_SALDO = ["CRC", "USD", "EUR", "MXN", "COP", "GBP"] as const;

export function saldoInicialDeLaHoja(l: Liquidez): string {
  return l.conSaldoInicial ? String(Math.round(l.saldo * 100) / 100).replace(".", ",") : "";
}

export function montoDelSaldo(
  texto: string,
): { ok: true; monto: number } | { ok: false; error: string } {
  const n = parseMonto(texto);
  if (n === undefined) return { ok: false, error: "Escribí cuánto tenés hoy." };
  if (n < 0) return { ok: false, error: "El saldo no puede ser negativo." };
  return { ok: true, monto: Math.round(n * 100) / 100 };
}
