import { describe, expect, it } from "vitest";
import {
  avisoDelTelefono,
  comercioSinLugar,
  leerNotificacion,
  TOPES,
  type AvisoDelTelefono,
  type Lectura,
} from "@/lib/ingestion/telefono/leer-notificacion";

/** Todos los textos son inventados: comercios, montos, tarjetas y códigos. */

const aviso = (over: Partial<AvisoDelTelefono>): AvisoDelTelefono => ({
  app: "",
  titulo: "",
  subtitulo: "",
  texto: "",
  fecha: "",
  ...over,
});
const leer = (over: Partial<AvisoDelTelefono>): Lectura =>
  leerNotificacion(avisoDelTelefono(aviso(over))!, "CRC");
const delBanco = (texto: string, over: Partial<AvisoDelTelefono> = {}) =>
  leer({ app: "BAC Credomatic", titulo: "Notificación", texto, ...over });

const BANCO = "BAC Visa •• 4242";
const COMERCIO = "CAFE PRUEBA. SAN JOSE, SAN JOSE";
const MONTO = "₡12.345,00";
const ORDENES = [
  [BANCO, COMERCIO, MONTO],
  [BANCO, MONTO, COMERCIO],
  [COMERCIO, BANCO, MONTO],
  [COMERCIO, MONTO, BANCO],
  [MONTO, BANCO, COMERCIO],
  [MONTO, COMERCIO, BANCO],
] as const;

