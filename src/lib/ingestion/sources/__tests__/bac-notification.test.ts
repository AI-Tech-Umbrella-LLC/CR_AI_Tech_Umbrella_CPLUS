import { describe, it, expect } from "vitest";
import {
  bacNotificationSource,
  isDeclinedNotification,
} from "@/lib/ingestion/sources/bac-notification";
import { parseNotification } from "@/lib/ingestion/sources";

const parse = (t: string) => bacNotificationSource.parse(t);

const CARD_CRC = `Hola FLORENCIO, BAC Credomatic le informa.
A continuación le detallamos la transacción realizada:
Comercio: AUTO MERCADO VILLA SOL  Ciudad y país: SAN JOSE, Costa Rica
Fecha: Jul 13, 2026, 17:05  MASTER ***1470  Autorización: 400600
Referencia: 30004000  Tipo de Transacción: COMPRA  Monto: CRC 12,380.00`;

const CARD_USD = `Hola FLORENCIO, le detallamos la transacción realizada:
Comercio: Adobe  Ciudad y país: SAN JOSE, Costa Rica
Fecha: Jul 21, 2026, 10:40  VISA ***2580  Autorización: 500600
Referencia: 600500600700  Tipo de Transacción: COMPRA  Monto: USD 17.49`;

const SINPE_IN_DIVISA = `BAC Credomatic le comunica que recibió una transferencia SINPE con el número de referencia 20260709000000000000001 23 a su cuenta IBAN CR0001XXXX2345 por un monto de 4,000.00 Dólares por concepto ABC-PAGO-CAMBIO DE DIVISA, la cual se aplicó correctamente el día 9/7/2026 a las 7:30 AM.`;

const SINPE_IN_NORMAL = `BAC Credomatic le comunica que recibió una transferencia SINPE con el número de referencia 20260708000000456 a su cuenta IBAN CR0001XXXX2345 por un monto de 650.00 Dólares por concepto ABONO MUEBLE Y SILLA 10203040, la cual se aplicó correctamente el día 8/7/2026 a las 5:20 PM.`;

const SINPE_OUT = `BAC le comunica que la transferencia SINPE con el número de referencia 2026071510050060066 se aplicó con éxito en el ciclo del día 15/07/2026, debitando su cuenta IBAN CR0001XXXX2345 un monto de 84.00 Dolares, por concepto de Pago del Talleres Ejemplo. Día y hora 15/07/2026 08:12:30 p.m.`;

// Layout del correo: etiqueta y valor en LÍNEAS SEPARADAS (no inline).
const CARD_EMAIL_LUNA = `Comercio:
HELADOS LUNA
Ciudad y país:
SAN JOSE, Costa Rica
Fecha:
Jul 24, 2026, 14:35
MASTER
************1470
Tipo de Transacción:
COMPRA
Referencia:
600700800900
Monto:
CRC 5,400.00`;

describe("BAC · compra por correo (layout en líneas separadas)", () => {
  it("HELADOS LUNA: gasto, monto, fecha, comercio, referencia, último-4", () => {
    const [m] = parse(CARD_EMAIL_LUNA);
    expect(m).toBeDefined();
    expect(m!.kind).toBe("gasto");
    expect(m!.currency).toBe("CRC");
    expect(m!.amount).toBe(5400);
    expect(m!.occurredOn).toBe("2026-07-24");
    expect(m!.merchant).toBe("HELADOS LUNA");
    expect(m!.externalRef).toBe("600700800900");
    expect(m!.cardLast4).toBe("1470");
    expect(m!.confidence).toBeGreaterThanOrEqual(0.9);
  });
});

describe("BAC · plantilla 1 (compra con tarjeta)", () => {
  it("CRC: gasto, monto, fecha, comercio, referencia", () => {
    const [m] = parse(CARD_CRC);
    expect(m).toBeDefined();
    expect(m!.kind).toBe("gasto");
    expect(m!.currency).toBe("CRC");
    expect(m!.amount).toBe(12380);
    expect(m!.occurredOn).toBe("2026-07-13");
    expect(m!.merchant).toBe("AUTO MERCADO VILLA SOL");
    expect(m!.externalRef).toBe("30004000");
    expect(m!.confidence).toBe(0.95);
    expect(m!.bankCode).toBe("BAC");
    expect(m!.sourceKind).toBe("bank_notification");
  });

  it("USD: gasto, monto decimal, referencia larga", () => {
    const [m] = parse(CARD_USD);
    expect(m!.kind).toBe("gasto");
    expect(m!.currency).toBe("USD");
    expect(m!.amount).toBe(17.49);
    expect(m!.occurredOn).toBe("2026-07-21");
    expect(m!.merchant).toBe("Adobe");
    expect(m!.externalRef).toBe("600500600700");
  });
});

