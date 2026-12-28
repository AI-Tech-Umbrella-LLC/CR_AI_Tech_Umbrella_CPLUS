/**
 * Qué queda de una posición después de vender. Puro: lo usan el servicio, que es quien manda, y los
 * formularios, que avisan lo mismo antes de enviar.
 */
import { posicionCerrada } from "@/lib/finance/posicion-cerrada";
import { formatNumber } from "@/lib/format";
import { isQuotedType } from "@/modules/wealth/engine/holding-contribution";
import type { Holding } from "@/modules/wealth/types";

/** Lo que una cantidad con 8 decimales puede perder al sumar y restar. */
const POLVO = 1e-8;
const SIN_UNIDADES = "Esta posición ya no tiene unidades para vender.";

type Posicion = Pick<
  Holding,
  "assetType" | "quantity" | "averageCost" | "currentValueManual" | "needsDetail"
>;

export type CambioPorVenta = {
  quantity?: number;
  cost_basis?: number;
  current_value_manual?: number;
};

export type PlanDeVenta =
  | { ok: true; cambio: CambioPorVenta }
  | { ok: false; campo: "quantitySold" | "amount"; mensaje: string };

/** «11 unidades», «1 unidad», «8,58536585 unidades». */
export function unidades(n: number): string {
  return `${formatNumber(n, { maximumFractionDigits: 8 })} ${n === 1 ? "unidad" : "unidades"}`;
}

export function planDeVenta(
  h: Posicion,
  venta: { amount: number; quantitySold?: number; soldAll?: boolean },
): PlanDeVenta {
  if (isQuotedType(h.assetType)) {
    if (!venta.quantitySold || venta.quantitySold <= 0) {
      return {
        ok: false,
        campo: "quantitySold",
        mensaje:
          h.quantity > 0
            ? `Escribí cuántas unidades vendiste. Tenés ${unidades(h.quantity)}.`
            : SIN_UNIDADES,
      };
    }
    if (venta.quantitySold > h.quantity + POLVO) {
      return {
        ok: false,
        campo: "quantitySold",
        mensaje:
          h.quantity > 0
            ? `Tenés ${unidades(h.quantity)}. Vendé esa cantidad o menos.`
            : SIN_UNIDADES,
      };
    }
    const resto = h.quantity - venta.quantitySold;
    const quantity = resto <= POLVO ? 0 : resto;
    return { ok: true, cambio: { quantity, cost_basis: quantity * h.averageCost } };
  }
  // Manual: no tiene unidades, se retira un monto. Unas unidades que lleguen de una pantalla vieja
  // no cuentan: con ellas la fila quedaba en cero y el valor seguía entero en el total.
  if (posicionCerrada(h)) {
    return { ok: false, campo: "amount", mensaje: "Esta posición ya está cerrada." };
  }
  const resto = valorManual(h) - venta.amount;
  // Menos de medio centavo no es saldo: es el redondeo de la columna.
  if (venta.soldAll || resto < 0.005) {
    return { ok: true, cambio: { quantity: 0, cost_basis: 0, current_value_manual: 0 } };
  }
  return { ok: true, cambio: { current_value_manual: resto } };
}

/** Lo que vale hoy una posición manual: su valor escrito a mano o, si no lo tiene, lo invertido. */
export function valorManual(
  h: Pick<Holding, "quantity" | "averageCost" | "currentValueManual">,
): number {
  return h.currentValueManual ?? h.quantity * h.averageCost;
}

/** La venta no se puede registrar así: el servicio la rechaza antes de escribir nada. */
export class VentaRechazada extends Error {
  constructor(
    readonly campo: "quantitySold" | "amount",
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "VentaRechazada";
  }
}

/**
 * Las unidades tal como se escriben. No es un monto: la coma es decimal siempre («1,125» es una y
 * fracción), y un punto seguido de tres dígitos son miles solo si la posición tiene tantas: con
 * 8,58536585 unidades, «8.585» son ocho y pico.
 */
export function leerUnidades(texto: string, disponibles: number): number | undefined {
  const t = texto.replace(/\s/g, "");
  if (!/^\d*[.,\d]*$/.test(t) || !/\d/.test(t)) return undefined;
  const ultimo = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
  if (ultimo === -1) return Number(t);
  const decimal = Number(
    `${t.slice(0, ultimo).replace(/[.,]/g, "") || "0"}.${t.slice(ultimo + 1)}`,
  );
  const enMiles = /^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : null;
  return enMiles !== null && enMiles <= disponibles ? enMiles : decimal;
}
