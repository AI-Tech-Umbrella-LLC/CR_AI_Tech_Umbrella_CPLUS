import { describe, it, expect } from "vitest";
import { decodeMail, stripHtml } from "@/lib/ingestion/email/mime";

const INNER_1 = [
  "From: notificacionbac@baccredomatic.cr",
  "To: usuario@ejemplo.test",
  "Subject: Notificacion de transaccion SUBWAY MONTELUNA 08-10-2026 - 11:35",
  "Date: Thu, 08 Oct 2026 11:35:00 -0600",
  "Message-ID: <inner1@bac>",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "Comercio: SUBWAY MONTELUNA",
  "Monto: CRC 4,720.00",
  "",
].join("\r\n");

const INNER_2 = [
  "From: notificacionbac@baccredomatic.cr",
  "To: usuario@ejemplo.test",
  "Subject: Notificacion de transaccion AM PM MONTELUNA 08-10-2026 - 17:20",
  "Date: Thu, 08 Oct 2026 17:20:00 -0600",
  "Message-ID: <inner2@bac>",
  "Content-Type: text/html; charset=utf-8",
  "",
  "<html><head><style>.x{color:red}</style></head><body><table><tr><td>Comercio:</td><td>AM PM MONTELUNA</td></tr><tr><td>Monto:</td><td>CRC 2,150.00</td></tr></table></body></html>",
  "",
].join("\r\n");

/** Lo que manda Gmail con «Reenviar como archivo adjunto»: cuerpo vacío + N adjuntos message/rfc822. */
const OUTER = [
  "From: usuario@ejemplo.test",
  "To: ubcdfgh2345@in.aitechumbrella.com",
  "Subject: Fwd: avisos de octubre",
  "Date: Fri, 09 Oct 2026 10:00:00 -0600",
  "Message-ID: <outer@gmail>",
  'Content-Type: multipart/mixed; boundary="B1"',
  "",
  "--B1",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "",
  "--B1",
  "Content-Type: message/rfc822",
  "Content-Disposition: attachment",
  "",
  INNER_1,
  "--B1",
  'Content-Type: message/rfc822; name="Notificacion.eml"',
  'Content-Disposition: attachment; filename="Notificacion.eml"',
  "",
  INNER_2,
  "--B1--",
  "",
].join("\r\n");

describe("mime · decodeMail", () => {
  it("un correo normal: cuerpo, remitente, asunto, fecha, sin adjuntos", async () => {
    const d = await decodeMail(Buffer.from(INNER_1));
    expect(d.from).toBe("notificacionbac@baccredomatic.cr");
    expect(d.subject).toContain("SUBWAY MONTELUNA");
    expect(d.text).toContain("Monto: CRC 4,720.00");
    expect(d.date).toBe("2026-10-08T17:35:00.000Z");
    expect(d.messageId).toBe("<inner1@bac>");
    expect(d.attached).toEqual([]);
  });

  it("«reenviar como archivo adjunto»: abre cada .eml con su remitente, fecha y cuerpo", async () => {
    const d = await decodeMail(Buffer.from(OUTER));
    expect(d.from).toBe("usuario@ejemplo.test");
    expect(d.attached).toHaveLength(2);
    const [a, b] = d.attached;
    expect(a!.from).toBe("notificacionbac@baccredomatic.cr");
    expect(a!.messageId).toBe("<inner1@bac>");
    expect(a!.text).toContain("CRC 4,720.00");
    expect(a!.date).toBe("2026-10-08T17:35:00.000Z");
    // El HTML del segundo se convierte a texto y la hoja de estilos NO se cuela.
    expect(b!.text).toContain("AM PM MONTELUNA");
    expect(b!.text).toContain("CRC 2,150.00");
    expect(b!.text).not.toContain("color:red");
  });
});

describe("mime · stripHtml", () => {
  it("descarta <style>/<script>/<head> y decodifica entidades", () => {
    const t = stripHtml(
      "<head><style>.a{}</style></head><body><p>Monto: CRC&nbsp;3,720.00</p><script>x()</script>Tom &amp; Jerry</body>",
    );
    expect(t).toBe("Monto: CRC 3,720.00\nTom & Jerry");
  });
});
