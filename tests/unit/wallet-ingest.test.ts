import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parsearMonto, numeroDelTexto, monedaDelTexto } from "@/lib/ingestion/wallet/amount";
import {
  generarTokenWallet,
  hashTokenWallet,
  tokenDeAutorizacion,
} from "@/lib/ingestion/wallet/token";
import {
  movimientosComparables,
  procesarPagoWallet,
  referenciaWallet,
  ultimos4,
  type PagoWallet,
  type PropuestaParaConciliar,
  type TxnParaConciliar,
  type WalletDeps,
  type WalletRegla,
} from "@/lib/ingestion/wallet/ingest";
import { buscarCandidato, type Movimiento } from "@/lib/ingestion/reconcile";
import { proposalToTxnInput } from "@/modules/financial-base/services/ingest-proposals-view";

const UID = "11111111-1111-1111-1111-111111111111";
const TOKEN = generarTokenWallet();
const AUTH = `Bearer ${TOKEN}`;
const AHORA = new Date("2026-12-15T18:30:00Z"); // 12:30 en Costa Rica

/**
 * Deps en memoria: lo que se crea queda visible para la siguiente llamada, con su
 * origen (apple_wallet), y `movimientosDelHogar` pasa por el mismo filtro que la ruta.
 */
function fakeDeps(
  over: Partial<WalletDeps> & {
    otrasTxns?: TxnParaConciliar[];
    otrasProps?: PropuestaParaConciliar[];
  } = {},
) {
  const txns: Array<{ pago: PagoWallet; regla: WalletRegla }> = [];
  const props: PagoWallet[] = [];
  let reloj = AHORA;
  const deps: WalletDeps = {
    buscarToken: async (h) => (h === hashTokenWallet(TOKEN) ? { id: "tok-1", userId: UID } : null),
    tocarToken: vi.fn(async () => undefined),
    dentroDelLimite: async () => true,
    puedeIngerir: async () => true,
    ajustes: async () => ({
      enabled: true,
      autoConfirm: false,
      primaryCurrency: "CRC",
      timezone: "America/Costa_Rica",
    }),
    existeReferencia: async (_u, ref) =>
      txns.some((t) => t.pago.externalRef === ref) || props.some((p) => p.externalRef === ref),
    movimientosDelHogar: async () =>
      movimientosComparables(
        [
          ...(over.otrasTxns ?? []),
          ...txns.map(({ pago }, i) => ({
            id: `txn-${i}`,
            amount: pago.amount,
            currency: pago.currency,
            occurred_on: pago.occurredOn,
            merchant_or_source: pago.merchant,
            description: null,
            origin: "apple_wallet",
          })),
        ],
        [
          ...(over.otrasProps ?? []),
          ...props.map((p, i) => ({
            id: `prop-${i}`,
            amount: p.amount,
            currency: p.currency,
            occurred_on: p.occurredOn,
            merchant: p.merchant,
            source_kind: "apple_wallet",
          })),
        ],
      ),
    reglaPara: async () => null,
    crearTransaccion: async (_u, pago, regla) => {
      txns.push({ pago, regla });
      return { id: `txn-${txns.length}` };
    },
    crearPropuesta: async (_u, pago) => {
      props.push(pago);
      return { id: `prop-${props.length}` };
    },
    appUrl: "https://app.test",
    ahora: () => reloj,
    ...over,
  };
  return {
    deps,
    txns,
    props,
    avanzar: (ms: number) => {
      reloj = new Date(reloj.getTime() + ms);
    },
  };
}

const PAGO = { comercio: "Automercado", monto: "₡5 000,00", tarjeta: "BAC Visa •• 1234" };

