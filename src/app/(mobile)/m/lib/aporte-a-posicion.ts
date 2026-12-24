/**
 * Patrimonio · Inversiones de `/m` v2: aportarle a una posición desde su renglón, sin ir a
 * «Administrar inversiones». Puro; arma lo que se le manda a `contributeToHoldingAction`, con la
 * regla del formulario de siempre (`ContributeHoldingForm`): una cotizada lleva el precio por
 * unidad (para promediar el costo); una no cotizada, solo el importe.
 *
 * Todo en la moneda PROPIA de la posición: la pantalla muestra lo convertido a la moneda de la
 * cuenta, y el servicio valida la moneda contra la de la posición.
 */
import { parseMonto } from "@/lib/parse-monto";

export type PosicionAportable = {
  id: string;
  nombre: string;
  moneda: string;
  /** Acciones, ETF, cripto: llevan precio por unidad. */
  cotizada: boolean;
  /** El costo promedio guardado, para precargar el precio de una cotizada. */
  costoPromedio: number;
};

export type DatosDelAporte = { monto: string; precio: string; fecha: string };

const centavos = (n: number) => Math.round(n * 100) / 100;

export function aporteInicial(p: PosicionAportable, hoyISO: string): DatosDelAporte {
  return {
    monto: "",
    precio: p.cotizada && p.costoPromedio > 0 ? String(p.costoPromedio).replace(".", ",") : "",
    fecha: hoyISO,
  };
}

export function cargaDelAporteAPosicion(
  p: PosicionAportable,
  d: DatosDelAporte,
  hoyISO: string,
):
  | {
      ok: true;
      carga: {
        holdingId: string;
        amount: number;
        unitPrice?: number;
        currency: string;
        occurredOn: string;
      };
    }
  | { ok: false; error: string } {
  const monto = parseMonto(d.monto);
  if (monto === undefined || !(monto > 0))
    return { ok: false, error: "Escribí el importe aportado." };
  let precio: number | undefined;
  if (p.cotizada) {
    const leido = parseMonto(d.precio);
    if (leido === undefined || !(leido > 0))
      return { ok: false, error: "Escribí el precio por unidad." };
    // Seis decimales: una cripto se cotiza en fracciones que dos decimales borrarían.
    precio = Math.round(leido * 1e6) / 1e6;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) return { ok: false, error: "Elegí una fecha válida." };
  if (d.fecha > hoyISO) return { ok: false, error: "La fecha no puede ser futura." };
  return {
    ok: true,
    carga: {
      holdingId: p.id,
      amount: centavos(monto),
      ...(precio !== undefined ? { unitPrice: precio } : {}),
      currency: p.moneda,
      occurredOn: d.fecha,
    },
  };
}
