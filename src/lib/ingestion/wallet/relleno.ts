/**
 * Un atajo armado a mano puede mandar el NOMBRE de una variable de Atajos escrito como texto
 * («Shortcut Input → Merchant») en vez de su valor. Acá se reconoce ese texto. PURO, sin IO.
 *
 * Es estricto a propósito: solo cuenta el texto completo, y siempre tiene que empezar por la
 * entrada del atajo. Un «Merchant» o un «Comercio» suelto puede ser un negocio de verdad, y una
 * propiedad que no está en la lista también se deja pasar.
 */

/** Cómo se llama la entrada del atajo. Las guías en español usan las dos formas. */
const ENTRADAS = new Set(["shortcut input", "entrada del atajo", "entrada de atajo"]);

/** Lo que se le puede pedir a esa entrada, ya sin tildes y en minúsculas. */
const PROPIEDADES = new Set([
  "transaction",
  "merchant",
  "amount",
  "name",
  "card",
  "card or pass",
  "date",
  "transaccion",
  "comercio",
  "comerciante",
  "monto",
  "importe",
  "cantidad",
  "nombre",
  "tarjeta",
  "tarjeta o pase",
  "fecha",
]);

/** «→», «->» y «–>» (la puntuación inteligente del iPhone cambia los guiones). */
const FLECHA = /→|[-–—]+>/;

/** ¿El texto es el nombre de una variable de Atajos y no un dato del pago? */
export function esTextoDeRelleno(valor: unknown): boolean {
  if (typeof valor !== "string") return false;
  const [entrada, ...propiedades] = valor
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(FLECHA)
    .map((parte) => parte.replace(/\s+/g, " ").trim());
  return ENTRADAS.has(entrada ?? "") && propiedades.every((p) => PROPIEDADES.has(p));
}
