import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** «Puede que el correo de tu banco no esté llegando»: cuándo sale, cuándo se va y cómo se cierra. */

const h = vi.hoisted(() => ({ base: null as unknown, hogar: ["u-1"] }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: "u-1" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => h.base }));
vi.mock("@/lib/household/active", () => ({ householdMemberIds: async () => h.hogar }));

import { bancoDeLaTarjeta } from "@/lib/ingestion/correo-callado";
import { CR_BANKS } from "@/lib/ingestion/sources/common";
import { cerrarCorreoCalladoAction } from "@/modules/financial-base/api/correo-callado-actions";
import { CorreoCalladoCard } from "@/modules/financial-base/components/v2/correo-callado-card";
import { deBanco } from "@/modules/financial-base/engine/origen-del-gasto";
import { listBancosCallados } from "@/modules/financial-base/services/correo-callado-service";

const AHORA = Date.parse("2026-12-26T18:00:00Z");
const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
const hace = (ms: number) => new Date(AHORA - ms).toISOString();

const pago = (over: FilaMem = {}): FilaMem => ({
  id: "p-1",
  user_id: "u-1",
  household_id: null,
  kind: "gasto",
  source_kind: "apple_wallet",
  status: "pending",
  bank_code: null,
  card_last4: "4242",
  wallet_card: null,
  external_ref: "wallet:1",
  created_at: hace(HORA),
  ...over,
});
const correo = (over: FilaMem = {}): FilaMem => ({
  id: "a-1",
  user_id: "u-1",
  household_id: null,
  kind: "gasto",
  source_kind: "bank_notification",
  status: "confirmed",
  bank_code: "BAC",
  card_last4: "4242",
  external_ref: "bac:1",
  created_at: hace(5 * DIA),
  ...over,
});
const gasto = (over: FilaMem = {}): FilaMem => ({
  id: "t-1",
  user_id: "u-1",
  kind: "gasto",
  origin: "apple_wallet",
  bank_code: null,
  card_last4: "4242",
  external_ref: "wallet:1",
  created_at: hace(HORA),
  ...over,
});

let base: BaseEnMemoria;
function montar(tablas: {
  cola?: FilaMem[];
  gastos?: FilaMem[];
  sinLeer?: FilaMem[];
  cerrados?: Record<string, string>;
}) {
  base = baseEnMemoria({
    ingest_proposals: tablas.cola ?? [],
    transactions: tablas.gastos ?? [],
    ingest_notices: tablas.sinLeer ?? [],
    user_settings: [{ user_id: "u-1", correo_callado_cerrado: tablas.cerrados ?? {} }],
  });
  h.base = base;
}
const callados = async (ahora = AHORA) => (await listBancosCallados(ahora)).map((b) => b.codigo);

beforeEach(() => {
  h.hogar = ["u-1"];
  montar({});
});

describe("cuándo avisa", () => {
  it.each(["pending", "sin_monto"])("un pago en la cola (%s) sin su aviso", async (status) => {
    montar({ cola: [pago({ status }), correo()] });
    expect(await listBancosCallados(AHORA)).toEqual([{ codigo: "BAC", de: "de BAC" }]);
  });

  it("un pago que ya es un gasto", async () => {
    montar({ cola: [correo()], gastos: [gasto()] });
    expect(await callados()).toEqual(["BAC"]);
  });

  it("recién a los 30 minutos", async () => {
    montar({ cola: [pago({ created_at: hace(29 * MIN) }), correo()] });
    expect(await callados()).toEqual([]);
    montar({ cola: [pago({ created_at: hace(30 * MIN) }), correo()] });
    expect(await callados()).toEqual(["BAC"]);
  });

  it("varios pagos del mismo banco, un solo aviso", async () => {
    montar({
      cola: [pago(), pago({ id: "p-2", external_ref: "wallet:2" }), correo()],
      gastos: [gasto({ id: "t-3", external_ref: "wallet:3" })],
    });
    expect(await callados()).toEqual(["BAC"]);
  });

  it("un aviso por banco", async () => {
    montar({
      cola: [
        pago(),
        pago({ id: "p-2", external_ref: "wallet:2", card_last4: "1111" }),
        correo(),
        correo({ id: "a-2", external_ref: "bcr:1", bank_code: "BCR", card_last4: "1111" }),
      ],
    });
    expect((await callados()).sort()).toEqual(["BAC", "BCR"]);
  });
});

