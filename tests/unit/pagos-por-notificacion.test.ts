import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** La ruta de punta a punta con el texto de una notificación. Todos los datos son inventados. */

const h = vi.hoisted(() => ({
  base: null as unknown,
  registros: [] as unknown[],
  crear: vi.fn(),
  regla: null as null | Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => h.base }));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => "hogar-1",
  householdMemberIds: async () => ["u-1", "u-2"],
}));
vi.mock("@/lib/auth/effective-plan", () => ({ readEffectivePlan: async () => "pro" }));
vi.mock("@/lib/plan", async (original) => ({
  ...(await original<typeof import("@/lib/plan")>()),
  can: () => true,
}));
vi.mock("@/lib/logger", () => {
  const anotar = (...a: unknown[]) => void h.registros.push(a);
  return { logger: { info: anotar, warn: anotar, error: anotar, debug: anotar } };
});
vi.mock("@/modules/financial-base/services/rules-service", () => ({
  findMatchingRuleForUser: async () => h.regla,
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  createTransaction: h.crear,
}));

import { POST } from "@/app/api/ingest/wallet/route";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { guardarAvisos } from "@/lib/ingestion/email/une-wallet";
import { almacenPropuestas } from "@/lib/ingestion/email/run-poll";
import { generarTokenWallet, hashTokenWallet } from "@/lib/ingestion/wallet/token";
import type { RawMovement } from "@/lib/ingestion/types";

let token = "";
let base: BaseEnMemoria;
let ip = 0;
const AHORA = new Date("2026-12-27T18:00:10Z");

type Cuerpo = { estado: string; mensaje: string; avisar?: string; url?: string };
async function mandar(cuerpo: unknown, llave = token) {
  const res = await POST(
    new Request("https://app.test/api/ingest/wallet", {
      method: "POST",
      headers: {
        authorization: `Bearer ${llave}`,
        "content-type": "application/json",
        "x-forwarded-for": `10.0.0.${ip}`,
      },
      body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
    }),
  );
  return { status: res.status, body: (await res.json()) as Cuerpo };
}
const pasan = (minutos: number) => vi.setSystemTime(Date.now() + minutos * 60_000);

const TOQUE = { comercio: "Café Prueba", monto: "₡2.500,00", tarjeta: "Visa Demo" };
const WALLET = {
  app: "",
  titulo: "BAC Visa",
  subtitulo: "CAFE PRUEBA. SAN JOSE, SAN JOSE",
  texto: "₡2.500,00",
};
const delBanco = (texto: string) => ({
  app: "BAC Credomatic",
  titulo: "Aviso",
  subtitulo: "",
  texto,
});
const APP = delBanco("Compra por ₡2.500,00 en CAFE PRUEBA");
const cola = () => base.tablas.ingest_proposals!;
const gastos = () => base.tablas.transactions!;
const encender = () => {
  base.tablas.user_settings![0]!.wallet_auto_confirm = true;
  h.regla = { suggestedCategoryId: "sobre-1", suggestedAccountId: null };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: AHORA });
  ip += 1;
  token = generarTokenWallet();
  h.registros.length = 0;
  h.regla = null;
  h.crear.mockReset();
  h.crear.mockImplementation(async (i: FilaMem) => {
    const id = `gasto-${gastos().length + 1}`;
    gastos().push({
      id,
      user_id: "u-1",
      household_id: "hogar-1",
      kind: "gasto",
      amount: i.amount,
      currency: i.currency,
      occurred_on: i.occurredOn,
      merchant_or_source: i.merchantOrSource ?? null,
      origin: i.origin,
      external_ref: i.externalRef ?? null,
      card_last4: null,
      bank_code: null,
      created_at: new Date().toISOString(),
    });
    return { id };
  });
  base = baseEnMemoria({
    wallet_ingest_tokens: [
      { id: `tok-${ip}`, user_id: "u-1", token_hash: hashTokenWallet(token), revoked_at: null },
    ],
    user_settings: [
      {
        user_id: "u-1",
        wallet_import_enabled: true,
        primary_currency: "CRC",
        timezone: "America/Costa_Rica",
      },
    ],
    expense_categories: [{ id: "sobre-1", name: "Cafés" }],
    ingest_proposals: [],
    transactions: [],
  });
  h.base = base;
});
afterEach(() => vi.useRealTimers());

