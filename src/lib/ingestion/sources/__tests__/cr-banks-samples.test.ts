import { describe, it, expect } from "vitest";
import { parseNotification } from "@/lib/ingestion/sources";
import { bcrNotificationSource } from "@/lib/ingestion/sources/bcr-notification";
import { bnNotificationSource } from "@/lib/ingestion/sources/bn-notification";
import { daviviendaNotificationSource } from "@/lib/ingestion/sources/davivienda-notification";
import { promericaNotificationSource } from "@/lib/ingestion/sources/promerica-notification";
import { bacNotificationSource } from "@/lib/ingestion/sources/bac-notification";

// ---------------------------------------------------------------------------
// Muestras SINTÉTICAS: los nombres, cuentas, tarjetas, referencias, comercios,
// montos y fechas son inventados. Lo que fijan es la FORMA del aviso de cada
// banco tal como queda tras mailparser/stripHtml (una línea por fila de tabla,
// celdas separadas por espacios): largos, separadores y textos fijos. El repo
// es público: acá nunca se pega un correo de una persona.
// ---------------------------------------------------------------------------

// IBAN falsos a propósito: con dígitos de control 00, que ningún IBAN válido puede tener.
// Son los únicos completos que acepta tests/unit/higiene-repo-publico.test.ts.
const IBAN_ORIGEN = "CR00015200000000000001"; // qa-permitir-dato: IBAN sintético
const IBAN_DESTINO = "CR00015200000000000002"; // qa-permitir-dato: IBAN sintético
const IBAN_PAGO = "CR00011600000000000003"; // qa-permitir-dato: IBAN sintético

const BAC_COMPRA = `Hola LORENA EJEMPLO FICTICIA
A continuación le detallamos la transacción realizada:
Comercio: MINISUPER PRADOS DE LU
Ciudad y país: SAN JOSE, Costa Rica
Fecha: Oct 7, 2026 , 15:45
VISA: ************1357
Autorización: 100203
Referencia: 600100100203
Tipo de Transacción: COMPRA
Monto: CRC 3,720.00
DECÍ QUE SÍ A ELEGIR TU BIENESTAR`;

const BAC_SINPE_ACREDITANDO = `Notificación de Transferencia SINPE
Hola LORENA EJEMPLO FICTICIA :
BAC le comunica que recibió una transferencia SINPE con el número de referencia 2026100500000000000001234, el día 05/10/2026 a las 03:21:00 p.m. horas, acreditando la cuenta IBAN CR0001XXXXXXXXXXXX1234 un monto de 40,000.00 Colones, por concepto de Pago Factura 100200.
Muchas gracias.
Notas Importantes:
La información mostrada en este comprobante no constituye un documento con validez legal.`;

const BCR_CARD = `Transacciones en su tarjeta BCR: ****-****-****-2468
Estimado (a) cliente:
Le informamos la siguiente transacción realizada con su tarjeta BCR :
Información Adicional
Si aún no es usuario de la página web transaccional le invitamos a hacerlo a través de formulario digital ubicado en nuestro sitio web y el App BCR Móvil.
Detalle de Transacciones
Fecha Autorización No.Referencia Monto Moneda Comercio Estado
08/10/2026 09:15:20 00100200 600200300400 14,600.00 COLON COSTA RICA LIBRERIA CENTRAL EJEMPLO SAN JOSE CR Aprobada
En caso de dudas respecto a las transacciones notificadas, escribir al WhatsApp 2211-1135 y utilice las opciones disponibles.`;

const BCR_CARD_2 = `Transacciones en su tarjeta BCR: ****-****-****-3690
Estimado (a) cliente:
Le informamos la siguiente transacción realizada con su tarjeta BCR :
Detalle de Transacciones
Fecha Autorización No.Referencia Monto Moneda Comercio Estado
15/07/2026 13:05:10 00300400 600300400500 28,145.95 COLON COSTA RICA ONVO Pizza Sol CR 0000 CR Aprobada`;