describe("notificación de Wallet", () => {
  const esperado = {
    tipo: "pago",
    canal: "notificacion:wallet",
    amount: 12345,
    currency: "CRC",
    merchant: "CAFE PRUEBA",
    tarjeta: BANCO,
    cardLast4: "4242",
    exacta: true,
  };

  it.each(ORDENES)(
    "las tres partes en cualquier orden: %s / %s / %s",
    (titulo, subtitulo, texto) => {
      expect(leer({ app: "Wallet", titulo, subtitulo, texto })).toMatchObject(esperado);
      // El nombre de la app puede llegar vacío.
      expect(leer({ titulo, subtitulo, texto })).toMatchObject(esperado);
    },
  );

  it("las tres en el cuerpo, en líneas, o el título y el resto en el cuerpo", () => {
    expect(leer({ texto: ORDENES[0].join("\n") })).toMatchObject(esperado);
    expect(leer({ titulo: BANCO, texto: `${COMERCIO}\n${MONTO}` })).toMatchObject(esperado);
  });

  it.each([
    ["₡12.345,00", 12345, "CRC"],
    ["₡12.345", 12345, "CRC"],
    ["₡12,345.50", 12345.5, "CRC"],
    ["₡\u200e5\u202f000,00", 5000, "CRC"],
    ["CRC 2.500", 2500, "CRC"],
    ["$12.34", 12.34, "USD"],
    ["$12", 12, "USD"],
    ["US$1,234.50", 1234.5, "USD"],
    ["12,34 USD", 12.34, "USD"],
    ["₡123.456.789,55", 123456789.55, "CRC"],
  ])("monto %s", (monto, amount, currency) => {
    expect(leer({ app: "Wallet", titulo: BANCO, subtitulo: COMERCIO, texto: monto })).toMatchObject(
      {
        tipo: "pago",
        amount,
        currency,
      },
    );
  });

  it.each([
    ["CAFE PRUEBA. SAN JOSE, SAN JOSE", "CAFE PRUEBA"],
    ["DEMO.COM S.A. HEREDIA, HEREDIA", "DEMO.COM S.A"],
    ["LIBRERIA EJEMPLO; ALAJUELA, ALAJUELA", "LIBRERIA EJEMPLO"],
    ["CAFE PRUEBA", null],
    ["DEMO, EJEMPLO Y PRUEBA", null],
  ])("«%s» → %s", (parte, comercio) => {
    expect(comercioSinLugar(parte)).toBe(comercio);
  });

  it("comercio sin lugar: se reconoce si la otra parte es una tarjeta", () => {
    expect(
      leer({ app: "Wallet", titulo: "CAFE PRUEBA", subtitulo: "Visa Demo", texto: MONTO }),
    ).toMatchObject({ merchant: "CAFE PRUEBA", tarjeta: "Visa Demo", exacta: true });
  });

  it("si no se distingue el comercio, se lee pero espera a la persona", () => {
    expect(
      leer({ app: "Wallet", titulo: "CAFE PRUEBA", subtitulo: "ALGO MAS", texto: MONTO }),
    ).toMatchObject({ tipo: "pago", exacta: false });
  });

  it("un comercio que se llama como una palabra vedada sigue siendo un comercio", () => {
    expect(
      leer({ app: "Wallet", titulo: BANCO, subtitulo: "LA CLAVE. LIMON, LIMON", texto: MONTO }),
    ).toMatchObject({ tipo: "pago", merchant: "LA CLAVE" });
  });

  it.each([
    ["Pago rechazado", "rechazo"],
    ["Reembolso", "no-es-gasto"],
    ["Compra anulada", "no-es-gasto"],
  ])("Wallet dice «%s»: no es un gasto", (estado, motivo) => {
    expect(
      leer({ app: "Wallet", titulo: BANCO, subtitulo: COMERCIO, texto: `${estado}\n${MONTO}` }),
    ).toEqual({ tipo: "descartado", motivo });
  });

  it.each([
    ["Código 482913. Válido 5 minutos, no lo comparta", "codigo"],
    ["482913. SAN JOSE, SAN JOSE", "codigo"],
    ["Token 482913. SAN JOSE, SAN JOSE", "codigo"],
    ["Expira en 5 minutos. Gracias, BAC", "codigo"],
    ["Tarjeta rechazada. SAN JOSE, SAN JOSE", "rechazo"],
  ])("«%s» no es un comercio aunque tenga su forma", (parte, motivo) => {
    for (const app of ["", "Wallet"])
      expect(leer({ app, titulo: "BAC", subtitulo: MONTO, texto: parte })).toEqual({
        tipo: "descartado",
        motivo,
      });
  });

  describe("el monto y la tarjeta en el mismo renglón (como podría avisar Google Wallet)", () => {
    const GOOGLE = "Google Wallet com.google.android.apps.walletnfcrel";
    const enGoogle = (texto: string, over: Partial<AvisoDelTelefono> = {}) =>
      leer({ app: GOOGLE, titulo: "CAFE PRUEBA", texto, ...over });

    it.each([
      ["₡2,500.00 con Visa •••• 0000", 2500, "CRC", "Visa •••• 0000", "0000"],
      ["₡2.500,00 con Visa •••• 0000", 2500, "CRC", "Visa •••• 0000", "0000"],
      ["CRC\u00a02,500.00 with Visa ••0000", 2500, "CRC", "Visa ••0000", "0000"],
      [
        "$12.34 con Mastercard terminada en 0000.",
        12.34,
        "USD",
        "Mastercard terminada en 0000.",
        "0000",
      ],
      ["US$12.34 usando Personal •••• 0000", 12.34, "USD", "Personal •••• 0000", "0000"],
      ["₡2.500 con BAC Crédito", 2500, "CRC", "BAC Crédito", null],
    ])("«%s»", (texto, amount, currency, tarjeta, cardLast4) => {
      expect(enGoogle(texto)).toMatchObject({
        tipo: "pago",
        canal: "notificacion:wallet",
        amount,
        currency,
        merchant: "CAFE PRUEBA",
        tarjeta,
        cardLast4,
      });
    });

    it("espera siempre a la persona: ese formato todavía no se vio en un teléfono", () => {
      expect(enGoogle("₡2,500.00 con Visa •••• 0000")).toMatchObject({ exacta: false });
      expect(enGoogle("₡2,500.00")).toMatchObject({ exacta: true });
    });

    it.each([
      ["₡2,500.00 con Visa •••• 0000. Código 482913"],
      ["₡2,500.00 con Visa 482913"],
      ["₡2,500.00 con el código 482913"],
      ["₡2,500.00 con tu clave dinámica"],
      ["₡2,500.00 con Visa rechazada"],
      ["₡2,500.00 con descuento en tu próxima compra"],
      ["+₡2,500.00 con Visa •••• 0000"],
      ["Hasta ₡2,500.00 con Visa •••• 0000"],
    ])("«%s» no pasa por un pago", (texto) => {
      expect(enGoogle(texto).tipo).toBe("descartado");
    });

    it("lo que no parece un comercio tampoco pasa", () => {
      for (const titulo of ["482913", "Tarjeta rechazada", "Tu código 482913", "Reembolso"])
        expect(enGoogle("₡2,500.00 con Visa •••• 0000", { titulo }).tipo, titulo).toBe(
          "descartado",
        );
    });

    it("solo en una billetera: en la app de un banco, o sin saber cuál es, no alcanza", () => {
      for (const app of ["", "BAC Credomatic", "Tienda Ejemplo com.ejemplo.tienda"])
        expect(enGoogle("₡2,500.00 con Visa •••• 0000", { app }).tipo, app).toBe("descartado");
    });

    it("si el monto ya vino en su renglón, no se separa nada", () => {
      expect(enGoogle("₡2,500.00", { subtitulo: "₡900 con Visa •••• 0000" })).toMatchObject({
        amount: 2500,
      });
    });
  });

  it("un monto con «+» es plata que vuelve", () => {
    expect(
      leer({ app: "Wallet", titulo: BANCO, subtitulo: COMERCIO, texto: "+₡12.345,00" }),
    ).toEqual({ tipo: "descartado", motivo: "no-es-gasto" });
  });

  it("sin app, una forma incompleta no alcanza", () => {
    for (const partes of [
      { titulo: "Tu pedido", texto: MONTO },
      { titulo: COMERCIO, subtitulo: "Tu pedido va en camino", texto: MONTO },
    ])
      expect(leer(partes)).toMatchObject({ tipo: "descartado" });
  });
});