describe("una notificación de Wallet", () => {
  it("queda por revisar, sin el texto, y avisa", async () => {
    const r = await mandar({ ...WALLET, fecha: "2026-12-27T11:58:00-06:00" });
    expect(r).toMatchObject({ status: 200, body: { estado: "por-revisar", avisar: "si" } });
    expect(r.body.mensaje).toContain("₡2.500 en CAFE PRUEBA");
    expect(cola()).toEqual([
      expect.objectContaining({
        user_id: "u-1",
        household_id: "hogar-1",
        amount: 2500,
        currency: "CRC",
        merchant: "CAFE PRUEBA",
        occurred_on: "2026-12-27",
        wallet_card: "BAC Visa",
        bank_code: null,
        raw_text: null,
        source_kind: "apple_wallet",
        llego_por: ["notificacion:wallet"],
        status: "pending",
      }),
    ]);
  });

  it("con regla y el interruptor encendido se registra, y el gasto dice cómo llegó", async () => {
    encender();
    const r = await mandar(WALLET);
    expect(r.body).toEqual({
      estado: "registrado",
      mensaje: "₡2.500 en CAFE PRUEBA → Cafés",
      avisar: "si",
    });
    expect(gastos()).toEqual([
      expect.objectContaining({ amount: 2500, llego_por: ["notificacion:wallet"] }),
    ]);
    expect(cola()).toEqual([
      expect.objectContaining({ status: "confirmed", merged_into: "gasto-1" }),
    ]);
  });

  it("si no se puede crear el gasto, espera en la bandeja", async () => {
    encender();
    h.crear.mockRejectedValueOnce(new Error("corte"));
    expect((await mandar(WALLET)).body.estado).toBe("por-revisar");
    expect(cola()).toEqual([expect.objectContaining({ status: "pending" })]);
    expect(gastos()).toEqual([]);
  });

  it("una fecha que no es ISO no se adivina: vale el momento en que llegó", async () => {
    await mandar({ ...WALLET, fecha: "4/9/2026, 10:00" });
    expect(cola()[0]).toMatchObject({ occurred_on: "2026-12-27" });
  });
});

describe("la app del banco", () => {
  it("lo que no sale de una plantilla exacta nunca se registra solo", async () => {
    encender();
    expect((await mandar(APP)).body.estado).toBe("por-revisar");
    expect(gastos()).toEqual([]);
  });

  it("Google Wallet con el monto y la tarjeta juntos: una sola compra con el aviso del banco, y espera", async () => {
    encender();
    const google = {
      app: "Google Wallet com.google.android.apps.walletnfcrel",
      titulo: "CAFE PRUEBA",
      subtitulo: "",
      texto: "₡2,500.00 con Visa •••• 0000",
    };
    expect((await mandar(google)).body).toMatchObject({ estado: "por-revisar", avisar: "si" });
    expect((await mandar(APP)).body.estado).toBe("duplicado");
    expect(cola()).toHaveLength(1);
    expect(cola()[0]).toMatchObject({ amount: 2500, merchant: "CAFE PRUEBA", raw_text: null });
    expect(gastos()).toHaveLength(0);
  });

  it("una regla que vincula con una deuda la confirma la persona", async () => {
    encender();
    h.regla = { ...h.regla, linkedKind: "debt", linkedId: "deuda-1" };
    expect((await mandar(WALLET)).body.estado).toBe("por-revisar");
    expect(gastos()).toEqual([]);
  });
});

describe("lo que no es un pago no deja rastro", () => {
  const CODIGO = "482913";
  it.each([
    [`Tu código es ${CODIGO} para la compra de ₡25.000 en COMERCIO SECRETO`, "codigo"],
    ["Compra rechazada por ₡25.000 en COMERCIO SECRETO", "rechazo"],
    ["20% de descuento en COMERCIO SECRETO", "promocion"],
    ["Tu saldo disponible es ₡25.000", "sin-pago"],
  ])("%s", async (texto, motivo) => {
    const escribir = vi.fn(() => null);
    base.fallar = escribir;
    const r = await mandar(delBanco(texto));
    expect(r).toEqual({
      status: 200,
      body: {
        estado: "descartado",
        mensaje: "Esta notificación no era un pago.",
        avisar: "no",
      },
    });
    // Ni una escritura: tampoco cuenta como «Último pago recibido».
    expect(escribir).not.toHaveBeenCalled();
    expect(cola()).toEqual([]);
    expect(h.registros).toEqual([["wallet-ingest", { estado: "descartado", status: 200, motivo }]]);
    expect(JSON.stringify([h.registros, base.tablas])).not.toMatch(/482913|SECRETO|25\.?000/);
  });

  it("un cuerpo que no es JSON con un código adentro tampoco se registra", async () => {
    const r = await mandar(`{"texto": "Tu código es ${CODIGO}`);
    expect(r.status).toBe(400);
    expect(JSON.stringify(h.registros)).not.toContain(CODIGO);
  });

  it("el ruido no gasta el límite: después de muchos avisos, el pago entra", async () => {
    for (let i = 0; i < RATE_LIMITS.walletIngestIp.limit + 5; i += 1) {
      await mandar(delBanco("Tu saldo disponible es ₡25.000"));
    }
    expect((await mandar(TOQUE)).body.estado).toBe("por-revisar");
    expect((await mandar(WALLET)).body.estado).toBe("duplicado");
  });

  it("los pagos por notificación tienen su límite y no tocan el de Apple Pay", async () => {
    let r = await mandar(WALLET);
    for (let i = 0; i < RATE_LIMITS.walletAviso.limit; i += 1) r = await mandar(WALLET);
    expect(r).toMatchObject({ status: 429, body: { estado: "limite", avisar: "no" } });
    expect((await mandar({ ...TOQUE, monto: "₡900" })).body.estado).toBe("por-revisar");
  });
});