const BCR_CARD_RECHAZADA = BCR_CARD_2.replace("Aprobada", "Rechazada");

const BCR_TRANSFER = `Informe de transferencia entre cuentas BCR
Hola, EJEMPLO FICTICIA LORENA. El BCR le informa que ha realizado la siguiente transacción en la aplicación BCR Móvil:
Transferencia entre cuentas BCR
Fecha 06/10/2026 02:10 p. m.
Documento 10002000
Cuenta origen ${IBAN_ORIGEN} EJEMPLO FICTICIA LORENA
Cuenta destino ${IBAN_DESTINO} SUPUESTO DEMOS MARINA ELVIRA
Monto debitado ₡102.800,00
Monto transferido $200,00
Motivo Abono Curso Ene 2A 3N 4Bb
Para más información o en caso de no haber realizado esta gestión, comuníquese con nuestro Centro de Asistencia al Cliente.`;

const BCR_TRANSFER_PROPIA = BCR_TRANSFER.replace(
  `${IBAN_DESTINO} SUPUESTO DEMOS MARINA ELVIRA`,
  `${IBAN_DESTINO} EJEMPLO FICTICIA LORENA`,
)
  .replace("Monto debitado ₡102.800,00\n", "")
  .replace("Monto transferido $200,00", "Monto debitado ₡30.000,00\nMonto transferido ₡30.000,00");

const BN_COMPRA = `Estimado señor(a): PRUEBA MODELO FLORINDA
Reciba un cordial saludo de parte del Banco Nacional.
Por este medio le hacemos llegar el comprobante de Compra realizada en FERRETERIA SOL SA SAN JOSE CRI el 14 de Julio de 2026 a las 5:25 p.m.
FERRETERIA SOL SA SAN JOSE CRI
Jul 14, 2026 - 5:25 p.m.
MASTERCARD ************4826
NRO. AUT: 200300
REF: 40005000
TOTAL: CRC 31865,00
Estimado cliente, esta notificación es generada de forma automática de acuerdo con lo establecido por el Banco Central de Costa Rica, en su Reglamento del Sistema de Tarjetas de Pago, por lo que agradecemos no responder este correo.`;

const BN_UBER = `Estimado señor(a): PRUEBA MODELO FLORINDA
Reciba un cordial saludo de parte del Banco Nacional.
Por este medio le hacemos llegar el comprobante de Compra realizada en UBER *TRIP HELP.UBER.COM el 16 de Julio de 2026 a las 4:42 p.m.
Nota Importante: La siguiente transacción no es en tiempo real, en caso de requerir más información por favor comunicarse con nuestro CENTRO ESPECIALIZADO DE TARJETAS, al teléfono 2207-8600 opción 1-1.
UBER *TRIP HELP.UBER.COM
Jul 16, 2026 - 4:42 p.m.
MASTERCARD ************4826
NRO. AUT: 200400
REF: ABCD123EF
TOTAL: CRC 523,80`;

const DAVI_UBER_EATS = `Estimado cliente,
DAVIbank le notifica que la transacción realizada en DLC*UBER EATS San Jose Costa Rica, el día 18/05/2026 a las 01:15 PM con su tarjeta de crédito titular MC terminada en 0735 con número de autorización 900100 y referencia 20003000 por CRC 13,575.00, fue aprobada. La compra se facturará en dólares estadounidenses(USD) si la transacción se realiza en el extranjero o el comercio tiene su domicilio fuera del país, incluso si el cobro se efectuó en la moneda local del país de origen.
Si tiene alguna duda, consulta o detecta movimientos sospechosos por favor llamar de inmediato a nuestro Contact Center al 8001-726842
Gracias por preferirnos.
DAVIbank (Costa Rica) S.A.`;

const DAVI_CLUB = `Estimado cliente,
DAVIbank le notifica que la transacción realizada en BOLICHES EJEMPLO CLUB CARTAGO Costa Rica, el día 19/07/2026 a las 08:20 PM con su tarjeta de crédito titular MC terminada en 5791 con número de autorización 400500 y referencia 600400500600 por CRC 17,250.00, fue aprobada.`;

