/**
 * Planeador PURO del aporte a una posición EXISTENTE. No toca la BD ni React: decide qué
 * números resultan de aportar `amount` a un holding según su tipo. La escritura (merge de
 * costo para cotizados, subida de valor para manuales), su guarda de moneda y el rollback
 * viven en holdings-service; esto es la aritmética aislada, para poder fijarla con un test
 * de multimoneda.
 *
 * Regla de moneda: TODO queda en la moneda del holding — nunca se convierte, igual que la
 * captura del resto del módulo. Un holding en USD produce un plan en USD aunque la moneda
 * principal sea CRC. Convertir aquí sería el bug que la auditoría de moneda ya cerró.
 */
import { posicionCerrada } from "@/lib/finance/posicion-cerrada";
import type { AssetType, Holding, HoldingPerformance } from "@/modules/wealth/types";

/** Cotizados: aportar promedia el costo unitario (más unidades). Manuales/flujo (certificado,
 *  inmueble, bono, fondo, pensión…): aportar sube el valor invertido y el valor actual. */
const QUOTED_TYPES = new Set<AssetType>(["etf", "accion", "cripto"]);

export function isQuotedType(assetType: AssetType): boolean {
  return QUOTED_TYPES.has(assetType);
}

/**
 * Con qué precio se abre el aporte a una cotizada, en la moneda de la posición: el de mercado y, si
 * no hay, el promedio. Aceptar el promedio compraba unidades que nadie vendió a ese precio.
 *
 * Nunca con tres decimales después de un entero («681.123»): el campo de monto los lee como miles.
 */
export function precioSugerido(
  nativa: Pick<Holding, "averageCost" | "currency">,
  /** La misma posición, con sus importes en la moneda principal. */
  posicion: Pick<HoldingPerformance, "averageCost" | "currentPrice" | "priceUnavailable"> | null,
  principal: string,
): { precio: number | undefined; esActual: boolean } {
  const mercado = posicion?.priceUnavailable ? null : posicion?.currentPrice;
  // El promedio está en las dos monedas: de ahí sale el tipo de cambio con que se convirtió.
  const cambio =
    nativa.currency === principal
      ? 1
      : posicion && posicion.averageCost > 0 && nativa.averageCost > 0
        ? nativa.averageCost / posicion.averageCost
        : null;
  if (mercado != null && mercado > 0 && cambio != null) {
    const precio = comoSeEscribe(mercado * cambio);
    if (precio !== undefined) return { precio, esActual: true };
  }
  return { precio: comoSeEscribe(nativa.averageCost), esActual: false };
}

function comoSeEscribe(p: number): number | undefined {
  if (p >= 1) return Number(p.toFixed(2));
  return p >= 1e-6 ? Number(p.toFixed(8)) : undefined;
}

/**
 * La fecha de compra después de sumar a una posición: la primera, no la de este aporte. Si estaba
 * vendida entera, empieza de nuevo. Una que nunca la tuvo sigue sin ella: no se inventa.
 */
export function fechaDeCompra(
  previa: { quantity: number; purchaseDate: string | null; needsDetail?: boolean | null },
  nueva: string | undefined,
): string | null {
  if (posicionCerrada(previa)) return nueva ?? null;
  if (!previa.purchaseDate || !nueva) return previa.purchaseDate;
  return nueva < previa.purchaseDate ? nueva : previa.purchaseDate;
}

/** Sin símbolo no hay precio que buscar, y el nombre no sirve: «Meta» se valoraba como META. */
export const FALTA_SIMBOLO = "Escribí el símbolo con el que cotiza. Por ejemplo: VOO, AAPL o BTC.";

export type ContributionPlan =
  | { kind: "quoted"; quantity: number; unitPrice: number; currency: string }
  | {
      kind: "manual";
      addedAmount: number;
      newInvested: number;
      newValue: number;
      currency: string;
    };

export function planContribution(
  holding: {
    assetType: AssetType;
    currency: string;
    quantity: number;
    averageCost: number;
    currentValueManual?: number | null;
    needsDetail?: boolean;
  },
  input: { amount: number; unitPrice?: number },
): ContributionPlan {
  if (isQuotedType(holding.assetType)) {
    // Cotizado: sin precio no hay forma de saber cuántas unidades compró el importe, y el
    // costo base se corrompería. Se exige el precio (lo prefija la hoja con el costo promedio).
    if (!input.unitPrice || input.unitPrice <= 0) {
      throw new Error("Un aporte a una inversión cotizada necesita el precio por unidad.");
    }
    return {
      kind: "quoted",
      quantity: input.amount / input.unitPrice,
      unitPrice: input.unitPrice,
      currency: holding.currency,
    };
  }
  // Manual: el valor de referencia es el manual si existe; si no, el invertido (cantidad×costo).
  const oldInvested = holding.quantity * holding.averageCost;
  // Una cerrada (se retiró entera) vuelve a empezar de cero: no arrastra un valor viejo.
  const oldValue = posicionCerrada(holding) ? 0 : (holding.currentValueManual ?? oldInvested);
  return {
    kind: "manual",
    addedAmount: input.amount,
    newInvested: oldInvested + input.amount,
    newValue: oldValue + input.amount,
    currency: holding.currency,
  };
}
