import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/**
 * La compra que entra sola desde el correo del banco. Corre con el lector de correos y el almacén
 * reales sobre una base en memoria; solo se reemplazan la regla y el alta del gasto.
 */

const h = vi.hoisted(() => ({ crear: vi.fn(), regla: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "hogar-1",
  householdMemberIds: async () => ["u-correo", "u-otra"],
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  createTransaction: h.crear,
}));
vi.mock("@/modules/financial-base/services/rules-service", () => ({
  findMatchingRuleForUser: h.regla,
}));

import { esCompraConTarjeta } from "@/lib/ingestion/email/registra-solo";
import { almacenPropuestas } from "@/lib/ingestion/email/run-poll";
import { guardarAvisos } from "@/lib/ingestion/email/une-wallet";
import { parseNotification } from "@/lib/ingestion/sources";
import type { RawMovement } from "@/lib/ingestion/types";
import { proposalToTxnInput } from "@/modules/financial-base/services/ingest-proposals-view";

const DUENO = { userId: "u-correo", householdId: "hogar-1" };

const BAC = `A continuación le detallamos la transacción realizada:
Comercio: CAFE PRUEBA
Ciudad y país: SAN JOSE, Costa Rica
Fecha: Dec 10, 2026, 12:20
VISA: ************4242
Autorización: 100001
Referencia: 900000000001
Tipo de Transacción: COMPRA
Monto: CRC 2,500.00`;
const BN = `Le hacemos llegar el comprobante de Compra realizada en CAFE PRUEBA SAN JOSE CRI el 10 de Diciembre de 2026 a las 8:08 p.m.
Banco Nacional
MASTERCARD ************4242
NRO. AUT: 100002
REF: 90000002
TOTAL: CRC 2500,00`;
const BCR = `Transacciones en su tarjeta BCR: ****-****-****-4242
Fecha Autorización No.Referencia Monto Moneda Comercio Estado
10/12/2026 07:34:40 00100003 900000000003 2,500.00 COLON COSTA RICA CAFE PRUEBA CR Aprobada`;
const DAVI = `DAVIbank le notifica que la transacción realizada en CAFE PRUEBA San Jose Costa Rica, el día 10/12/2026 a las 12:39 PM con su tarjeta de crédito titular MC terminada en 4242 con número de autorización 100004 y referencia 90000004 por CRC 2,500.00, fue aprobada.`;
const PROMERICA = `¡Tu transacción fue realizada con éxito!
Comercio CAFE PRUEBA CR
Tipo de Comercio RESTAURANTS
Ciudad/País COSTA RICA
Fecha/hora 10 dic 2026 / 16:15
Número de tarjeta ****-****-****-4242
Número de autorización 100005
Número de referencia 9000000005
Monto CRC: 2,500.00`;
const BAC_SINPE = `BAC le comunica que se realizó una transferencia SINPE debitando su cuenta por un monto de 2,500.00 Colones por concepto de cafe prueba. Dia y hora 10/12/2026 numero de referencia 900000000006`;
const BAC_INGRESO = `BAC le comunica que recibió una transferencia SINPE con el número de referencia 900000000007, el día 10/12/2026 a las 06:54:00 p.m. horas, acreditando la cuenta un monto de 2,500.00 Colones, por concepto de cafe prueba.`;
const PAGO_TARJETA = `Promerica. El pago de la tarjeta de crédito propia por un monto de 2,500.00 CRC se realizó con éxito.
Referencia: 9000000008
Número de tarjeta: 4000 **** **** 4242
Fecha/Hora: 10/12/2026 10:42:44 AM`;
const GENERICO = `Banco Popular le informa: compra por CRC 2,500.00 en CAFE PRUEBA con su tarjeta terminada en 4242 el 10/12/2026. Referencia: 900009`;

const leer = (texto: string): RawMovement => {
  const [m] = parseNotification(texto);
  if (!m) throw new Error("el lector no reconoció el correo de prueba");
  return m;
};

const ENCENDIDO: FilaMem[] = [
  { user_id: "u-correo", email_auto_confirm: true },
  { user_id: "u-otra", email_auto_confirm: false },
];

