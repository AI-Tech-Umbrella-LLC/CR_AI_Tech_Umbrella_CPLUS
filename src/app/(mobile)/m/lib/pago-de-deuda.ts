/**
 * Planes · Deudas de `/m` v2: anotarle un pago a una deuda desde su hoja, sin ir a «Administrar
 * deudas». Puro; arma lo que se le manda a `reportPaymentAction`, con las mismas reglas del
 * formulario de siempre (`PaymentForm`): la cuota con un extra opcional a capital (y qué reduce),
 * o un abono directo a capital.
 *
 * Todo en la moneda PROPIA de la deuda: la tarjeta muestra el saldo convertido a la moneda de
 * visualización, y precargar de ahí con la etiqueta de la deuda es el P0 del #437.
 */
import { parseMonto } from "@/lib/parse-monto";

export type DeudaPagable = {
  id: string;
  nombre: string;
  moneda: string;
  /** La cuota que se precarga (`cuotaPrecargada`), en la moneda de la deuda. */
  cuota: number;
};

export type TipoDePago = "ordinario" | "extraordinario";
export type ModoDelExtra = "tiempo" | "cuota";

export type DatosDelPago = {
  tipo: TipoDePago;
  monto: string;
  extra: string;
  modo: ModoDelExtra;
  fecha: string;
};

export function pagoInicial(d: DeudaPagable, hoyISO: string): DatosDelPago {
  return {
    tipo: "ordinario",
    monto: d.cuota > 0 ? String(d.cuota).replace(".", ",") : "",
    extra: "",
    modo: "tiempo",
    fecha: hoyISO,
  };
}

const centavos = (n: number) => Math.round(n * 100) / 100;

export function cargaDelPago(
  d: DeudaPagable,
  p: DatosDelPago,
  hoyISO: string,
):
  | {
      ok: true;
      carga: {
        debtId: string;
        paymentDate: string;
        amount: number;
        extraAmount: number;
        extraMode?: ModoDelExtra;
        kind: TipoDePago;
        currency: string;
      };
    }
  | { ok: false; error: string } {
  const monto = parseMonto(p.monto);
  if (monto === undefined || !(monto > 0))
    return {
      ok: false,
      error:
        p.tipo === "extraordinario"
          ? "Escribí el monto del abono."
          : "Escribí el monto de la cuota.",
    };
  const extraLeido = p.tipo === "ordinario" && p.extra.trim() ? parseMonto(p.extra) : 0;
  if (extraLeido === undefined || extraLeido < 0)
    return { ok: false, error: "Escribí un pago extra válido, o dejalo vacío." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha)) return { ok: false, error: "Elegí una fecha válida." };
  if (p.fecha > hoyISO) return { ok: false, error: "La fecha no puede ser futura." };
  const extra = centavos(extraLeido);
  return {
    ok: true,
    carga: {
      debtId: d.id,
      paymentDate: p.fecha,
      amount: centavos(monto),
      extraAmount: extra,
      ...(extra > 0 ? { extraMode: p.modo } : {}),
      kind: p.tipo,
      currency: d.moneda,
    },
  };
}