const PROMERICA_COMPRA = `Hola Florencio Modelo Demo
¡Tu transacción fue realizada con éxito!
Te compartimos el detalle:
Comercio ALMACENES COSTA RICA CARTAGO CR
Tipo de Comercio DEPARTMENT STORES
Ciudad/País COSTA RICA
Fecha/hora 17 jul 2026 / 11:40
Número de tarjeta ****-****-****-8642
Número de autorización 800900
Número de referencia 4000500060
Monto CRC: 18,235.00
Viví experiencias y promociones exclusivas con tus tarjetas de débito y crédito`;

const PROMERICA_PAGO = `¡Hola, FLORENCIO MODELO DEMO!
El pago de la tarjeta de crédito propia por un monto de 86,412.35 CRC se realizó con éxito.
Detalles del pago
Referencia: 3000400050
Titular de la tarjeta: FLORENCIO MODELO DEMO
Número de tarjeta: 4000 **** **** 8642
Cuenta origen: ${IBAN_PAGO}
Fecha/Hora: 18/07/2026 09:12:30 AM
Canal: Promerica Móvil
Este correo se genera automáticamente, por favor no contestarlo.`;

describe("BAC · muestras", () => {
  it("compra con etiquetas inline (VISA ************1357)", () => {
    const [m] = bacNotificationSource.parse(BAC_COMPRA, {
      from: "notificacionbac@baccredomatic.cr",
    });
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(3720);
    expect(m!.currency).toBe("CRC");
    expect(m!.merchant).toBe("MINISUPER PRADOS DE LU");
    expect(m!.occurredOn).toBe("2026-10-07");
    expect(m!.externalRef).toBe("600100100203");
    expect(m!.cardLast4).toBe("1357");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it("SINPE recibido, redacción «acreditando la cuenta … un monto de … por concepto de X.»", () => {
    const [m] = bacNotificationSource.parse(BAC_SINPE_ACREDITANDO);
    expect(m).toBeDefined();
    expect(m!.kind).toBe("ingreso");
    expect(m!.amount).toBe(40000);
    expect(m!.currency).toBe("CRC");
    expect(m!.merchant).toBe("Pago Factura 100200");
    expect(m!.occurredOn).toBe("2026-10-05");
    expect(m!.externalRef).toBe("2026100500000000000001234");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
});

describe("BCR · muestras", () => {
  it("compra con tarjeta (fila de tabla): gasto, colones, comercio, referencia, fecha, último-4", () => {
    const [m] = bcrNotificationSource.parse(BCR_CARD);
    expect(m!.bankCode).toBe("BCR");
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(14600);
    expect(m!.currency).toBe("CRC");
    expect(m!.merchant).toBe("LIBRERIA CENTRAL EJEMPLO SAN JOSE CR");
    expect(m!.occurredOn).toBe("2026-10-08");
    expect(m!.externalRef).toBe("600200300400");
    expect(m!.cardLast4).toBe("2468");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it("comercio con minúsculas y ceros (ONVO Pizza Sol CR 0000 CR), decimales .95", () => {
    const [m] = bcrNotificationSource.parse(BCR_CARD_2);
    expect(m!.amount).toBe(28145.95);
    expect(m!.merchant).toBe("ONVO Pizza Sol CR 0000 CR");
    expect(m!.occurredOn).toBe("2026-07-15");
    expect(m!.cardLast4).toBe("3690");
  });
  it("estado Rechazada → nada", () => {
    expect(bcrNotificationSource.parse(BCR_CARD_RECHAZADA)).toEqual([]);
  });
  it("transferencia a un tercero: gasto por el monto DEBITADO, contraparte, motivo, documento", () => {
    const [m] = bcrNotificationSource.parse(BCR_TRANSFER);
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(102800);
    expect(m!.currency).toBe("CRC");
    expect(m!.merchant).toBe("SUPUESTO DEMOS MARINA ELVIRA");
    expect(m!.description).toContain("Abono Curso Ene 2A 3N 4Bb");
    expect(m!.description).toContain("200 USD transferidos");
    expect(m!.description.startsWith("[Entre cuentas propias]")).toBe(false);
    expect(m!.occurredOn).toBe("2026-10-06");
    expect(m!.externalRef).toBe("10002000");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it("transferencia con el mismo titular en origen y destino → [Entre cuentas propias], confianza baja", () => {
    const [m] = bcrNotificationSource.parse(BCR_TRANSFER_PROPIA);
    expect(m!.amount).toBe(30000);
    expect(m!.description.startsWith("[Entre cuentas propias]")).toBe(true);
    expect(m!.confidence).toBeLessThanOrEqual(0.5);
  });
  it("por el router, un correo BCR reenviado a mano desde Gmail (From = la persona) sale por la plantilla BCR", () => {
    const [m] = parseNotification(BCR_CARD, {
      from: "persona@gmail.example",
      subject: "Fwd: Transacción",
    });
    expect(m!.bankCode).toBe("BCR");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
});

describe("BN · muestras", () => {
  it("compra: comercio sin sufijo de plaza, monto con coma decimal, fecha en letras, último-4, ref", () => {
    const [m] = bnNotificationSource.parse(BN_COMPRA);
    expect(m!.bankCode).toBe("BNCR");
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(31865);
    expect(m!.currency).toBe("CRC");
    expect(m!.merchant).toBe("FERRETERIA SOL SA");
    expect(m!.occurredOn).toBe("2026-07-14");
    expect(m!.externalRef).toBe("40005000");
    expect(m!.cardLast4).toBe("4826");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it("Uber: comercio con enlace, monto 523,80 y referencia alfanumérica", () => {
    const [m] = bnNotificationSource.parse(BN_UBER);
    expect(m!.amount).toBe(523.8);
    expect(m!.merchant).toBe("UBER *TRIP HELP.UBER.COM");
    expect(m!.externalRef).toBe("ABCD123EF");
    expect(m!.occurredOn).toBe("2026-07-16");
  });
});

describe("Davivienda (DAVIbank) · muestras", () => {
  it("prosa: comercio sin «San Jose Costa Rica», fecha, último-4, autorización/referencia, aprobada", () => {
    const [m] = daviviendaNotificationSource.parse(DAVI_UBER_EATS, { from: "Alertas@davibank.cr" });
    expect(m!.bankCode).toBe("DAVIVIENDA");
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(13575);
    expect(m!.merchant).toBe("DLC*UBER EATS");
    expect(m!.occurredOn).toBe("2026-05-18");
    expect(m!.cardLast4).toBe("0735");
    expect(m!.externalRef).toBe("20003000");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it("segunda muestra y estado no aprobado", () => {
    const [m] = daviviendaNotificationSource.parse(DAVI_CLUB);
    expect(m!.merchant).toBe("BOLICHES EJEMPLO CLUB CARTAGO");
    expect(m!.amount).toBe(17250);
    expect(
      daviviendaNotificationSource.parse(DAVI_CLUB.replace("fue aprobada", "fue rechazada")),
    ).toEqual([]);
  });
  it("reenviado desde Hotmail (From = la persona) igual sale por Davivienda", () => {
    const [m] = parseNotification(DAVI_UBER_EATS, {
      from: "persona@hotmail.example",
      subject: "FW: Alerta",
    });
    expect(m!.bankCode).toBe("DAVIVIENDA");
  });
});

describe("Promerica · muestras", () => {
  it("compra con etiquetas sin dos puntos y «CRC: 18,235.00»", () => {
    const [m] = promericaNotificationSource.parse(PROMERICA_COMPRA);
    expect(m!.bankCode).toBe("PROMERICA");
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(18235);
    expect(m!.currency).toBe("CRC");
    expect(m!.merchant).toBe("ALMACENES COSTA RICA CARTAGO");
    expect(m!.occurredOn).toBe("2026-07-17");
    expect(m!.externalRef).toBe("4000500060");
    expect(m!.cardLast4).toBe("8642");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
  it("pago de tarjeta propia: marcado, confianza baja, monto «86,412.35 CRC», último-4 8642", () => {
    const [m] = promericaNotificationSource.parse(PROMERICA_PAGO);
    expect(m!.kind).toBe("gasto");
    expect(m!.amount).toBe(86412.35);
    expect(m!.description.startsWith("[Pago de tarjeta]")).toBe(true);
    expect(m!.confidence).toBeLessThanOrEqual(0.5);
    expect(m!.externalRef).toBe("3000400050");
    expect(m!.cardLast4).toBe("8642");
    expect(m!.occurredOn).toBe("2026-07-18");
  });
});

describe("Coma de prosa pegada al monto · el separador colgante no es decimal", () => {
  // BCR (`moneyAfter`) y Promerica (`parseCompra`) capturan el monto con `([\d.,]+)`, sin
  // ancla de dígito al final: si la redacción sigue con coma, la coma entra en la captura.
  // Davivienda usa `([\d.,]*\d)` y por eso DAVI_UBER_EATS ("por CRC 13,575.00, fue
  // aprobada") nunca tuvo el problema. Variantes de las muestras de arriba, no correos nuevos.
  const BCR_TRANSFER_COMA = BCR_TRANSFER.replace(
    "Monto debitado ₡102.800,00",
    "Monto debitado ₡13.575,00, rebajado de su cuenta de ahorros",
  );
  const PROMERICA_COMPRA_COMA = PROMERICA_COMPRA.replace(
    "Monto CRC: 18,235.00",
    "Monto CRC: 13,575.00, cargado a su tarjeta",
  );

  it("BCR: «₡13.575,00, rebajado de…» son 13 575, no 1 357 500", () => {
    const [m] = bcrNotificationSource.parse(BCR_TRANSFER_COMA);
    expect(m!.amount).toBe(13575);
    expect(m!.currency).toBe("CRC");
  });

  it("Promerica: «CRC: 13,575.00, cargado a…» son 13 575, no 1 357 500", () => {
    const [m] = promericaNotificationSource.parse(PROMERICA_COMPRA_COMA);
    expect(m!.amount).toBe(13575);
    expect(m!.currency).toBe("CRC");
  });

  it("Davivienda ya era inmune por el ancla de dígito final", () => {
    const [m] = daviviendaNotificationSource.parse(DAVI_UBER_EATS, { from: "Alertas@davibank.cr" });
    expect(m!.amount).toBe(13575);
  });
});

describe("Router · con texto aplanado (HTML sin saltos) también funciona", () => {
  const flat = (s: string) => s.replace(/\s*\n\s*/g, " ");
  it("BCR, BN, Davivienda y Promerica aplanados", () => {
    expect(parseNotification(flat(BCR_CARD))[0]!.amount).toBe(14600);
    expect(parseNotification(flat(BN_COMPRA))[0]!.merchant).toBe("FERRETERIA SOL SA");
    expect(parseNotification(flat(DAVI_CLUB))[0]!.amount).toBe(17250);
    expect(parseNotification(flat(PROMERICA_COMPRA))[0]!.merchant).toBe(
      "ALMACENES COSTA RICA CARTAGO",
    );
    expect(parseNotification(flat(BAC_SINPE_ACREDITANDO))[0]!.kind).toBe("ingreso");
  });
  it("cada banco queda con su bankCode", () => {
    expect(parseNotification(BAC_COMPRA)[0]!.bankCode).toBe("BAC");
    expect(parseNotification(BCR_TRANSFER)[0]!.bankCode).toBe("BCR");
    expect(parseNotification(BN_UBER)[0]!.bankCode).toBe("BNCR");
    expect(parseNotification(PROMERICA_PAGO)[0]!.bankCode).toBe("PROMERICA");
  });
});