describe("cuándo no", () => {
  it("sin correo conectado: nunca llegó nada de ese banco", async () => {
    montar({ cola: [pago({ wallet_card: "BAC Visa" })] });
    expect(await callados()).toEqual([]);
  });

  it("lo último de ese banco ya pasó los 30 días", async () => {
    montar({ cola: [pago(), correo({ created_at: hace(31 * DIA) })] });
    expect(await callados()).toEqual([]);
  });

  it("no se sabe de qué banco es la tarjeta", async () => {
    montar({ cola: [pago({ card_last4: "9999", wallet_card: "Visa Débito" }), correo()] });
    expect(await callados()).toEqual([]);
    montar({ cola: [pago({ card_last4: null }), correo()] });
    expect(await callados()).toEqual([]);
  });

  it("el pago ya recibió su aviso o se descartó", async () => {
    montar({ cola: [pago({ bank_code: "BAC" }), pago({ status: "discarded" }), correo()] });
    expect(await callados()).toEqual([]);
  });

  it("los pagos de otra persona del hogar", async () => {
    montar({ cola: [pago({ user_id: "u-2" }), correo()] });
    expect(await callados()).toEqual([]);
  });

  it("en un hogar, el nombre de la tarjeta no alcanza: el correo puede ser de otra persona", async () => {
    const porNombre = [pago({ card_last4: null, wallet_card: "BAC Visa" }), correo()];
    montar({ cola: porNombre });
    expect(await callados()).toEqual(["BAC"]);
    h.hogar = ["u-1", "u-2"];
    expect(await callados()).toEqual([]);
    montar({ cola: [pago(), correo({ user_id: "u-2" })] });
    expect(await callados()).toEqual(["BAC"]);
  });

  it("el correo le ganó al pago por unos minutos", async () => {
    montar({ cola: [pago(), correo({ created_at: hace(HORA + 29 * MIN) })] });
    expect(await callados()).toEqual([]);
    montar({ cola: [pago(), correo({ created_at: hace(HORA + 30 * MIN) })] });
    expect(await callados()).toEqual(["BAC"]);
  });

  it("un pago viejo: hasta tres días", async () => {
    montar({ cola: [pago({ created_at: hace(3 * DIA) }), correo()] });
    expect(await callados()).toEqual(["BAC"]);
    montar({ cola: [pago({ created_at: hace(3 * DIA + 1) }), correo()] });
    expect(await callados()).toEqual([]);
  });

  it("un gasto confirmado hoy cuenta desde que se pagó, no desde que se confirmó", async () => {
    const viejo = pago({ status: "confirmed", created_at: hace(4 * DIA) });
    montar({ cola: [viejo, correo()], gastos: [gasto()] });
    expect(await callados()).toEqual([]);
    // El correo llegó entre el pago y la confirmación: el correo funciona.
    montar({
      cola: [
        pago({ status: "confirmed", created_at: hace(5 * HORA) }),
        correo({ created_at: hace(4 * HORA) }),
      ],
      gastos: [gasto()],
    });
    expect(await callados()).toEqual([]);
  });

  it("las partes de un gasto dividido no son un pago nuevo", async () => {
    montar({ cola: [correo()], gastos: [gasto({ external_ref: null })] });
    expect(await callados()).toEqual([]);
  });

  it.each(["pagos", "ajustes"])("si no se puede leer (%s), no avisa ni rompe", async (que) => {
    montar({ cola: [pago(), correo()] });
    base.fallarLectura = (t) =>
      t === (que === "pagos" ? "ingest_proposals" : "user_settings")
        ? { code: "42703", message: "sin la migración" }
        : null;
    expect(await callados()).toEqual([]);
  });
});

describe("se va cuando llega un correo de ese banco", () => {
  it("posterior al pago, aunque sea de otra compra o llegue tarde", async () => {
    montar({ cola: [pago({ created_at: hace(20 * HORA) }), correo()] });
    expect(await callados()).toEqual(["BAC"]);
    base.tablas.ingest_proposals!.push(
      correo({ id: "a-2", external_ref: "bac:2", card_last4: "1111", created_at: hace(MIN) }),
    );
    expect(await callados()).toEqual([]);
  });

  it("uno anterior al pago, o de otro banco, no alcanza", async () => {
    montar({
      cola: [
        pago(),
        correo({ created_at: hace(2 * HORA) }),
        correo({
          id: "a-2",
          external_ref: "x",
          bank_code: "BCR",
          card_last4: null,
          created_at: hace(MIN),
        }),
      ],
    });
    expect(await callados()).toEqual(["BAC"]);
  });

  it("también uno del banco que todavía no sabemos leer", async () => {
    const sinLeer = {
      kind: "unparsed",
      from_address: "avisos@example.com",
      created_at: hace(MIN),
    };
    montar({ cola: [pago(), correo()], sinLeer: [sinLeer] });
    expect(await callados()).toEqual(["BAC"]);
    const dominio = CR_BANKS.find((b) => b.code === "BAC")!.domains[0];
    montar({
      cola: [pago(), correo()],
      sinLeer: [{ ...sinLeer, from_address: `avisos@${dominio}` }],
    });
    expect(await callados()).toEqual([]);
  });
});

