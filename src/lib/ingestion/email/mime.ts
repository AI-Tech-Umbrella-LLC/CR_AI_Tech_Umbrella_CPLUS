/**
 * Lectura MIME de un correo de ingesta: cuerpo decodificado y, si viene como
 * «Reenviar como archivo adjunto» (Gmail, Outlook, Apple Mail), los correos
 * ORIGINALES que viajan adentro como adjuntos message/rfc822 (.eml).
 *
 * Un solo correo puede traer sesenta avisos del banco: es la forma de cargar el
 * historial sin reenviar uno por uno. Cada adjunto se devuelve como un mensaje
 * propio con SU remitente, asunto, fecha y cuerpo; el dueño se resuelve por el
 * sobre del correo EXTERIOR (fue el que llegó a la dirección de ingesta), así
 * que quien lo llama copia recipients/envelopeTo del exterior a cada uno.
 *
 * Sin "server-only": se prueba con buffers MIME construidos a mano.
 */
import { simpleParser, type ParsedMail } from "mailparser";

/** Un correo ya decodificado, con lo que la ingesta necesita. */
export interface DecodedMail {
  messageId: string | null;
  from: string | null;
  subject: string | null;
  text: string;
  date: string | null; // ISO
  /** Correos originales adjuntos (.eml), ya decodificados. Vacío si no hay. */
  attached: DecodedMail[];
}

/** Quita los bloques <style>/<script>/<head> enteros, igual que el viejo
 *  /<(style|script|head)[\s\S]*?<\/\1\s*>/gi pero en tiempo lineal: ante muchas aperturas
 *  sin cierre, ese regex recorría el resto del correo desde cada una (cuadrático; el correo
 *  llega de afuera, así que su tamaño no lo controlamos). Si un tipo de bloque no tiene cierre
 *  más adelante, ninguna apertura posterior de ese tipo lo tiene: se deja como está (el HTML
 *  permite omitir </head>) y no se vuelve a buscar. */
function quitarBloques(html: string): string {
  const apertura = /<(style|script|head)/gi;
  const sinCierre = new Set<string>();
  let out = "";
  let desde = 0;
  for (let m = apertura.exec(html); m; m = apertura.exec(html)) {
    const nombre = (m[1] ?? "").toLowerCase();
    if (sinCierre.has(nombre)) continue;
    const cierre = new RegExp(`<\\/${nombre}\\s*>`, "gi");
    cierre.lastIndex = m.index + m[0].length;
    const c = cierre.exec(html);
    if (!c) {
      sinCierre.add(nombre);
      continue;
    }
    out += html.slice(desde, m.index) + " ";
    desde = c.index + c[0].length;
    apertura.lastIndex = desde;
  }
  return out + html.slice(desde);
}

/** Quita los comentarios <!-- … --> con `indexOf` (mismo motivo). Uno sin cierre deja el
 *  resto como está, igual que el regex de antes. */
function quitarComentarios(html: string): string {
  let out = "";
  let desde = 0;
  for (let i = html.indexOf("<!--"); i !== -1; i = html.indexOf("<!--", desde)) {
    const fin = html.indexOf("-->", i + 4);
    if (fin === -1) break;
    out += html.slice(desde, i) + " ";
    desde = fin + 3;
  }
  return out + html.slice(desde);
}

/** Cambia cada etiqueta `<…>` por un espacio, igual que el viejo /<[^>]+>/g: desde cada «<»
 *  hasta el «>» siguiente, con al menos un carácter en medio («<>» no es etiqueta). Con
 *  `indexOf` porque, ante muchos «<» sin ningún «>» detrás, el regex recorría el resto del
 *  texto desde cada uno (cuadrático). */
function quitarEtiquetas(html: string): string {
  let out = "";
  let desde = 0;
  let i = html.indexOf("<");
  while (i !== -1) {
    const j = html.indexOf(">", i + 1);
    if (j === -1) break;
    if (j === i + 1) {
      i = html.indexOf("<", i + 1);
      continue;
    }
    out += html.slice(desde, i) + " ";
    desde = j + 1;
    i = html.indexOf("<", desde);
  }
  return out + html.slice(desde);
}

/** Quita etiquetas HTML y colapsa espacios (fallback cuando no hay text/plain).
 *  Los bloques <style>/<script>/<head> se descartan enteros: su contenido no es
 *  texto del correo (los estados de cuenta de BAC llegan con hojas de estilo). */
export function stripHtml(html: string): string {
  return (
    quitarEtiquetas(
      quitarComentarios(quitarBloques(html)).replace(
        /<\s*(br|\/p|\/div|\/tr|\/li|\/h[1-6])\s*>/gi,
        "\n",
      ),
    )
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      // `&amp;` va de ÚLTIMO: si fuera primero, «&amp;lt;» (el texto literal «&lt;») se
      // decodificaría dos veces y terminaría en «<». CodeQL js/double-escaping.
      .replace(/&amp;/gi, "&")
      .replace(/[ \t]+/g, " ")
      .replace(/ ?\n ?/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function bodyText(parsed: ParsedMail): string {
  const plain = (parsed.text ?? "").trim();
  if (plain) return plain;
  return parsed.html ? stripHtml(parsed.html) : "";
}

function isAttachedMail(a: { contentType?: string; filename?: string }): boolean {
  const ct = (a.contentType ?? "").toLowerCase();
  if (ct === "message/rfc822") return true;
  return /\.eml$/i.test(a.filename ?? "");
}

const MAX_ATTACHED = 200; // techo defensivo por correo

/**
 * Decodifica un RFC822 completo. Los adjuntos .eml se decodifican UN nivel
 * (un .eml dentro de un .eml no se abre: no es un caso real y evita bombas).
 */
export async function decodeMail(source: Buffer, depth = 0): Promise<DecodedMail> {
  const parsed = await simpleParser(source);
  const attached: DecodedMail[] = [];
  if (depth === 0) {
    for (const a of parsed.attachments ?? []) {
      if (attached.length >= MAX_ATTACHED) break;
      if (!isAttachedMail(a)) continue;
      try {
        attached.push(await decodeMail(a.content, depth + 1));
      } catch {
        // Un adjunto corrupto no invalida el resto del lote.
      }
    }
  }
  return {
    messageId: parsed.messageId ?? null,
    from: parsed.from?.value?.[0]?.address?.toLowerCase() ?? null,
    subject: parsed.subject ?? null,
    text: bodyText(parsed),
    date: parsed.date ? parsed.date.toISOString() : null,
    attached,
  };
}
