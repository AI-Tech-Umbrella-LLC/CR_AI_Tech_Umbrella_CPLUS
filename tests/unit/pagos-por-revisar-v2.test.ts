/**
 * Los pagos que llegaron solos en `/m` v2 (`lib/pagos-por-revisar-v2`): la tarjeta de Hoy, el grupo
 * de Transacciones y la hoja. Qué se lee, en qué orden, qué se pregunta y qué se le manda a cada
 * acción. Lo que hacen esas acciones se prueba en `completar-monto` y `unir-aviso-con-pago`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { importeExacto } from "@/modules/financial-base/engine/por-revisar";
import type {
  PagoSinMontoView,
  PendingProposalView,
} from "@/modules/financial-base/services/ingest-proposals-view";

import {
  borradorDe,
  cargaDelPago,
  cuandoFue,
  cuantosEsperan,
  pagosPorRevisarV2,
  pasaElPago,
  sobresParaTocar,
  type SobreDelPago,
} from "../../src/app/(mobile)/m/lib/pagos-por-revisar-v2";

const HOY = "2026-12-18"; // viernes
const conMonto = (over: Partial<PendingProposalView> = {}): PendingProposalView => ({
  id: "p1",
  kind: "gasto",
  amount: 12_500,
  currency: "CRC",
  occurredOn: HOY,
  merchant: "Café Prueba",
  cardLast4: null,
  cardLabel: null,
  confidence: 0.95,
  bankCode: null,
  externalRef: null,
  sourceKind: "apple_wallet",
  possibleDuplicate: null,
  creado: "2026-12-18T15:00:00Z",
  ...over,
});
const sinMonto = (over: Partial<PagoSinMontoView> = {}): PagoSinMontoView => ({
  id: "s1",
  merchant: "Parqueo Prueba",
  occurredOn: HOY,
  hora: "3:37 p. m.",
  currency: "CRC",
  creado: "2026-12-18T21:37:00Z",
  ...over,
});
const armar = (
  proposals: PendingProposalView[],
  sin: PagoSinMontoView[] = [],
  sugerir: (c: string) => string | null = () => null,
) => pagosPorRevisarV2({ proposals, sinMonto: sin }, HOY, sugerir);

describe("lo que avisó una notificación del teléfono", () => {
  const toque = conMonto({ id: "t1", llegoPor: ["toque"], creado: "2026-12-18T15:00:00Z" });
  const aviso = conMonto({
    id: "n1",
    merchant: "OTRO NOMBRE",
    llegoPor: ["notificacion:app"],
    creado: "2026-12-18T15:02:00Z",
  });
  const con = (p: PendingProposalView, porNotificacion?: true) => ({
    duda: { pagoId: p.id, estado: "pendiente" as const },
    description: p.merchant,
    amount: p.amount,
    currency: p.currency,
    occurredOn: p.occurredOn,
    ...(porNotificacion ? { porNotificacion } : {}),
  });
  const preguntas = (pagos: PendingProposalView[]) =>
    Object.fromEntries(armar(pagos).map((p) => [p.id, p.dudas.map((d) => d.pregunta)]));

  it("dice cómo llegó", () => {
    expect(armar([aviso])[0]!.llego).toBe("Notificación del teléfono");
  });

  it("pregunta desde los dos lados, y cada uno nombra a quien avisó del otro", () => {
    expect(preguntas([toque, { ...aviso, possibleDuplicate: con(toque) }])).toEqual({
      n1: ["Apple Pay nos avisó de uno en Café Prueba por ₡12.500, hoy."],
      t1: ["Tu teléfono nos avisó de uno en OTRO NOMBRE por ₡12.500, hoy."],
    });
    expect(preguntas([aviso, { ...toque, possibleDuplicate: con(aviso, true) }])).toEqual({
      t1: ["Tu teléfono nos avisó de uno en OTRO NOMBRE por ₡12.500, hoy."],
      n1: ["Apple Pay nos avisó de uno en Café Prueba por ₡12.500, hoy."],
    });
  });
});

describe("los pagos, como se leen", () => {
  it("sin pagos no hay nada que mostrar", () => {
    expect(armar([])).toEqual([]);
  });

  it("uno con monto: cuánto, dónde, cuándo y cómo llegó; le falta el sobre", () => {
    expect(armar([conMonto()])[0]).toMatchObject({
      monto: 12_500,
      importe: "₡12.500",
      titulo: "Café Prueba",
      cuando: "Hoy",
      llego: "Apple Pay",
      marca: "Falta el sobre",
      dudas: [],
    });
  });

  it("uno sin monto lo dice, y trae la hora para reconocerlo", () => {
    expect(armar([], [sinMonto()])[0]).toMatchObject({
      monto: null,
      importe: null,
      cuando: "Hoy, 3:37 p. m.",
      marca: "Falta el monto",
    });
  });

  it("del más reciente al más viejo, mezclando los que tienen monto y los que no", () => {
    const ids = armar(
      [
        conMonto({ id: "ayer", occurredOn: "2026-12-17" }),
        conMonto({ id: "temprano", creado: "2026-12-18T12:00:00Z" }),
      ],
      [sinMonto({ id: "ultimo" })],
    ).map((p) => p.id);
    expect(ids).toEqual(["ultimo", "temprano", "ayer"]);
  });

  it("cada importe en su moneda y sin perder céntimos", () => {
    expect(armar([conMonto({ amount: 31.75, currency: "USD" })])[0]!.importe).toBe("$31,75");
    expect(importeExacto(123_456_789.55, "CRC")).toBe("₡123.456.789,55");
    expect(importeExacto(123_456_789, "CRC")).toBe("₡123.456.789");
  });

  it("cuándo: hoy, ayer, el día con su mes, y el año si no es este", () => {
    expect(cuandoFue("2026-12-17", HOY)).toBe("Ayer");
    expect(cuandoFue("2026-12-15", HOY)).toBe("Mar 15 dic");
    expect(cuandoFue("2025-12-15", HOY)).toBe("Lun 15 dic 2025");
  });

  it("cuántos: en singular, en plural, y «pagos» si hay ingresos mezclados", () => {
    const g = { tipo: "gasto" as const };
    const i = { tipo: "ingreso" as const };
    expect(cuantosEsperan([g])).toBe("Un pago por guardar");
    expect(cuantosEsperan([i])).toBe("Un ingreso por guardar");
    expect(cuantosEsperan([g, g, g])).toBe("3 pagos por guardar");
    expect(cuantosEsperan([g, i])).toBe("2 pagos por guardar");
  });

  it("se ofrece recordar el comercio de un gasto que dice dónde, de Apple Pay o del correo", () => {
    const recordable = (o: Partial<PendingProposalView>) => armar([conMonto(o)])[0]!.recordable;
    expect(recordable({})).toBe(true);
    expect(recordable({ merchant: null })).toBe(false);
    expect(recordable({ sourceKind: "bank_notification", bankCode: "BAC" })).toBe(true);
    expect(recordable({ kind: "ingreso" })).toBe(false);
  });

  it("avisa cuando el monto del correo no se leyó con seguridad", () => {
    expect(armar([conMonto({ confidence: 0.6 })])[0]!.montoDudoso).toBe(true);
    expect(armar([conMonto({ confidence: 0.7 })])[0]!.montoDudoso).toBe(false);
  });

  it("el buscador y las píldoras de Transacciones también valen para ellos", () => {
    const pago = armar([conMonto()])[0]!;
    const pasa = (filtro: "todo" | "gastos" | "ingresos" | "sin_sobre", texto = "") =>
      pasaElPago(pago, { filtro, texto });
    expect([pasa("todo"), pasa("gastos"), pasa("sin_sobre")]).toEqual([true, true, true]);
    expect(pasa("ingresos")).toBe(false);
    expect([pasa("todo", "cafe"), pasa("todo", "12.500"), pasa("todo", "farmacia")]).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe("las dudas se ven y se contestan antes de guardar", () => {
  it("se parece a un movimiento que ya está: se pregunta con sus datos", () => {
    const [p] = armar([
      conMonto({
        possibleDuplicate: {
          transactionId: "t1",
          description: "Café Prueba",
          amount: 12_500,
          currency: "CRC",
          occurredOn: "2026-12-17",
        },
      }),
    ]);
    expect(p!.dudas).toEqual([
      {
        clave: "p1:t1",
        pregunta: "Ya registraste Café Prueba por ₡12.500, ayer.",
        no: "No, es otro",
        con: { tipo: "movimiento", movimientoId: "t1" },
      },
    ]);
  });

  const aviso = conMonto({
    id: "aviso",
    sourceKind: "bank_notification",
    bankCode: "BAC",
    merchant: "COMERCIO XZ",
    amount: 8800,
    possibleDuplicate: {
      duda: { pagoId: "pago", estado: "pendiente" },
      description: "Panadería Prueba",
      amount: 8800,
      currency: "CRC",
      occurredOn: "2026-12-15",
    },
  });

  it("aviso del banco y pago de Apple Pay: la pregunta sale en los DOS, con la misma clave", () => {
    const pagos = armar([aviso, conMonto({ id: "pago", merchant: "Panadería Prueba" })]);
    const de = (id: string) => pagos.find((p) => p.id === id)!.dudas;
    expect(de("aviso")[0]!.pregunta).toBe(
      "Apple Pay nos avisó de uno en Panadería Prueba por ₡8.800, el 15 dic.",
    );
    expect(de("pago")[0]!.pregunta).toBe(
      "Tu banco nos avisó de uno en COMERCIO XZ por ₡8.800, hoy.",
    );
    expect(de("pago")[0]!.clave).toBe(de("aviso")[0]!.clave);
    expect(de("pago")[0]!.con).toEqual({
      tipo: "apple-pay",
      avisoId: "aviso",
      pagoId: "pago",
      estado: "pendiente",
    });
  });

  it("también en un pago sin monto: no se completa a mano por encima de la pregunta", () => {
    const conDuda = {
      ...aviso,
      possibleDuplicate: {
        duda: { pagoId: "s1", estado: "sin_monto" as const },
        description: null,
        amount: null,
        currency: "CRC",
        occurredOn: HOY,
      },
    };
    const pagos = armar([conDuda], [sinMonto()]);
    expect(pagos.find((p) => p.id === "s1")!.dudas).toHaveLength(1);
    expect(pagos.find((p) => p.id === "aviso")!.dudas[0]!.pregunta).toBe(
      "Apple Pay nos avisó de uno hoy, sin monto.",
    );
  });

  it("dos dudas en el mismo aviso se preguntan las dos, y la clave lleva los dos lados", () => {
    const [p] = armar([
      {
        ...aviso,
        possibleDuplicate: {
          transactionId: "t1",
          description: "Otro",
          amount: 8800,
          currency: "CRC",
          occurredOn: HOY,
        },
        otraDuda: aviso.possibleDuplicate as PendingProposalView["otraDuda"],
      },
    ]);
    expect(p!.dudas.map((d) => d.clave)).toEqual(["aviso:t1", "aviso:pago"]);
  });

  it("con una duda sin contestar no sale ninguna carga, aunque haya sobre", () => {
    const pago = armar([conMonto()])[0]!;
    expect(cargaDelPago(pago, { ...borradorDe(pago), sobreId: "s" }, 1)).toEqual({
      que: "falta",
      mensaje: "Primero contanos si es el mismo pago.",
    });
  });
});

describe("qué se le manda a cada acción", () => {
  const pago = armar([conMonto()])[0]!;
  const b = { ...borradorDe(pago), sobreId: "sobre-1" };

  it("lo mínimo: el sobre y recordar el comercio, que viene encendido", () => {
    expect(cargaDelPago(pago, b, 0)).toEqual({
      que: "confirmar",
      correcciones: { categoryId: "sobre-1", recordarComercio: true },
    });
    expect(cargaDelPago(pago, { ...b, recordar: false }, 0)).toEqual({
      que: "confirmar",
      correcciones: { categoryId: "sobre-1" },
    });
  });

  it("sin sobre no se guarda", () => {
    expect(cargaDelPago(pago, borradorDe(pago), 0)).toEqual({
      que: "falta",
      mensaje: "Elegí el sobre.",
    });
  });

  it("solo viaja lo corregido; la moneda es la del pago, no la de la cuenta", () => {
    expect(
      cargaDelPago(
        pago,
        {
          ...b,
          monto: 13_000.5,
          moneda: "USD",
          fecha: "2026-12-17",
          comercio: " Café Nuevo ",
          nota: " con Ana ",
          recordar: false,
        },
        0,
      ),
    ).toEqual({
      que: "confirmar",
      correcciones: {
        amount: 13_000.5,
        currency: "USD",
        occurredOn: "2026-12-17",
        merchant: "Café Nuevo",
        note: "con Ana",
        categoryId: "sobre-1",
      },
    });
  });

  it("un monto vacío, en cero o una fecha que no existe se dicen; no se reemplazan", () => {
    const falta = (over: object) => cargaDelPago(pago, { ...b, ...over }, 0);
    expect(falta({ monto: undefined })).toEqual({
      que: "falta",
      mensaje: "Escribí un monto mayor a cero.",
    });
    expect(falta({ monto: 0 }).que).toBe("falta");
    expect(falta({ fecha: "2026-02-30" })).toEqual({
      que: "falta",
      mensaje: "Elegí una fecha válida.",
    });
  });

  it("sin monto: primero se escribe, y va por la acción que lo completa", () => {
    const sin = armar([], [sinMonto()])[0]!;
    const borrador = { ...borradorDe(sin), sobreId: "sobre-1" };
    expect(cargaDelPago(sin, borrador, 0)).toEqual({
      que: "falta",
      mensaje: "Escribí cuánto pagaste.",
    });
    expect(cargaDelPago(sin, { ...borrador, monto: 1500.5 }, 0)).toEqual({
      que: "completar",
      monto: 1500.5,
      moneda: "CRC",
      correcciones: { categoryId: "sobre-1", recordarComercio: true },
    });
  });
});

describe("los sobres para tocar", () => {
  const s = (
    id: string,
    frasco: string | null,
    over: Partial<SobreDelPago> = {},
  ): SobreDelPago => ({
    id,
    nombre: id,
    frasco,
    para: "gasto",
    propio: true,
    ...over,
  });
  const sobres = [
    s("cafe", "Alimentación"),
    s("super", "Alimentación"),
    s("delivery", "Alimentación", { propio: false }),
    s("farmacia", "Salud"),
    s("salario", "Ingresos", { para: "ingreso" }),
  ];

  it("el sugerido primero y una sola vez; después, por frasco", () => {
    const { grupos, hayMas } = sobresParaTocar(
      sobres,
      { tipo: "gasto", sugeridoId: "farmacia" },
      false,
    );
    expect(grupos.map((g) => [g.titulo, g.sobres.map((x) => x.id)])).toEqual([
      ["Sugerido", ["farmacia"]],
      ["Alimentación", ["cafe", "super"]],
    ]);
    expect(hayMas).toBe(true);
  });

  it("«Ver todos» suma los que el hogar no usa, sin mezclar los de ingreso", () => {
    const { grupos, hayMas } = sobresParaTocar(sobres, { tipo: "gasto", sugeridoId: null }, true);
    expect(grupos.flatMap((g) => g.sobres.map((x) => x.id))).toEqual([
      "cafe",
      "super",
      "delivery",
      "farmacia",
    ]);
    expect(hayMas).toBe(false);
  });

  it("una cuenta que todavía no usa ninguno los ve todos", () => {
    const ajenos = sobres.map((x) => ({ ...x, propio: false }));
    const { grupos, hayMas } = sobresParaTocar(ajenos, { tipo: "gasto", sugeridoId: null }, false);
    expect(grupos.flatMap((g) => g.sobres)).toHaveLength(4);
    expect(hayMas).toBe(false);
  });

  it("un ingreso solo ve sobres de ingreso", () => {
    const { grupos } = sobresParaTocar(sobres, { tipo: "ingreso", sugeridoId: null }, false);
    expect(grupos.flatMap((g) => g.sobres.map((x) => x.id))).toEqual(["salario"]);
  });
});

describe("la pantalla y su cableado", () => {
  const v2 = (n: string) => readFileSync(`src/app/(mobile)/m/components/v2/${n}.tsx`, "utf8");
  const hoja = v2("hoja-de-pago-v2");
  const lista = v2("pagos-por-revisar-v2");
  const puerta = v2("pagos-v2");
  const hoy = readFileSync("src/app/(mobile)/m/(app)/page.tsx", "utf8");

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    for (const src of [hoja, lista, puerta, v2("enlace-con-carga-v2")]) {
      expect(src).not.toMatch(/className="(?!mkv?-)/);
      expect(src).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
      expect(src).not.toMatch(/from "@\/modules\/[a-z-]+"/);
    }
  });

  it("usa las acciones de siempre y no escribe por su cuenta", () => {
    for (const accion of [
      "confirmIngestProposalAction(pago.id, carga.correcciones)",
      "completarMontoAction(pago.id, carga.monto, carga.moneda, carga.correcciones)",
      "unirAvisoConPagoAction(con.avisoId, con.pagoId, con.estado)",
      "mergeIngestProposalAction(pago.id, con.movimientoId)",
      "discardIngestProposalAction(pago.id)",
      "sonDosPagosAction(con.avisoId, con.pagoId, con.estado)",
    ])
      expect(hoja).toContain(accion);
  });

  it("«No, son dos» se guarda en el servidor, y la pregunta se va recién cuando quedó guardado", () => {
    expect(hoja).toMatch(
      /"contestar",\s+\(\) => sonDosPagosAction\([^)]+\),\s+\(\) => alContestar\(clave\),/,
    );
    // Fuera de esa respuesta, `alContestar` solo se llama por un movimiento ya registrado.
    expect(hoja.match(/alContestar\(clave\)/g)).toHaveLength(2);
  });

  it("dos toques seguidos corren una sola vez: la llave se cierra antes de esperar", () => {
    expect(hoja).toMatch(/if \(ocupado\.current\) return;\s+ocupado\.current = true;/);
    expect(hoja).toMatch(/finally \{\s+ocupado\.current = false;/);
  });

  it("la tarjeta y la hoja viajan aparte, y solo si hay pagos", () => {
    expect(puerta).toMatch(/dynamic\(\(\) =>\s+import\("\.\/pagos-por-revisar-v2"\)/);
    expect(puerta).toContain("hay || hubo ? <PagosPorRevisarV2");
    for (const n of ["hoy-panel-v2", "hoy-arranque-v2", "lista-de-movimientos-v2"]) {
      expect(v2(n)).toContain('from "./pagos-v2"');
      expect(v2(n)).not.toContain("pagos-por-revisar-v2");
    }
  });

  it("Hoy los lee una sola vez, con datos del mes o sin ellos, y nadie va a ?administrar=1", () => {
    expect(hoy.match(/leerPagosPorRevisar\(\)/g)).toHaveLength(1);
    expect(hoy.match(/porRevisar=\{porRevisar\}/g)).toHaveLength(2);
    expect(hoja + lista + puerta).not.toMatch(/administrar=1|href=/);
  });

  it("ningún texto usa palabras que la persona no conoce", () => {
    const textos = [
      hoja,
      lista,
      readFileSync("src/app/(mobile)/m/lib/pagos-por-revisar-v2.ts", "utf8"),
    ]
      .join("\n")
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
      .match(/"[^"\n]*"|`[^`]*`|>[^<>{}]+</g)!
      .filter((t) => / /.test(t))
      .join("\n");
    expect(textos).not.toMatch(/\b(propuesta|token|atajo|sincroni|ingesta|por revisar)/i);
  });
});