describe("la misma compra por varios caminos queda una vez", () => {
  const pares: [string, unknown[]][] = [
    ["toque y Wallet", [TOQUE, WALLET]],
    ["Wallet y toque", [WALLET, TOQUE]],
    ["toque, Wallet y app del banco", [TOQUE, WALLET, APP]],
    ["Wallet y app del banco", [WALLET, APP]],
  ];

  it.each(pares)("a la vez: %s", async (_n, cuerpos) => {
    const estados = (await Promise.all(cuerpos.map((c) => mandar(c)))).map((r) => r.body.estado);
    expect(estados.filter((e) => e === "por-revisar")).toHaveLength(1);
    expect(estados.filter((e) => e === "duplicado")).toHaveLength(cuerpos.length - 1);
    expect(cola()).toHaveLength(1);
    expect(cola()[0]!.llego_por).toHaveLength(cuerpos.length);
  });

  it.each(pares)("a la vez y registrándose solo: %s", async (_n, cuerpos) => {
    encender();
    await Promise.all(cuerpos.map((c) => mandar(c)));
    expect(cola()).toHaveLength(1);
    expect(gastos().length).toBeLessThanOrEqual(1);
    if (gastos()[0]) expect(gastos()[0]!.llego_por).toHaveLength(cuerpos.length);
  });

  it("una detrás de otra, con el gasto ya registrado", async () => {
    encender();
    await mandar(TOQUE);
    pasan(2);
    const r = await mandar(WALLET);
    expect(r.body).toMatchObject({ estado: "duplicado", avisar: "no" });
    expect(gastos()).toEqual([
      expect.objectContaining({ llego_por: ["toque", "notificacion:wallet"] }),
    ]);
  });

  it("si la persona ya lo quitó, el aviso atrasado no lo revive", async () => {
    await mandar(TOQUE);
    cola()[0]!.status = "discarded";
    pasan(1);
    expect((await mandar(WALLET)).body.estado).toBe("duplicado");
    expect(cola()).toHaveLength(1);
  });

  it("el mismo aviso repetido, también después de sumarse a un toque", async () => {
    const conFecha = { ...WALLET, fecha: "2026-12-27T18:00:05Z" };
    await mandar(TOQUE);
    await mandar(conFecha);
    pasan(3);
    await mandar(TOQUE); // otro café, todavía sin su notificación
    expect((await mandar(conFecha)).body.estado).toBe("duplicado");
    expect(cola().map((f) => f.llego_por)).toEqual([["toque", "notificacion:wallet"], ["toque"]]);
  });
});

describe("dos cafés iguales son dos gastos", () => {
  it("por la notificación sola", async () => {
    await mandar(WALLET);
    pasan(3);
    expect((await mandar(WALLET)).body.estado).toBe("por-revisar");
    expect(cola()).toHaveLength(2);
  });

  it("con toque y notificación de cada uno, cada aviso va a su pago", async () => {
    await Promise.all([mandar(TOQUE), mandar(WALLET)]);
    pasan(3);
    await Promise.all([mandar(TOQUE), mandar(WALLET)]);
    expect(cola()).toHaveLength(2);
    for (const f of cola()) expect(f.llego_por).toHaveLength(2);
  });

  it("los dos toques primero y las dos notificaciones después, juntas", async () => {
    await mandar(TOQUE);
    pasan(2);
    await mandar(TOQUE);
    pasan(1);
    const segunda = { ...WALLET, fecha: "2026-12-27T18:02:30Z" };
    const [a, b] = await Promise.all([mandar(WALLET), mandar(segunda)]);
    expect([a.body.estado, b.body.estado]).toEqual(["duplicado", "duplicado"]);
    expect(cola()).toHaveLength(2);
    for (const f of cola()) expect(f.llego_por).toHaveLength(2);
  });

  it("con más de 10 minutos de diferencia es otra compra", async () => {
    await mandar(TOQUE);
    pasan(11);
    expect((await mandar(WALLET)).body.estado).toBe("por-revisar");
    expect(cola()).toHaveLength(2);
  });
});

