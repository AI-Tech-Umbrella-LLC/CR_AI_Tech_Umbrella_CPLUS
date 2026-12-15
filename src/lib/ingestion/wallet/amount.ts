/**
 * Parseo del monto tal como lo manda el atajo de iOS. Atajos entrega el importe de
 * Wallet como texto formateado según la región del teléfono: "₡5 000,00", "$12.34",
 * "CRC 5.000", "US$ 1,234.50", o a veces un número crudo. PURO, sin IO.
 */

export type MontoParseado = { amount: number; currency: string };

/** Símbolo o código → ISO. El orden importa: "US$" antes que "$". */
const MONEDAS: Array<[RegExp, string]> = [
  [/US\$|USD|U\$S/i, "USD"],
  [/₡|CRC|¢/i, "CRC"],
  [/€|EUR/i, "EUR"],
  [/MXN/i, "MXN"],
  [/\$/, "USD"],
];

/** Moneda que trae el texto, o null si no trae ninguna reconocible. */
export function monedaDelTexto(texto: string): string | null {
  for (const [re, iso] of MONEDAS) if (re.test(texto)) return iso;
  return null;
}

/**
 * Número a partir de dígitos con separadores de cualquier región:
 *  · con punto Y coma, el que aparece último es el decimal ("1.234,56", "1,234.56");
 *  · con un solo tipo repetido, son miles ("5.000.000", "1,000,000");
 *  · con uno solo, es de miles si lo siguen exactamente 3 dígitos ("5.000" → 5000),
 *    si no es decimal ("12.34", "5,5").
 */
export function numeroDelTexto(texto: string): number | null {
  // Espacios de todo tipo (Atajos usa espacio fino U+202F como separador de miles).
  const limpio = texto.replace(/[\s\u00a0\u202f\u2009]/g, "").replace(/[^\d.,]/g, "");
  if (!/\d/.test(limpio)) return null;
  const puntos = (limpio.match(/\./g) ?? []).length;
  const comas = (limpio.match(/,/g) ?? []).length;
  let normal: string;
  if (puntos > 0 && comas > 0) {
    const decimal = limpio.lastIndexOf(".") > limpio.lastIndexOf(",") ? "." : ",";
    const miles = decimal === "." ? "," : ".";
    normal = limpio.split(miles).join("").replace(decimal, ".");
  } else if (puntos + comas === 0) {
    normal = limpio;
  } else {
    const sep = puntos > 0 ? "." : ",";
    const veces = puntos + comas;
    const [, despues = ""] = limpio.split(sep);
    if (veces > 1 || despues.length === 3) normal = limpio.split(sep).join("");
    else normal = limpio.replace(sep, ".");
  }
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

/**
 * Monto + moneda. Sin símbolo ni código, usa `monedaPorDefecto` (la principal de la
 * persona). Devuelve null si no hay monto o es 0: el atajo no debe crear nada. El
 * signo se ignora: un pago con Wallet siempre es un gasto.
 */
export function parsearMonto(
  monto: string | number | null | undefined,
  monedaPorDefecto: string,
): MontoParseado | null {
  if (monto === null || monto === undefined) return null;
  const n = typeof monto === "number" ? monto : numeroDelTexto(monto);
  if (n === null || !Number.isFinite(n)) return null;
  const amount = Math.round(Math.abs(n) * 100) / 100;
  if (amount === 0) return null;
  const currency =
    (typeof monto === "string" ? monedaDelTexto(monto) : null) ?? monedaPorDefecto.toUpperCase();
  return { amount, currency };
}
