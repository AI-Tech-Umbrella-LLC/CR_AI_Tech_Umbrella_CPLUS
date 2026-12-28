import { formatMoney } from "@/lib/format";
import { isCryptoCurrency } from "@/lib/fx";

/**
 * El importe de UN movimiento, como lo cobró el banco: con centavos si los tiene ($123,45) y sin
 * ellos si es redondo ($3.000). Colones y pesos colombianos van siempre enteros. Los totales siguen
 * con `formatMoney`. Vive acá y no en `lib/format` por el peso: allá la cargarían también las
 * páginas que no muestran movimientos.
 */
export function formatMovimiento(amount: number, currency: string): string {
  if (isCryptoCurrency(currency)) return formatMoney(amount, currency);
  const entera = currency === "CRC" || currency === "COP";
  return formatMoney(amount, currency, entera || Math.round(amount * 100) % 100 === 0 ? 0 : 2);
}
