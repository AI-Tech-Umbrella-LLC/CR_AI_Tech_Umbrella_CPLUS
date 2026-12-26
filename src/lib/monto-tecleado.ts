/**
 * Un monto TECLEADO por la persona en un campo de la app (Experience 2.0, `MontoV2`).
 *
 * Existe por el hallazgo F-2 (doc 16): `parseMonto("2 mil")` devuelve 2. `parseMonto` descarta
 * todo lo que no sea dígito o separador —así tiene que ser para los correos del banco y los CSV,
 * que traen texto alrededor del número—, pero en un campo de la app una palabra no es ruido: es
 * parte de lo que la persona quiso decir. Leerla en silencio como otro valor es el peor error
 * posible en un monto: no se ve al escribirlo, se ve después, en el saldo.
 *
 * Por eso este lector va ANTES de `parseMonto` y no lo cambia (los nueve lectores que delegan en
 * él siguen igual, y su caracterización también):
 *
 *  - «mil» y «millón»/«millones» multiplican: «2 mil» es 2.000 y «1,5 millones», 1.500.000.
 *  - Cualquier otra palabra es un error con nombre, nunca un número a medias.
 *  - Los símbolos de moneda (₡, $, CRC, USD, US$) se aceptan: son de la casa.
 *  - Decimales de más para la moneda (céntimos en colones) también son un error: un monto no se
 *    redondea a espaldas de quien lo escribe.
 *
 * Devuelve el valor o el error, nunca los dos. El campo vacío no es cero: no devuelve ninguno.
 */
import { parseMonto } from "@/lib/parse-monto";

export type LecturaDeMonto = { valor?: number; error?: string };

export type ReglasDeMonto = {
  /** Cuántos decimales admite la moneda (colones 0, dólares 2). */
  decimales?: number;
  permitirNegativo?: boolean;
  /** El tope razonable para un campo de la app; más que esto es un dedo que se fue. */
  maximo?: number;
};

const MULTIPLICADORES: [RegExp, number][] = [
  [/\s*(millones|millón|millon)\s*$/i, 1_000_000],
  [/\s*mil\s*$/i, 1_000],
];

/** Lo que sí puede ir junto al número: símbolos y códigos de moneda. */
const DE_LA_CASA = /₡|US\$|\$|\b(CRC|USD)\b/gi;

export const MENSAJES = {
  palabras: "Escribí el monto con números, por ejemplo 2.000 o 2 mil.",
  negativo: "El monto no puede ser negativo.",
  decimales: (d: number) =>
    d === 0 ? "Este monto va sin céntimos." : `Este monto lleva como máximo ${d} decimales.`,
  maximo: "Ese monto es demasiado alto. Revisá los ceros.",
} as const;

export function leerMontoTecleado(texto: string, reglas: ReglasDeMonto = {}): LecturaDeMonto {
  const { decimales = 0, permitirNegativo = false, maximo = 999_999_999_999 } = reglas;
  let resto = texto.trim();
  if (resto === "") return {};

  let factor = 1;
  for (const [patron, valor] of MULTIPLICADORES) {
    if (patron.test(resto)) {
      factor = valor;
      resto = resto.replace(patron, "");
      break;
    }
  }

  // Después de quitar el multiplicador y los símbolos de la casa, solo pueden quedar dígitos,
  // separadores, espacios, el signo y los paréntesis contables. Una letra más es un error.
  const sinCasa = resto.replace(DE_LA_CASA, "");
  if (/[^\d.,\s\-()]/u.test(sinCasa) || !/\d/.test(sinCasa)) return { error: MENSAJES.palabras };

  const base = parseMonto(sinCasa);
  if (base === undefined) return { error: MENSAJES.palabras };
  // El multiplicador se aplica en enteros de la mínima unidad para no arrastrar error binario
  // («1,1 millones» es 1.100.000, no 1.100.000,0000000002).
  const escala = 10 ** Math.max(decimales, 6);
  const valor = Math.round(base * factor * escala) / escala;

  if (valor < 0 && !permitirNegativo) return { error: MENSAJES.negativo };
  if (Math.abs(valor) > maximo) return { error: MENSAJES.maximo };
  const conDecimales = Math.round(valor * 10 ** decimales) / 10 ** decimales;
  if (Math.abs(conDecimales - valor) > 1e-9) return { error: MENSAJES.decimales(decimales) };
  return { valor: conDecimales };
}