describe("parseo de montos y monedas de Atajos", () => {
  it.each([
    ["₡5 000,00", 5000, "CRC"],
    ["₡5\u202f000,00", 5000, "CRC"],
    ["$12.34", 12.34, "USD"],
    ["US$ 1,234.50", 1234.5, "USD"],
    ["CRC 5.000", 5000, "CRC"],
    ["₡1.234.567,89", 1234567.89, "CRC"],
    ["USD 7", 7, "USD"],
    ["€3,50", 3.5, "EUR"],
    ["-₡2.500", 2500, "CRC"],
  ])("%s → %d %s", (texto, monto, moneda) => {
    expect(parsearMonto(texto, "CRC")).toEqual({ amount: monto, currency: moneda });
  });

  it("sin símbolo usa la moneda principal", () => {
    expect(parsearMonto("5000", "USD")).toEqual({ amount: 5000, currency: "USD" });
    expect(parsearMonto(12.5, "CRC")).toEqual({ amount: 12.5, currency: "CRC" });
  });

  it("0, vacío o sin dígitos → null", () => {
    for (const v of ["₡0,00", "", "$", "abc", 0, undefined, null]) {
      expect(parsearMonto(v as string, "CRC")).toBeNull();
    }
  });

  it("separadores ambiguos", () => {
    expect(numeroDelTexto("12,5")).toBe(12.5);
    expect(numeroDelTexto("1,000,000")).toBe(1000000);
    expect(monedaDelTexto("12.34")).toBeNull();
  });
});

describe("token del atajo", () => {
  it("solo acepta Bearer cpw_…", () => {
    expect(tokenDeAutorizacion(AUTH)).toBe(TOKEN);
    expect(tokenDeAutorizacion(`bearer ${TOKEN}`)).toBe(TOKEN);
    expect(tokenDeAutorizacion("Bearer otra-cosa")).toBeNull();
    expect(tokenDeAutorizacion(null)).toBeNull();
  });

  it("acepta la llave con o sin Bearer, repetido, con espacios, saltos de línea o comillas", () => {
    const variantes = [
      TOKEN,
      `Bearer ${TOKEN}`,
      `BEARER ${TOKEN}`,
      `Bearer Bearer ${TOKEN}`,
      `  Bearer   ${TOKEN}  `,
      `\n${TOKEN}\n`,
      `Bearer\t${TOKEN}\r\n`,
      `"${TOKEN}"`,
      `'${TOKEN}'`,
      `\u201C${TOKEN}\u201D`,
      `Bearer "${TOKEN}"`,
      `"Bearer ${TOKEN}"`,
      ` "Bearer Bearer ${TOKEN}" `,
    ];
    for (const v of variantes) expect(tokenDeAutorizacion(v)).toBe(TOKEN);
  });

  it("rechaza lo que no es una llave", () => {
    const malas = [
      "",
      "   ",
      "Bearer",
      "Bearer ",
      '""',
      "cpw_",
      "Bearer otra-cosa",
      `Basic ${TOKEN}`,
      `${TOKEN} extra`,
      `Bearer ${TOKEN.slice(0, 10)} ${TOKEN.slice(10)}`,
      `${TOKEN}!`,
      `cpw_${"a".repeat(300)}`,
      `${" ".repeat(2000)}${TOKEN}`,
      `Bearer Bearer Bearer Bearer Bearer ${TOKEN}`,
    ];
    for (const m of malas) expect(tokenDeAutorizacion(m)).toBeNull();
  });

  it("una variante aceptada llega al endpoint; una llave inválida con el mismo formato sigue en 401", async () => {
    const { deps } = fakeDeps();
    const ok = await procesarPagoWallet(` "Bearer Bearer ${TOKEN}"\n`, PAGO, deps);
    expect(ok.status).not.toBe(401);
    for (const formato of [
      (t: string) => t,
      (t: string) => `Bearer Bearer ${t}`,
      (t: string) => `"${t}"`,
    ]) {
      const { deps: d } = fakeDeps();
      const r = await procesarPagoWallet(formato(generarTokenWallet()), PAGO, d);
      expect(r).toMatchObject({ status: 401, body: { estado: "no-autorizado" } });
    }
  });

  it("el hash es estable y no contiene el token", () => {
    expect(hashTokenWallet(TOKEN)).toBe(hashTokenWallet(TOKEN));
    expect(hashTokenWallet(TOKEN)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashTokenWallet(TOKEN)).not.toContain(TOKEN.slice(4));
  });

  it("token inválido o revocado → 401 sin tocar nada", async () => {
    const { deps, txns, props } = fakeDeps();
    const otro = await procesarPagoWallet(`Bearer ${generarTokenWallet()}`, PAGO, deps);
    expect(otro.status).toBe(401);
    expect(otro.body.estado).toBe("no-autorizado");
    // Revocado: buscarToken filtra revoked_at → null.
    const revocado = fakeDeps({ buscarToken: async () => null });
    expect((await procesarPagoWallet(AUTH, PAGO, revocado.deps)).body.estado).toBe("no-autorizado");
    expect(await procesarPagoWallet(null, PAGO, deps)).toMatchObject({ status: 401 });
    expect(txns).toHaveLength(0);
    expect(props).toHaveLength(0);
    expect(deps.tocarToken).not.toHaveBeenCalled();
  });

  it("sobre el límite → 429", async () => {
    const { deps } = fakeDeps({ dentroDelLimite: async () => false });
    expect(await procesarPagoWallet(AUTH, PAGO, deps)).toMatchObject({
      status: 429,
      body: { estado: "limite" },
    });
  });
});