describe("cuando no está claro, no se decide ni se registra solo", () => {
  it.each([
    ["otro comercio", { ...WALLET, subtitulo: "OTRO LUGAR. LIMON, LIMON" }],
    ["otra tarjeta", { ...WALLET, titulo: "BAC Visa •• 9999" }],
  ])("%s con el mismo monto", async (_n, aviso) => {
    encender();
    await mandar({ ...TOQUE, tarjeta: "BAC Visa •• 4242" });
    expect((await mandar(aviso)).body.estado).toBe("por-revisar");
    expect(gastos()).toHaveLength(1);
    expect(cola()).toHaveLength(2);
  });
});

describe("sin comercio no se da por el mismo", () => {
  const SINPE = delBanco("SINPE Móvil enviado por ₡2.500,00");

  it("un SINPE del mismo monto que un pago reciente se guarda aparte", async () => {
    await mandar(TOQUE);
    pasan(3);
    expect((await mandar(SINPE)).body.estado).toBe("por-revisar");
    expect(cola()).toHaveLength(2);
  });

  it("y que algo anotado a mano ayer", async () => {
    gastos().push({
      id: "a-mano",
      user_id: "u-1",
      kind: "gasto",
      amount: 2500,
      currency: "CRC",
      occurred_on: "2026-12-26",
      merchant_or_source: "Almuerzo",
      description: null,
      origin: "manual",
    });
    expect((await mandar(SINPE)).body.estado).toBe("por-revisar");
    expect(cola()).toHaveLength(1);
  });

  it("si lo anotado a mano no tiene comercio, no se registra solo", async () => {
    encender();
    gastos().push({
      id: "a-mano",
      user_id: "u-1",
      kind: "gasto",
      amount: 2500,
      currency: "CRC",
      occurred_on: "2026-12-27",
      merchant_or_source: null,
      description: null,
      origin: "manual",
    });
    expect((await mandar(WALLET)).body.estado).toBe("por-revisar");
    expect(gastos()).toHaveLength(1);
  });
});

describe("avisos que llegan tarde o repetidos", () => {
  it("entre 10 minutos y una hora no se registra solo: lo decide la persona", async () => {
    encender();
    await mandar(TOQUE);
    pasan(11);
    expect((await mandar(WALLET)).body.estado).toBe("por-revisar");
    expect(gastos()).toHaveLength(1);
  });

  it("sin su hora, el mismo aviso al minuto siguiente no suma otro", async () => {
    vi.setSystemTime(new Date("2026-12-27T18:00:50Z"));
    await mandar(WALLET);
    vi.setSystemTime(new Date("2026-12-27T18:01:05Z"));
    expect((await mandar(WALLET)).body.estado).toBe("duplicado");
    expect(cola()).toHaveLength(1);
  });

  it("con su hora, dos compras del mismo minuto siguiente son dos", async () => {
    vi.setSystemTime(new Date("2026-12-27T18:00:50Z"));
    await mandar({ ...WALLET, fecha: "2026-12-27T18:00:50Z" });
    vi.setSystemTime(new Date("2026-12-27T18:01:05Z"));
    await mandar({ ...WALLET, fecha: "2026-12-27T18:01:05Z" });
    expect(cola()).toHaveLength(2);
  });

  it("el toque sin monto que se repite después de completarse no deja un fantasma", async () => {
    vi.setSystemTime(new Date("2026-12-27T18:00:55Z"));
    await mandar({ comercio: "Café Prueba" });
    await mandar(WALLET);
    vi.setSystemTime(new Date("2026-12-27T18:01:02Z"));
    expect((await mandar({ comercio: "Café Prueba" })).body.estado).toBe("duplicado");
    expect(cola()).toHaveLength(1);
  });
});

