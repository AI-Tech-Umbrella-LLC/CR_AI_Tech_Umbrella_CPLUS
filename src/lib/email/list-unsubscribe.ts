/**
 * Cabeceras de baja de un clic (RFC 2369 + RFC 8058). Gmail y Yahoo las exigen a
 * remitentes masivos: con ellas muestran «Anular suscripción» junto al remitente y
 * hacen un POST server-to-server a la URL con el cuerpo `List-Unsubscribe=One-Click`.
 * La URL debe ser HTTPS y llevar el token firmado (sin sesión ni cookies).
 */
export function listUnsubscribeHeaders(url: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${url}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
