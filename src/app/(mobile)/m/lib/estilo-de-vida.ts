/**
 * Patrimonio · Libertad de `/m` v2: definir el estilo de vida deseado (el gasto mensual de la vida
 * que se quiere vivir, el insumo del número de libertad) desde su hoja. Puro; la misma regla de
 * `DefineLifestyleSheet`: un importe libre, en la moneda que la persona elija (por omisión la
 * principal), entero y mayor a cero.
 */
import { parseMonto } from "@/lib/parse-monto";

/** Las monedas que se ofrecen (las de `SUPPORTED_CURRENCIES`, sin BTC). */
export const MONEDAS_DEL_ESTILO = ["CRC", "USD", "EUR", "MXN", "COP", "GBP"] as const;

export type EstiloDeVida = {
  /** El ya definido, con su moneda; `null` si todavía no. */
  actual: { amount: number; currency: string } | null;
  /** La moneda principal de la cuenta, para cuando no hay uno definido. */
  monedaPrincipal: string;
};

export function estiloInicial(e: EstiloDeVida): { monto: string; moneda: string } {
  return {
    monto: e.actual && e.actual.amount > 0 ? String(Math.round(e.actual.amount)) : "",
    moneda: e.actual?.currency ?? e.monedaPrincipal,
  };
}

export function montoDelEstilo(
  texto: string,
): { ok: true; monto: number } | { ok: false; error: string } {
  const n = parseMonto(texto);
  if (n === undefined || !(n > 0))
    return { ok: false, error: "Escribí un monto mensual mayor a 0." };
  return { ok: true, monto: Math.round(n) };
}