const gasto = (over: FilaMem = {}): FilaMem => ({
  id: "t-1",
  user_id: "u-otra",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 2500,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant_or_source: "Café Prueba",
  description: null,
  origin: "manual",
  bank_code: null,
  card_last4: null,
  created_at: "2026-12-10T10:00:00Z",
  ...over,
});
const applePay = (over: FilaMem = {}): FilaMem => ({
  id: "p-1",
  user_id: "u-otra",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 2500,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant: "Otro nombre",
  source_kind: "apple_wallet",
  status: "pending",
  external_ref: "wallet:1",
  bank_code: null,
  card_last4: null,
  created_at: "2026-12-10T10:00:00Z",
  ...over,
});

function montar(tablas: Record<string, FilaMem[]> = {}) {
  const base = baseEnMemoria({ user_settings: ENCENDIDO.map((f) => ({ ...f })), ...tablas });
  const almacen = almacenPropuestas(base as never);
  const avisos = () =>
    (base.tablas.ingest_proposals ?? []).filter((f) => f.source_kind !== "apple_wallet");
  return {
    base,
    almacen,
    guardar: (...ms: RawMovement[]) => guardarAvisos(ms, DUENO, almacen),
    avisos,
    aviso: () => avisos()[0]!,
  };
}

beforeEach(() => {
  h.crear.mockReset().mockResolvedValue({ id: "txn-1" });
  h.regla
    .mockReset()
    .mockImplementation(async (userId: string) =>
      userId === "u-correo" ? { suggestedCategoryId: "cat-1", suggestedAccountId: "cta-1" } : null,
    );
});

/** Quedó donde siempre: en «Por revisar», sin gasto. */
async function quedaPorRevisar(m: ReturnType<typeof montar>, mov: RawMovement) {
  const r = await m.guardar(mov);
  expect(r).toMatchObject({ inserted: 1, registrados: 0 });
  expect(h.crear).not.toHaveBeenCalled();
  expect(m.aviso().status).toBe("pending");
  expect(m.aviso().registrado_solo_at ?? null).toBeNull();
}

describe("la compra en un comercio conocido entra sola", () => {
  it.each([
    ["BAC", BAC],
    ["BNCR", BN],
    ["BCR", BCR],
    ["DAVIVIENDA", DAVI],
    ["PROMERICA", PROMERICA],
  ])("%s", async (banco, texto) => {
    const m = montar();
    const mov = leer(texto);
    expect(await m.guardar(mov)).toEqual({
      inserted: 0,
      duplicated: 0,
      unidos: 0,
      completados: 0,
      registrados: 1,
    });
    expect(h.crear).toHaveBeenCalledTimes(1);
    const [input, ctx] = h.crear.mock.calls[0]!;
    expect(input).toMatchObject({
      kind: "gasto",
      amount: 2500,
      currency: "CRC",
      occurredOn: "2026-12-10",
      merchantOrSource: mov.merchant,
      categoryId: "cat-1",
      accountId: "cta-1",
      status: "confirmed",
      externalRef: mov.externalRef,
      cardLast4: "4242",
      bankCode: banco,
      confidence: 0.95,
    });
    expect(ctx.userId).toBe("u-correo");
    expect(m.aviso()).toMatchObject({ status: "confirmed", merged_into: "txn-1" });
    expect(Date.parse(m.aviso().registrado_solo_at as string)).not.toBeNaN();
  });

  it("queda con el mismo origen que si la persona lo hubiera confirmado", async () => {
    await montar().guardar(leer(BAC));
    const aMano = proposalToTxnInput({
      id: "x",
      kind: "gasto",
      amount: 2500,
      currency: "CRC",
      occurredOn: "2026-12-10",
      merchant: "CAFE PRUEBA",
      cardLast4: "4242",
      cardLabel: null,
      confidence: 0.95,
      bankCode: "BAC",
      externalRef: "900000000001",
      sourceKind: "bank_notification",
    });
    expect(h.crear.mock.calls[0]![0]).toMatchObject(aMano);
  });

  it.each([
    ["CRC 123,456,789.00", 123456789],
    ["CRC 123,456,789.55", 123456789.55],
    ["USD 0.01", 0.01],
  ])("%s llega exacto", async (monto, esperado) => {
    await montar().guardar(leer(BAC.replace("CRC 2,500.00", monto)));
    expect(h.crear.mock.calls[0]![0]).toMatchObject({
      amount: esperado,
      currency: monto.slice(0, 3),
    });
  });

  it("el mismo correo dos veces registra uno", async () => {
    const m = montar();
    await m.guardar(leer(BAC));
    expect(await m.guardar(leer(BAC))).toMatchObject({ duplicated: 1, registrados: 0 });
    expect(h.crear).toHaveBeenCalledTimes(1);
  });

  it("dos compras iguales el mismo día: la segunda la decide la persona", async () => {
    const m = montar();
    h.crear.mockImplementation(async () => {
      m.base.tablas.transactions = [
        gasto({ id: "txn-1", user_id: "u-correo", origin: "imported", bank_code: "BAC" }),
      ];
      return { id: "txn-1" };
    });
    const r = await m.guardar(leer(BAC), leer(BAC.replace("900000000001", "900000000099")));
    expect(r).toMatchObject({ registrados: 1, inserted: 1 });
    expect(h.crear).toHaveBeenCalledTimes(1);
  });

  it("apagarlo vale desde el siguiente correo, como dice la política de privacidad", async () => {
    const m = montar();
    const otro = leer(BAC.replace("900000000001", "900000000055").replace("2,500.00", "7,700.00"));
    expect(await m.guardar(leer(BAC))).toMatchObject({ registrados: 1 });
    m.base.tablas.user_settings![0]!.email_auto_confirm = false;
    expect(await m.guardar(otro)).toMatchObject({ inserted: 1, registrados: 0 });
    expect(h.crear).toHaveBeenCalledTimes(1);
  });

  it("un pago de Apple Pay que ya recibió su aviso no la frena", async () => {
    const m = montar({ transactions: [gasto({ origin: "apple_wallet", bank_code: "BCR" })] });
    expect(await m.guardar(leer(BAC))).toMatchObject({ registrados: 1 });
  });
});

