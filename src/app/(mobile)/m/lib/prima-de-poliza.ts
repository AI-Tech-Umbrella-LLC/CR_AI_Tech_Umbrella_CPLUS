/**
 * Patrimonio · Protección de `/m` v2: anotar el pago de la prima de una póliza desde la ficha de
 * su riesgo, sin ir a «Administrar pólizas». Puro; arma lo que se le manda a
 * `payPolicyPremiumAction`, con la regla del formulario de siempre (`PremiumForm`): el importe en
 * la moneda de la póliza, precargado con su prima.
 */
import { parseMonto } from "@/lib/parse-monto";

export type PolizaPagable = {
  id: string;
  /** «Protección de vida · INS»: la etiqueta de la póliza, como la de la pantalla anterior. */
  nombre: string;
  moneda: string;
  /** La prima guardada, para precargar; 0 si no tiene. */
  prima: number;
};

export function primaInicial(p: PolizaPagable): string {
  return p.prima > 0 ? String(p.prima).replace(".", ",") : "";
}

export function cargaDeLaPrima(
  p: PolizaPagable,
  texto: string,
  fecha: string,
  hoyISO: string,
):
  | {
      ok: true;
      carga: {
        policyId: string;
        amount: number;
        currency: string;
        paymentDate: string;
        policyName: string;
      };
    }
  | { ok: false; error: string } {
  const n = parseMonto(texto);
  if (n === undefined || !(n > 0)) return { ok: false, error: "Escribí el monto de la prima." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: "Elegí una fecha válida." };
  if (fecha > hoyISO) return { ok: false, error: "La fecha no puede ser futura." };
  return {
    ok: true,
    carga: {
      policyId: p.id,
      amount: Math.round(n * 100) / 100,
      currency: p.moneda,
      paymentDate: fecha,
      policyName: p.nombre.slice(0, 120),
    },
  };
}