describe("app del banco y SMS", () => {
  it.each([
    ["Compra aprobada por ₡5.000,00 en CAFE PRUEBA con su tarjeta ***4242.", 5000, "CRC"],
    ["Compra por CRC 5,000.00 en CAFE PRUEBA. Tarjeta terminada en 4242.", 5000, "CRC"],
    ["Compra por USD 19.99 en CAFE PRUEBA con tarjeta ***4242", 19.99, "USD"],
    ["Pagaste ₡5.000 en CAFE PRUEBA. Tarjeta ****4242", 5000, "CRC"],
  ])("%s", (texto, amount, currency) => {
    expect(delBanco(texto)).toMatchObject({
      tipo: "pago",
      canal: "notificacion:app",
      amount,
      currency,
      merchant: "CAFE PRUEBA",
      cardLast4: "4242",
      tarjeta: "BAC Credomatic",
      exacta: false,
    });
  });

  it("un SMS del banco, sin su nombre en la app", () => {
    expect(
      leer({ app: "Mensajes", titulo: "2424", texto: "BCR: compra por ₡5.000 en CAFE PRUEBA" }),
    ).toMatchObject({ tipo: "pago", canal: "notificacion:sms", exacta: false });
  });

  it("sin el nombre de la app ni del banco, una compra hecha se lee y espera a la persona", () => {
    for (const app of ["", "com.demo.banca"])
      expect(
        leer({ app, titulo: "Notificación", texto: "Compra aprobada por ₡5.000 en CAFE PRUEBA" }),
      ).toMatchObject({
        tipo: "pago",
        amount: 5000,
        merchant: "CAFE PRUEBA",
        tarjeta: null,
        exacta: false,
      });
  });

  it("el identificador de la app también sirve", () => {
    expect(
      leer({ app: "com.apple.MobileSMS", texto: "BCR: compra por ₡5.000 en CAFE PRUEBA" }),
    ).toMatchObject({ canal: "notificacion:sms" });
    expect(
      leer({ app: "com.apple.Passbook", titulo: BANCO, subtitulo: COMERCIO, texto: MONTO }),
    ).toMatchObject({ canal: "notificacion:wallet" });
  });

  it.each([
    ["Compra por ₡5.000 en Super Demo con tarjeta ***4242", "Super Demo"],
    ["Compra por ₡5.000 en DEPOSITO DEMO", "DEPOSITO DEMO"],
    ["Compra por ₡5.000 en ABONOS AGRO DEMO", "ABONOS AGRO DEMO"],
    ["Compra por ₡5.000 en CLAVE DEMO", "CLAVE DEMO"],
    [
      "Compra aprobada por ₡5.000 en CAFE PRUEBA. ¿No la reconoce? Bloquee su tarjeta",
      "CAFE PRUEBA",
    ],
    ["Compra por ₡5.000 en CAFE PRUEBA. ¿No fue usted? Llame al 2200-0000", "CAFE PRUEBA"],
    ["Compra por ₡5.000 en CAFE PRUEBA. Aut 000111. No comparta su PIN", "CAFE PRUEBA"],
    ["Se realizó un cargo por ₡5.000 a su tarjeta terminada en 4242", null],
  ])("%s → %s", (texto, merchant) => {
    expect(delBanco(texto)).toMatchObject({ tipo: "pago", amount: 5000, merchant });
  });

  it("sin el nombre de la app, un SMS se reconoce por el número que lo manda", () => {
    expect(leer({ titulo: "2424", texto: "BCR: compra por ₡5.000 en CAFE PRUEBA" })).toMatchObject({
      canal: "notificacion:sms",
    });
  });

  it("el saldo que viene con la compra no es el monto", () => {
    for (const texto of [
      "Saldo disponible ₡900.000,00. Compra por ₡5.000,00 en CAFE PRUEBA",
      "Compra por ₡5.000,00 en CAFE PRUEBA. Su saldo disponible es ₡900.000,00",
    ])
      expect(delBanco(texto)).toMatchObject({ tipo: "pago", amount: 5000 });
  });

  it("los pies de siempre no esconden una compra", () => {
    for (const pie of [
      "Nunca comparta su clave.",
      "El banco no le pedirá su PIN.",
      "Si no reconoce esta compra, llame al 2200-0000 para anularla.",
    ])
      expect(delBanco(`Compra por ₡5.000,00 en CAFE PRUEBA. ${pie}`)).toMatchObject({
        tipo: "pago",
        amount: 5000,
      });
  });

  it("solo una plantilla exacta puede registrarse sola", () => {
    const texto = [
      "Comercio: CAFE PRUEBA",
      "Ciudad y país: SAN JOSE, Costa Rica",
      "Fecha: Dec 27, 2026, 10:15",
      "VISA ***********4242",
      "Autorización: 000111",
      "Referencia: 900000000001",
      "Tipo de Transacción: COMPRA",
      "Monto: CRC 5,000.00",
    ].join("\n");
    expect(delBanco(texto)).toMatchObject({
      tipo: "pago",
      merchant: "CAFE PRUEBA",
      occurredOn: "2026-12-27",
      exacta: true,
    });
  });
});