describe("ante la duda queda en «Por revisar»", () => {
  it.each([
    ["apagado", [{ user_id: "u-correo", email_auto_confirm: false }]],
    ["sin ajustes guardados", []],
    [
      "encendido solo por otra persona del hogar",
      [
        { user_id: "u-correo", email_auto_confirm: false },
        { user_id: "u-otra", email_auto_confirm: true },
      ],
    ],
  ])("%s", async (_n, user_settings) => {
    await quedaPorRevisar(montar({ user_settings }), leer(BAC));
  });

  it("sin regla para el comercio, o con la regla de otra persona del hogar", async () => {
    h.regla.mockImplementation(async (userId: string) =>
      userId === "u-otra" ? { suggestedCategoryId: "cat-9", suggestedAccountId: null } : null,
    );
    await quedaPorRevisar(montar(), leer(BAC));
    expect(h.regla.mock.calls.every(([u]) => u === "u-correo")).toBe(true);
  });

  it("con una regla sin sobre", async () => {
    h.regla.mockResolvedValue({ suggestedCategoryId: null, suggestedAccountId: "cta-1" });
    await quedaPorRevisar(montar(), leer(BAC));
  });

  it("con una regla que además vincula con una deuda", async () => {
    h.regla.mockResolvedValue({
      suggestedCategoryId: "cat-1",
      suggestedAccountId: null,
      linkedKind: "debt",
      linkedId: "d-1",
    });
    await quedaPorRevisar(montar(), leer(BAC));
  });

  it.each([
    ["un SINPE enviado", BAC_SINPE],
    ["un ingreso", BAC_INGRESO],
    ["un pago de tarjeta", PAGO_TARJETA],
    ["la lectura general de otro banco", GENERICO],
    ["un retiro del Banco Nacional", BN.replace("Compra realizada", "Retiro realizado")],
    ["un pago del Banco Nacional", BN.replace("Compra realizada", "Pago realizado")],
    ["un retiro de BAC", BAC.replace(": COMPRA", ": RETIRO")],
    ["una anulación de BAC", BAC.replace(": COMPRA", ": ANULACION DE COMPRA")],
    ["una compra de BAC reversada", BAC.replace(": COMPRA", ": COMPRA REVERSADA")],
    ["una compra de BAC con reverso", BAC.replace(": COMPRA", ": COMPRA - REVERSO")],
    ["una compra de BAC con otro estado", `${BAC}\nEstado: REVERSADA`],
    ["una compra de Davivienda que no se aprobó", DAVI.replace("fue aprobada", "no fue aprobada")],
    ["una de Davivienda reversada", DAVI.replace("fue aprobada", "fue reversada")],
    ["una de Davivienda anulada", DAVI.replace("fue aprobada", "fue anulada")],
    ["una de Davivienda sin autorizar", DAVI.replace("fue aprobada", "no fue autorizada")],
    ["una de Davivienda sin estado", DAVI.replace(", fue aprobada", "")],
    ["un giro con Promerica", PROMERICA.replace("RESTAURANTS", "MONEY TRANSFER")],
    ["un cajero con tarjeta BCR", BCR.replace("CAFE PRUEBA", "ATM CENTRO")],
    ["un cajero con Davivienda", DAVI.replace("CAFE PRUEBA", "CAJERO CENTRO")],
    ["un cajero con Promerica", PROMERICA.replace("RESTAURANTS", "AUTOMATED CASH DISBURSE")],
  ])("%s", async (_n, texto) => {
    await quedaPorRevisar(montar(), leer(texto));
  });

  it.each<[string, Partial<RawMovement>]>([
    ["confianza 0,85", { confidence: 0.85 }],
    ["sin banco", { bankCode: null }],
    ["sin referencia", { externalRef: null }],
    ["sin tarjeta", { cardLast4: null }],
    ["sin comercio", { merchant: null }],
    ["sin el texto del correo", { rawText: null }],
    ["con la fecha del correo en vez de la de la compra", { fechaEstimada: true }],
    ["un banco sin plantilla de compra", { bankCode: "POPULAR" }],
  ])("%s", async (_n, over) => {
    await quedaPorRevisar(montar(), { ...leer(BAC), ...over });
  });

  it.each([
    ["anotado a mano por otra persona del hogar", {}],
    ["anotado el día anterior", { occurred_on: "2026-12-09" }],
    ["anotado sin comercio", { merchant_or_source: null }],
    ["anotado con otro nombre", { merchant_or_source: "Almuerzo" }],
    ["de un recibo", { origin: "scanned" }],
  ])("ya hay un gasto parecido: %s", async (_n, over) => {
    await quedaPorRevisar(montar({ transactions: [gasto(over)] }), leer(BAC));
  });

  it("ya hay otro aviso parecido esperando", async () => {
    const m = montar({
      ingest_proposals: [
        applePay({ id: "a-0", merchant: "CAFE PRUEBA", source_kind: "bank_notification" }),
      ],
    });
    expect(await m.guardar(leer(BAC))).toMatchObject({ inserted: 1, registrados: 0 });
    expect(h.crear).not.toHaveBeenCalled();
  });

  it.each([
    ["en la cola, con otro nombre", { ingest_proposals: [applePay()] }],
    [
      "en la cola, del día siguiente",
      { ingest_proposals: [applePay({ occurred_on: "2026-12-11" })] },
    ],
    [
      "sin monto, del mismo día",
      { ingest_proposals: [applePay({ amount: null, status: "sin_monto" })] },
    ],
    [
      "ya registrado, con otro nombre",
      { transactions: [gasto({ origin: "apple_wallet", merchant_or_source: "Otro nombre" })] },
    ],
    [
      "ya registrado el día anterior",
      { transactions: [gasto({ origin: "apple_wallet", occurred_on: "2026-12-09" })] },
    ],
  ])("un pago de Apple Pay espera su aviso: %s", async (_n, tablas) => {
    await quedaPorRevisar(montar(tablas), leer(BAC));
  });

  it.each([
    [
      "sin monto de otro día",
      applePay({ amount: null, status: "sin_monto", occurred_on: "2026-12-11" }),
    ],
    ["de otro monto", applePay({ amount: 2501 })],
    ["de otra moneda", applePay({ currency: "USD" })],
    ["ya descartado", applePay({ status: "discarded" })],
  ])("un pago de Apple Pay %s no la frena", async (_n, p) => {
    expect(await montar({ ingest_proposals: [p] }).guardar(leer(BAC))).toMatchObject({
      registrados: 1,
    });
  });
});