describe("procesarPagoWallet", () => {
  it("toggle apagado → 200 desactivado, sin crear nada", async () => {
    const { deps, props } = fakeDeps({
      ajustes: async () => ({
        enabled: false,
        autoConfirm: true,
        primaryCurrency: "CRC",
        timezone: null,
      }),
    });
    const r = await procesarPagoWallet(AUTH, PAGO, deps);
    expect(r).toMatchObject({ status: 200, body: { estado: "desactivado" } });
    expect(r.body.mensaje).toMatch(/Configuración/);
    expect(props).toHaveLength(0);
  });

  it("plan sin ingesta → 200 sin-plan", async () => {
    const { deps } = fakeDeps({ puedeIngerir: async () => false });
    expect((await procesarPagoWallet(AUTH, PAGO, deps)).body.estado).toBe("sin-plan");
  });

  it("monto 0 o vacío → 200 sin-monto, sin crear nada", async () => {
    const { deps, props, txns } = fakeDeps();
    for (const monto of ["₡0,00", "", undefined]) {
      const r = await procesarPagoWallet(AUTH, { comercio: "X", monto }, deps);
      expect(r).toMatchObject({ status: 200, body: { estado: "sin-monto" } });
    }
    expect(props).toHaveLength(0);
    expect(txns).toHaveLength(0);
  });

  it("cuerpo que no es un objeto → 400 invalido", async () => {
    const { deps } = fakeDeps();
    expect(await procesarPagoWallet(AUTH, null, deps)).toMatchObject({
      status: 400,
      body: { estado: "invalido" },
    });
  });

  it("sin regla → propuesta por-revisar con url de la bandeja", async () => {
    const { deps, props } = fakeDeps();
    const r = await procesarPagoWallet(AUTH, PAGO, deps);
    expect(r.body).toEqual({
      estado: "por-revisar",
      mensaje: "Nuevo gasto ₡5.000 en Automercado: abrí CARTERA+ y asignalo a un sobre.",
      url: "https://app.test/m/transacciones",
    });
    expect(props).toHaveLength(1);
    expect(props[0]).toMatchObject({
      amount: 5000,
      currency: "CRC",
      occurredOn: "2026-12-15",
      merchant: "Automercado",
      walletCard: "BAC Visa •• 1234",
      cardLast4: "1234",
    });
    expect(props[0]!.externalRef).toMatch(/^wallet:[0-9a-f]{32}$/);
  });

  it("con regla pero sin auto-confirmación → por-revisar", async () => {
    const { deps, txns, props } = fakeDeps({
      reglaPara: async () => ({ categoryId: "cat-super", categoryName: "Súper", accountId: null }),
    });
    expect((await procesarPagoWallet(AUTH, PAGO, deps)).body.estado).toBe("por-revisar");
    expect(txns).toHaveLength(0);
    expect(props).toHaveLength(1);
  });

  it("regla + auto-confirmación → transacción registrada con el sobre de la regla", async () => {
    const regla = { categoryId: "cat-super", categoryName: "Súper", accountId: "acc-1" };
    const { deps, txns, props } = fakeDeps({
      reglaPara: async () => regla,
      ajustes: async () => ({
        enabled: true,
        autoConfirm: true,
        primaryCurrency: "CRC",
        timezone: "America/Costa_Rica",
      }),
    });
    const r = await procesarPagoWallet(AUTH, PAGO, deps);
    expect(r).toEqual({
      status: 200,
      body: { estado: "registrado", mensaje: "₡5.000 en Automercado → Súper" },
    });
    expect(txns).toEqual([{ pago: expect.objectContaining({ amount: 5000 }), regla }]);
    expect(props).toHaveLength(0);
  });

  it("el mismo pago reenviado en el mismo minuto → duplicado (external_ref)", async () => {
    const { deps, props, avanzar } = fakeDeps();
    expect((await procesarPagoWallet(AUTH, PAGO, deps)).body.estado).toBe("por-revisar");
    avanzar(20_000); // reintento del atajo, mismo minuto
    expect((await procesarPagoWallet(AUTH, PAGO, deps)).body.estado).toBe("duplicado");
    expect(props).toHaveLength(1);
  });

  it("dos pagos idénticos en minutos distintos → dos registros (dos cafés)", async () => {
    const cafe = { comercio: "Café Britt", monto: "₡2 500,00" };
    const { deps, props, avanzar } = fakeDeps();
    expect((await procesarPagoWallet(AUTH, cafe, deps)).body.estado).toBe("por-revisar");
    avanzar(3 * 60_000);
    expect((await procesarPagoWallet(AUTH, cafe, deps)).body.estado).toBe("por-revisar");
    expect(props).toHaveLength(2);
    expect(props[0]!.externalRef).not.toBe(props[1]!.externalRef);
  });

  it("dos cafés idénticos con auto-confirmación → dos transacciones", async () => {
    const cafe = { comercio: "Café Britt", monto: "₡2 500,00" };
    const { deps, txns, avanzar } = fakeDeps({
      reglaPara: async () => ({ categoryId: "cat-cafe", categoryName: "Café", accountId: null }),
      ajustes: async () => ({
        enabled: true,
        autoConfirm: true,
        primaryCurrency: "CRC",
        timezone: "America/Costa_Rica",
      }),
    });
    expect((await procesarPagoWallet(AUTH, cafe, deps)).body.estado).toBe("registrado");
    avanzar(60 * 60_000);
    expect((await procesarPagoWallet(AUTH, cafe, deps)).body.estado).toBe("registrado");
    expect(txns).toHaveLength(2);
  });

  it("pago de Wallet vs transacción manual igual del día anterior → duplicado", async () => {
    const manual: TxnParaConciliar = {
      id: "txn-manual",
      amount: 5000,
      currency: "CRC",
      occurred_on: "2026-12-14",
      merchant_or_source: "Automercado",
      description: null,
      origin: "manual",
    };
    const { deps, props } = fakeDeps({ otrasTxns: [manual] });
    expect((await procesarPagoWallet(AUTH, PAGO, deps)).body.estado).toBe("duplicado");
    expect(props).toHaveLength(0);
  });

  it("el aviso del banco ya entró (propuesta de correo) → duplicado", async () => {
    const avisoBac: PropuestaParaConciliar = {
      id: "prop-bac",
      amount: 5000,
      currency: "CRC",
      occurred_on: "2026-12-15",
      merchant: "AUTOMERCADO",
      source_kind: "bank_notification",
    };
    const { deps, props } = fakeDeps({ otrasProps: [avisoBac] });
    const r = await procesarPagoWallet(AUTH, PAGO, deps);
    expect(r.body.estado).toBe("duplicado");
    expect(props).toHaveLength(0);
  });

  it("choque con el único (cuenta, external_ref) al insertar → duplicado", async () => {
    const { deps } = fakeDeps({ crearPropuesta: async () => "duplicado" });
    expect((await procesarPagoWallet(AUTH, PAGO, deps)).body.estado).toBe("duplicado");
  });

  it("si una dependencia falla responde error con mensaje, sin lanzar", async () => {
    const { deps } = fakeDeps({
      movimientosDelHogar: async () => {
        throw new Error("bd caída");
      },
    });
    const r = await procesarPagoWallet(AUTH, PAGO, deps);
    expect(r.status).toBe(500);
    expect(r.body.mensaje).toBeTruthy();
  });
});

