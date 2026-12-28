import { convertCurrency, isCryptoCurrency } from "@/lib/fx";
import type { SetupFund, SetupSnapshot } from "@/modules/setup/types";

/** Los centavos que se guardan: 2, o 8 en cripto. Solo para lo que se convirtió. */
function redondear(monto: number, moneda: string): number {
  return Number(monto.toFixed(isCryptoCurrency(moneda) ? 8 : 2));
}

/**
 * El dimensionado de un fondo, en la moneda en que ese fondo está guardado.
 *
 * El dimensionado llega en la moneda principal (`snapshot.currency`) y el fondo puede vivir en otra.
 * Guardar el objetivo tal cual, rotulado con la del fondo, convertía ₡500.000 en $500.000. Se
 * convierte siempre desde el dimensionado y nunca desde lo ya guardado: guardar dos veces da lo mismo.
 *
 * Las tasas son las del snapshot, las mismas con las que se dimensionó. Sin una de las dos no se
 * inventa un monto: `null`, y el fondo no se guarda. Con una sola moneda devuelve el mismo fondo.
 */
export function fondoEnSuMoneda(
  fondo: SetupFund,
  moneda: string,
  { currency: principal, rates }: Pick<SetupSnapshot, "currency" | "rates">,
): SetupFund | null {
  if (moneda === principal) return fondo;
  if (!rates[principal] || !rates[moneda]) return null;
  const convertir = (monto: number) =>
    redondear(convertCurrency(monto, principal, moneda, rates), moneda);
  return {
    ...fondo,
    target: convertir(fondo.target),
    current: convertir(fondo.current),
    gap: convertir(fondo.gap),
    recommendedMonthly: convertir(fondo.recommendedMonthly),
  };
}