describe("si algo falla", () => {
  it("al crear el gasto: el aviso vuelve a «Por revisar»", async () => {
    h.crear.mockRejectedValue(new Error("bd"));
    const m = montar();
    expect(await m.guardar(leer(BAC))).toMatchObject({ inserted: 1, registrados: 0 });
    expect(m.aviso()).toMatchObject({ status: "pending" });
    expect(m.aviso().merged_into ?? null).toBeNull();
  });

  it("al crear el gasto y al devolver el aviso: lo intenta otra vez", async () => {
    const m = montar();
    let cortes = 0;
    h.crear.mockImplementation(async () => {
      m.base.fallar = (_t, op, datos) =>
        op === "update" && datos.status === "pending" && cortes++ === 0
          ? { code: "08006", message: "corte" }
          : null;
      throw new Error("bd");
    });
    await m.guardar(leer(BAC));
    expect(m.aviso().status).toBe("pending");
  });

  it("al crear el gasto pero ya estaba guardado: no vuelve el aviso (nunca los dos)", async () => {
    const m = montar();
    h.crear.mockImplementation(async () => {
      m.base.tablas.transactions = [
        gasto({
          id: "txn-9",
          user_id: "u-correo",
          origin: "imported",
          bank_code: "BAC",
          external_ref: "900000000001",
        }),
      ];
      throw new Error("se cortó la respuesta");
    });
    expect(await m.guardar(leer(BAC))).toMatchObject({ inserted: 0, registrados: 1 });
    expect(m.aviso()).toMatchObject({ status: "confirmed", merged_into: "txn-9" });
  });

  it("al tomar el aviso, aunque la base lo haya aplicado: sigue pendiente", async () => {
    const m = montar();
    m.base.fallar = (_t, op, datos) => {
      if (op !== "update" || datos.status !== "confirmed") return null;
      Object.assign(m.aviso(), datos); // se aplicó, pero la respuesta no llegó
      return { code: "08006", message: "corte" };
    };
    await quedaPorRevisar(m, leer(BAC));
  });

  it("al anotar el gasto: queda el gasto y no vuelve el aviso (nunca los dos)", async () => {
    const m = montar();
    m.base.fallar = (_t, op, datos) =>
      op === "update" && datos.merged_into ? { code: "08006", message: "corte" } : null;
    expect(await m.guardar(leer(BAC))).toMatchObject({ inserted: 0, registrados: 1 });
    expect(m.aviso().status).toBe("confirmed");
    expect(h.crear).toHaveBeenCalledTimes(1);
  });

  it.each(["encendido", "pagosDeApplePaySinAviso"] as const)(
    "al leer (%s): queda pendiente y los demás avisos siguen",
    async (cual) => {
      const m = montar();
      vi.spyOn(m.almacen.avisos, cual).mockRejectedValueOnce(new Error("corte"));
      const otro = leer(
        BAC.replace("900000000001", "900000000077").replace("2,500.00", "9,900.00"),
      );
      expect(await m.guardar(leer(BAC), otro)).toMatchObject({ inserted: 1, registrados: 1 });
      expect(m.avisos().map((f) => f.status)).toEqual(["pending", "confirmed"]);
    },
  );

  it("sin la migración aplicada, el correo entra a «Por revisar» como siempre", async () => {
    const m = montar();
    // PostgREST contesta 42703 cuando la columna no existe.
    const from = m.base.from;
    m.base.from = (tabla) =>
      tabla === "user_settings"
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: { code: "42703" } }),
              }),
            }),
          }
        : from(tabla);
    await quedaPorRevisar(m, leer(BAC));
  });

  it("si otra corrida ya tomó el aviso, no crea nada", async () => {
    const m = montar();
    vi.spyOn(m.almacen.avisos, "reclamar").mockResolvedValue(false);
    expect(await m.guardar(leer(BAC))).toMatchObject({ registrados: 0 });
    expect(h.crear).not.toHaveBeenCalled();
  });
});

it("el pie de siempre del banco no la frena", () => {
  const pie = "\nSi usted no realizó esta compra o no la autorizó, llame de inmediato al banco.";
  for (const t of [BAC, BN, BCR, DAVI, PROMERICA]) {
    expect(esCompraConTarjeta(leer(t + pie))).toBe(true);
  }
});

it("el texto aplanado (HTML sin saltos) también se reconoce", () => {
  for (const t of [BAC, BN, BCR, DAVI, PROMERICA]) {
    expect(esCompraConTarjeta(leer(t.replace(/\s*\n\s*/g, "  ")))).toBe(true);
  }
});