describe("movimientosComparables", () => {
  it("excluye transacciones con origin apple_wallet y propuestas con source_kind apple_wallet", () => {
    const base = { amount: "2500", currency: "CRC", occurred_on: "2026-12-15" };
    const out = movimientosComparables(
      [
        {
          ...base,
          id: "t-wallet",
          merchant_or_source: "Café",
          description: null,
          origin: "apple_wallet",
        },
        {
          ...base,
          id: "t-manual",
          merchant_or_source: null,
          description: "Café",
          origin: "manual",
        },
      ],
      [
        { ...base, id: "p-wallet", merchant: "Café", source_kind: "apple_wallet" },
        { ...base, id: "p-bac", merchant: "CAFE", source_kind: "bank_notification" },
      ],
    );
    expect(out.map((m) => m.id)).toEqual(["t-manual", "p-bac"]);
    expect(out[0]).toMatchObject({ amount: 2500, merchant: "Café", kind: "gasto" });
  });
});

describe("referencia, tarjeta y conciliación con el correo", () => {
  it("la referencia es la misma dentro del minuto y cambia con el monto", () => {
    const a = referenciaWallet(UID, "Automercado", 5000, "CRC", new Date("2026-12-15T18:30:05Z"));
    const b = referenciaWallet(UID, "AUTOMERCADO", 5000, "CRC", new Date("2026-12-15T18:30:55Z"));
    const c = referenciaWallet(UID, "Automercado", 5001, "CRC", new Date("2026-12-15T18:30:05Z"));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("últimos 4 del nombre de la tarjeta", () => {
    expect(ultimos4("BAC Visa •• 1234")).toBe("1234");
    expect(ultimos4("Mastercard")).toBeNull();
  });

  it("el aviso del BAC que llega después ve el gasto de Wallet como candidato", () => {
    // El conciliador de la bandeja (attachDuplicateHints) compara la propuesta del correo
    // contra las transacciones con buscarCandidato: una transacción de Wallet es candidata.
    const deWallet: Movimiento = {
      id: "txn-wallet",
      kind: "gasto",
      amount: 5000,
      currency: "CRC",
      occurredOn: "2026-12-15",
      merchant: "Automercado",
    };
    const avisoBac: Movimiento = {
      id: "prop-bac",
      kind: "gasto",
      amount: 5000,
      currency: "CRC",
      occurredOn: "2026-12-16", // el banco liquida al día siguiente
      merchant: "AUTOMERCADO",
    };
    expect(buscarCandidato(avisoBac, [deWallet])?.id).toBe("txn-wallet");
  });

  it("confirmar una propuesta de Wallet conserva el origen apple_wallet", () => {
    const base = {
      id: "p1",
      kind: "gasto" as const,
      amount: 5000,
      currency: "CRC",
      occurredOn: "2026-12-15",
      merchant: "Automercado",
      cardLast4: null,
      cardLabel: null,
      confidence: 0.9,
      bankCode: null,
      externalRef: "wallet:abc",
    };
    expect(proposalToTxnInput({ ...base, sourceKind: "apple_wallet" })).toMatchObject({
      origin: "apple_wallet",
      source: "apple_wallet",
    });
    expect(proposalToTxnInput({ ...base, sourceKind: "bank_notification" })).toMatchObject({
      origin: "imported",
      source: "email",
    });
  });
});