describe("cerrarlo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: AHORA, toFake: ["Date"] });
    return () => vi.useRealTimers();
  });

  it("no vuelve por los mismos pagos ni por uno más viejo; por uno nuevo, sí", async () => {
    montar({ cola: [pago(), correo()], cerrados: { BCR: hace(DIA) } });
    expect(await cerrarCorreoCalladoAction("BAC")).toEqual({ ok: true });
    expect(base.tablas.user_settings![0]!.correo_callado_cerrado).toEqual({
      BCR: hace(DIA),
      BAC: new Date(AHORA).toISOString(),
    });
    base.tablas.ingest_proposals!.push(
      pago({ id: "p-2", external_ref: "wallet:2", created_at: hace(2 * HORA) }),
    );
    expect(await callados(AHORA + HORA)).toEqual([]);

    base.tablas.ingest_proposals!.push(
      pago({ id: "p-3", external_ref: "wallet:3", created_at: hace(-HORA) }),
    );
    expect(await callados(AHORA + 2 * HORA)).toEqual(["BAC"]);
  });

  it("cerrar un banco no calla otro", async () => {
    montar({ cola: [pago(), correo()], cerrados: { BCR: hace(0) } });
    expect(await callados()).toEqual(["BAC"]);
  });

  it.each([
    ["un banco que no existe", "NADIE"],
    ["otra cosa", { BAC: 1 }],
  ])("no guarda %s", async (_n, banco) => {
    expect(await cerrarCorreoCalladoAction(banco)).toEqual({ ok: false });
    expect(base.tablas.user_settings![0]!.correo_callado_cerrado).toEqual({});
  });
});

describe("en Costa Rica", () => {
  it("un pago a las 11:50 p. m. del 25 (ya 26 en UTC) espera sus 30 minutos y no cuenta como viejo", async () => {
    const pagado = Date.parse("2026-12-25T23:50:00-06:00");
    montar({
      cola: [
        pago({ occurred_on: "2026-12-25", created_at: new Date(pagado).toISOString() }),
        correo({ created_at: "2026-12-25T23:00:00-06:00" }),
      ],
    });
    expect(await callados(pagado + 29 * MIN)).toEqual([]);
    expect(await callados(pagado + 30 * MIN)).toEqual(["BAC"]);
    base.tablas.ingest_proposals![1]!.created_at = "2026-12-26T00:05:00-06:00";
    expect(await callados(pagado + 30 * MIN)).toEqual([]);
  });
});

describe("de qué banco es la tarjeta", () => {
  const conocidas = [
    { last4: "4242", bankCode: "BAC" },
    { last4: "4242", bankCode: "BAC" },
    { last4: "7777", bankCode: "BAC" },
    { last4: "7777", bankCode: "BCR" },
  ];
  it.each([
    ["por los últimos 4", "4242", null, "BAC"],
    ["por el nombre", null, "Banco Nacional Visa", "BNCR"],
    ["los dos de acuerdo", "4242", "BAC Credomatic", "BAC"],
    ["en contra: no se sabe", "4242", "BCR Mastercard", null],
    ["los mismos dígitos en dos bancos: no se sabe", "7777", null, null],
    ["dos bancos en el nombre: no se sabe", null, "BAC o BCR", null],
    ["nada que lo diga", "9999", "Visa Platinum", null],
    ["un nombre que contiene las letras no alcanza", null, "Tabaco Visa", null],
  ])("%s", (_n, cardLast4, walletCard, banco) => {
    expect(bancoDeLaTarjeta({ cardLast4, walletCard }, conocidas)).toBe(banco);
  });
});

describe("la tarjeta", () => {
  const bancos = [
    { codigo: "BNCR", de: "del Banco Nacional" },
    { codigo: "BAC", de: "de BAC" },
  ];
  const html = (b: typeof bancos, piel: "web" | "m" | "v2") =>
    renderToStaticMarkup(<CorreoCalladoCard bancos={b} piel={piel} />);

  it("sin bancos no dibuja nada", () => {
    expect(html([], "web")).toBe("");
  });

  it.each([
    ["web", "/configuracion#correos-del-banco"],
    ["m", "/m/perfil?administrar=1#correos-del-banco"],
    ["v2", "/m/perfil?administrar=1#correos-del-banco"],
  ] as const)("%s: nombra el banco, lleva a Correos del banco y se cierra", (piel, href) => {
    const out = html(bancos, piel);
    const texto = out.replace(/<[^>]+>/g, "");
    expect(texto).toContain("Puede que el correo del Banco Nacional no esté llegando");
    expect(texto).toContain("Puede que el correo de BAC no esté llegando");
    expect(out.split(`href="${href}"`)).toHaveLength(3);
    expect(out).toContain('aria-label="Cerrar el aviso del correo de BAC"');
    if (piel === "v2") expect(out).not.toMatch(/class="(?!mk-|help-btn)/);
  });

  it("todos los bancos tienen cómo nombrarse", () => {
    for (const b of CR_BANKS) expect(deBanco(b.code)).not.toBe("de tu banco");
  });
});