describe("lo que se descarta, solo con el motivo", () => {
  it.each([
    ["Tu código es 482913. No lo compartas.", "codigo"],
    ["482913 es su clave para la compra de ₡25.000 en CAFE PRUEBA", "codigo"],
    ["Compra por ₡25.000 en CAFE PRUEBA. 482913. Nunca comparta este código.", "codigo"],
    ["Compra por ₡25.000 482913 en CAFE PRUEBA. No comparta este código.", "codigo"],
    ["482913 ₡25.000 compra en CAFE PRUEBA. No comparta este código.", "codigo"],
    ["Compra por ₡25.000 en CAFE PRUEBA. 482 913 No comparta su clave", "codigo"],
    ["Compra por ₡25.000 en CAFE PRUEBA. X7K9P2 No comparta su token", "codigo"],
    ["Código de autorización 482913 para la compra de ₡25.000 en CAFE PRUEBA", "codigo"],
    ["Your verification code is 482913. Purchase $25.00 at DEMO", "codigo"],
    ["CVV dinámico 123 para tu compra de ₡25.000", "codigo"],
    ["Aprobá en la app para autorizar la compra de ₡25.000 en CAFE PRUEBA", "por-aprobar"],
    ["¿Autorizás la compra de ₡25.000 en CAFE PRUEBA?", "por-aprobar"],
    ["Compra pendiente de aprobación por ₡25.000 en CAFE PRUEBA", "por-aprobar"],
    ["Use 482913 para su compra en TIENDA DEMO por USD 25.00", "codigo"],
    ["482913 para tu compra de ₡25.000 en CAFE PRUEBA", "codigo"],
    ["Transacción no exitosa en SUPER DEMO por ₡5.000", "rechazo"],
    ["Transferencia entre cuentas por ₡50.000,00", "no-es-gasto"],
    ["Transferencia entre mis cuentas por ₡50.000,00", "no-es-gasto"],
    ["LUCIA DEMO le envió ₡5.000,00 por SINPE Móvil", "no-es-gasto"],
    ["Disposición de efectivo por ₡20.000,00", "no-es-gasto"],
    ["Con tu tarjeta BAC paga tu compra de ₡50.000 en 3 cuotas", "promocion"],
    ["Autorización 482913, compra de ₡25.000 en CAFE PRUEBA. No comparta este código", "codigo"],
    ["Compra rechazada por ₡5.000 en CAFE PRUEBA. Nunca comparta su clave", "rechazo"],
    ["Compra rechazada por ₡5.000 en CAFE PRUEBA", "rechazo"],
    ["Su compra por ₡5.000 en CAFE PRUEBA no fue aprobada", "rechazo"],
    ["Fondos insuficientes: compra por ₡5.000 en CAFE PRUEBA", "rechazo"],
    ["Se reversó la compra por ₡5.000 en CAFE PRUEBA", "no-es-gasto"],
    ["Devolución de ₡5.000 de CAFE PRUEBA", "no-es-gasto"],
    ["Compra anulada por ₡5.000 en CAFE PRUEBA", "no-es-gasto"],
    ["Retiro por ₡20.000 en cajero automático", "no-es-gasto"],
    ["Transferencia entre sus cuentas por ₡20.000", "no-es-gasto"],
    ["Transferencia a cuenta propia por ₡20.000", "no-es-gasto"],
    ["Pago de tarjeta por ₡20.000 aplicado", "no-es-gasto"],
    ["Recibiste una transferencia SINPE por ₡20.000", "no-es-gasto"],
    ["Comprá con 20% de descuento: compra mínima ₡20.000", "promocion"],
    ["Por cada compra realizada de ₡10.000 participás en el sorteo", "promocion"],
    ["Aprovechá: tasa cero en tus compras desde ₡50.000", "promocion"],
    ["Tu saldo disponible es ₡250.000,00", "sin-pago"],
    ["Pago mínimo ₡25.000, vence el 05/01/2027", "sin-pago"],
    ["Ingresaste a la banca en línea", "sin-pago"],
  ])("%s", (texto, motivo) => {
    expect(delBanco(texto)).toEqual({ tipo: "descartado", motivo });
    // En el título, en el subtítulo o por SMS, lo mismo.
    expect(leer({ app: "BAC", subtitulo: texto })).toEqual({ tipo: "descartado", motivo });
    expect(leer({ app: "Mensajes", titulo: "BAC", texto })).toEqual({
      tipo: "descartado",
      motivo,
    });
  });

  it("la compra de una tienda, o una sin monto, no es un pago", () => {
    expect(leer({ app: "Pedidos Demo", texto: "Tu compra por ₡5.000 va en camino" })).toEqual({
      tipo: "descartado",
      motivo: "sin-pago",
    });
    expect(delBanco("Compra aprobada en CAFE PRUEBA")).toMatchObject({ tipo: "descartado" });
  });

  it("lo que se pasa del largo y los avisos de CARTERA+", () => {
    expect(delBanco(`Compra por ₡5.000 en CAFE. ${"x".repeat(TOPES.texto)}`)).toEqual({
      tipo: "descartado",
      motivo: "largo",
    });
    expect(leer({ app: "CARTERA+", texto: "BAC: compra por ₡5.000 en CAFE" })).toEqual({
      tipo: "descartado",
      motivo: "propia",
    });
  });
});

describe("qué cuerpo es un aviso", () => {
  it.each([
    [{ comercio: "Café Prueba", monto: "₡5.000" }],
    [{ comercio: "Café Prueba", texto: "algo" }],
    [{ monto: 5000, titulo: "algo" }],
    [{ nombre: "Café Prueba", app: "Wallet" }],
    [{}],
    [null],
    [[]],
    ["texto"],
  ])("%j es el atajo de siempre", (cuerpo) => {
    expect(avisoDelTelefono(cuerpo)).toBeNull();
  });

  it("con los campos vacíos es una prueba, y lo que no es texto vale vacío", () => {
    const a = avisoDelTelefono({ app: "", titulo: null, texto: { x: 1 }, comercio: "", fecha: "" });
    expect(a).toEqual(aviso({}));
    expect(leerNotificacion(a!, "CRC")).toEqual({ tipo: "prueba" });
  });
});