describe("BAC · plantilla 2 (SINPE recibido)", () => {
  it("USD con CAMBIO DE DIVISA → ingreso, confianza 0.6, prefijo en description", () => {
    const [m] = parse(SINPE_IN_DIVISA);
    expect(m!.kind).toBe("ingreso");
    expect(m!.currency).toBe("USD");
    expect(m!.amount).toBe(4000);
    expect(m!.occurredOn).toBe("2026-07-09");
    expect(m!.confidence).toBe(0.6);
    expect(m!.description.startsWith("[Cambio de divisa] ")).toBe(true);
    expect(m!.description).toContain("CAMBIO DE DIVISA");
  });

  it("USD concepto normal → ingreso, merchant = concepto, confianza 0.9", () => {
    const [m] = parse(SINPE_IN_NORMAL);
    expect(m!.kind).toBe("ingreso");
    expect(m!.currency).toBe("USD");
    expect(m!.amount).toBe(650);
    expect(m!.occurredOn).toBe("2026-07-08");
    expect(m!.merchant).toBe("ABONO MUEBLE Y SILLA 10203040");
    expect(m!.confidence).toBe(0.9);
  });
});

describe("BAC · plantilla 3 (SINPE debitado)", () => {
  it("USD → gasto, monto, fecha del ciclo", () => {
    const [m] = parse(SINPE_OUT);
    expect(m!.kind).toBe("gasto");
    expect(m!.currency).toBe("USD");
    expect(m!.amount).toBe(84);
    expect(m!.occurredOn).toBe("2026-07-15");
    expect(m!.confidence).toBe(0.9);
  });
});

describe("BAC · fallback sin fecha (#90)", () => {
  // Parece BAC (tiene monto+moneda) pero no calza plantilla → parseFallback, confianza 0.5.
  const FALLBACK = `BAC Credomatic le informa de un movimiento por USD 25.00 en su cuenta.`;

  it("no trae fecha → occurredOn '' (el poller la feche con receivedAt en la zona del usuario, no UTC-today)", () => {
    const [m] = parse(FALLBACK);
    expect(m).toBeDefined();
    expect(m!.confidence).toBe(0.5);
    expect(m!.amount).toBe(25);
    expect(m!.currency).toBe("USD");
    // El fix de #90: "" en vez de new Date() UTC, para NO esquivar fecharConReceivedAt del poller.
    expect(m!.occurredOn).toBe("");
  });
});

describe("BAC · no-notificación y registro", () => {
  it("texto de consulta → [] (no interfiere con la IA de texto)", () => {
    expect(parse("¿cuánto gasté este mes?")).toEqual([]);
    expect(parseNotification("¿cuánto gasté este mes?")).toEqual([]);
  });

  it("parseNotification enruta a BAC y devuelve el movimiento", () => {
    const movs = parseNotification(CARD_CRC);
    expect(movs).toHaveLength(1);
    expect(movs[0]!.amount).toBe(12380);
  });
});

describe("BAC · transacciones rechazadas", () => {
  it("un aviso de compra RECHAZADA no se propone como gasto (trae comercio y monto igual que una aprobada)", () => {
    const texto = `Hola FLORENCIO, BAC Credomatic le informa.
Su transacción fue RECHAZADA. A continuación le detallamos:
Comercio: AUTO MERCADO VILLA SOL  Ciudad y país: SAN JOSE, Costa Rica
Fecha: Jul 13, 2026, 17:05  MASTER ***1470  Autorización: 400600
Referencia: 30004000  Tipo de Transacción: COMPRA  Monto: CRC 12,380.00`;
    expect(isDeclinedNotification(texto)).toBe(true);
    expect(bacNotificationSource.parse(texto)).toEqual([]);
  });

  it("«declinada» y «denegada» también cuentan, con o sin acento", () => {
    expect(isDeclinedNotification("Transacción declinada por fondos insuficientes")).toBe(true);
    expect(isDeclinedNotification("Compra denegada")).toBe(true);
    expect(isDeclinedNotification("Compra aprobada en AUTOMERCADO")).toBe(false);
  });
});
