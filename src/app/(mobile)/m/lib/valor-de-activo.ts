/**
 * Patrimonio · Resumen de `/m` v2: actualizar el valor de un activo anotado a mano (un vehículo,
 * una propiedad) desde «De qué está hecho», sin ir a «Administrar patrimonio». Puro; arma lo que
 * se le manda a `editAssetAction`.
 *
 * La acción reescribe la fila entera, así que viaja todo lo demás tal cual estaba (nombre, clase,
 * moneda, si genera ingreso, liquidez): actualizar el valor no cambia nada más. Y va en la moneda
 * PROPIA del activo, la de la fila guardada.
 */
import { parseMonto } from "@/lib/parse-monto";

export type ActivoEditable = {
  id: string;
  name: string;
  assetClass: "liquido" | "inversion" | "productivo" | "uso_personal" | "especial";
  value: number;
  currency: string;
  generatesIncome: boolean;
  liquidity?: "alta" | "media" | "baja" | null;
};

export function valorInicial(a: ActivoEditable): string {
  return String(a.value).replace(".", ",");
}

export function cargaDelValor(
  a: ActivoEditable,
  texto: string,
):
  | {
      ok: true;
      carga: {
        name: string;
        assetClass: ActivoEditable["assetClass"];
        value: number;
        currency: string;
        generatesIncome: boolean;
        liquidity?: "alta" | "media" | "baja";
      };
    }
  | { ok: false; error: string } {
  const n = parseMonto(texto);
  if (n === undefined || n < 0) return { ok: false, error: "Escribí el valor de hoy." };
  const valor = Math.round(n * 100) / 100;
  if (valor === a.value) return { ok: false, error: "Es el mismo valor de ahora." };
  return {
    ok: true,
    carga: {
      name: a.name,
      assetClass: a.assetClass,
      value: valor,
      currency: a.currency,
      generatesIncome: a.generatesIncome,
      ...(a.liquidity ? { liquidity: a.liquidity } : {}),
    },
  };
}