describe("el toque sin monto", () => {
  it("la notificación lo completa", async () => {
    expect((await mandar({ comercio: "Café Prueba" })).body.estado).toBe("monto-pendiente");
    pasan(1);
    const r = await mandar(WALLET);
    expect(r.body).toMatchObject({ estado: "por-revisar", avisar: "si" });
    expect(r.body.mensaje).toBe(
      "Tu pago en Café Prueba fue de ₡2.500: abrí CARTERA+ y asignalo a un sobre.",
    );
    expect(cola()).toEqual([
      expect.objectContaining({
        status: "pending",
        amount: 2500,
        merchant: "Café Prueba",
        llego_por: ["toque", "notificacion:wallet"],
      }),
    ]);
  });

  it("y lo registra si el comercio ya se conoce", async () => {
    encender();
    await mandar({ comercio: "Café Prueba" });
    expect((await mandar(WALLET)).body.estado).toBe("registrado");
    expect(gastos()).toEqual([
      expect.objectContaining({ amount: 2500, merchant_or_source: "Café Prueba" }),
    ]);
  });

  it("si la notificación llegó primero, el toque no suma nada", async () => {
    await mandar(WALLET);
    expect((await mandar({ comercio: "Café Prueba" })).body.estado).toBe("duplicado");
    expect(cola()).toHaveLength(1);
  });

  it("los dos a la vez: queda uno, con monto", async () => {
    await Promise.all([mandar({ comercio: "Café Prueba" }), mandar(WALLET)]);
    expect(cola()).toEqual([expect.objectContaining({ status: "pending", amount: 2500 })]);
  });
});

describe("el correo del banco", () => {
  const correo: RawMovement = {
    kind: "gasto",
    amount: 2500,
    currency: "CRC",
    occurredOn: "2026-12-27",
    merchant: "CAFE PRUEBA",
    description: "CAFE PRUEBA",
    sourceKind: "bank_notification",
    bankCode: "BAC",
    confidence: 0.95,
    externalRef: "900000000001",
    cardLast4: "4242",
    rawText: null,
  };
  const dueno = { userId: "u-1", householdId: "hogar-1" };
  const llegaElCorreo = () => guardarAvisos([correo], dueno, almacenPropuestas(base as never));

  it("que llega después se une al pago de la notificación", async () => {
    await mandar(WALLET);
    expect(await llegaElCorreo()).toMatchObject({ unidos: 1, inserted: 0 });
    expect(cola()[0]).toMatchObject({ status: "pending", bank_code: "BAC", card_last4: "4242" });
  });

  it("también si ya era un gasto", async () => {
    encender();
    await mandar(WALLET);
    expect(await llegaElCorreo()).toMatchObject({ unidos: 1, inserted: 0 });
    expect(gastos()).toEqual([expect.objectContaining({ bank_code: "BAC" })]);
  });

  it("que llegó antes gana: la notificación no suma otro", async () => {
    await llegaElCorreo();
    expect((await mandar(WALLET)).body.estado).toBe("duplicado");
    expect(cola()).toHaveLength(1);
  });
});

describe("la puerta", () => {
  it("llave inválida: 401 y no se guarda nada", async () => {
    const r = await mandar(WALLET, generarTokenWallet());
    expect(r).toMatchObject({ status: 401, body: { estado: "no-autorizado", avisar: "no" } });
    expect(cola()).toEqual([]);
  });

  it("«Probar conexión» llega vacío: no anota nada, pero cuenta como recibido", async () => {
    const r = await mandar({ app: "", titulo: "", subtitulo: "", texto: "", fecha: "" });
    expect(r).toMatchObject({ status: 200, body: { estado: "sin-monto", avisar: "no" } });
    expect(cola()).toEqual([]);
    expect(base.tablas.wallet_ingest_tokens![0]!.last_used_at).toBeTruthy();
  });

  it("los campos de siempre responden igual que siempre", async () => {
    const r = await mandar(TOQUE);
    expect(r.body).toEqual({
      estado: "por-revisar",
      mensaje: "Nuevo gasto ₡2.500 en Café Prueba: abrí CARTERA+ y asignalo a un sobre.",
      ...(r.body.url ? { url: r.body.url } : {}),
    });
    expect(cola()[0]).toMatchObject({
      raw_text: JSON.stringify({
        comercio: "Café Prueba",
        monto: "₡2.500,00",
        tarjeta: "Visa Demo",
      }),
      description: "Café Prueba",
      confidence: 0.9,
    });
  });

  describe("sin la migración 20261227000001", () => {
    beforeEach(() => {
      base.conNotificaciones = false;
      base.fallarLectura = (_t, cols) =>
        cols.includes("llego_por") ? { code: "42703", message: "no existe" } : null;
    });

    it("el toque sigue como antes", async () => {
      expect((await mandar(TOQUE)).body.estado).toBe("por-revisar");
      expect(cola()).toHaveLength(1);
    });

    it("la notificación no se guarda a medias", async () => {
      expect(await mandar(WALLET)).toMatchObject({
        status: 503,
        body: { estado: "error", avisar: "no" },
      });
      expect(cola()).toEqual([]);
    });
  });
});
