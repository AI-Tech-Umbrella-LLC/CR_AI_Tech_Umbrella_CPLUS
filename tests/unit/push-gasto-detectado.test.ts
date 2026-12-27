/**
 * EL AVISO DE UN GASTO QUE LLEGÓ POR EL CORREO DEL BANCO, de punta a punta: el lector de correos, el
 * almacén, las preferencias y el candado son los reales, sobre una base en memoria. Solo se simulan
 * el buzón, las llaves, el envío, la regla del comercio y el alta del gasto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  crear: vi.fn(),
  regla: vi.fn(),
  enviar: vi.fn(),
  despues: [] as (() => Promise<void>)[],
  sinPeticion: false,
  llaves: true,
  correos: [] as unknown[],
  base: null as unknown,
  consultas: [] as string[],
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("next/server", () => ({
  after: (tarea: () => Promise<void>) => {
    if (h.sinPeticion) throw new Error("fuera de una petición");
    h.despues.push(tarea);
  },
}));
vi.mock("@/lib/logger", () => ({ logger: h.log }));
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
vi.mock("@/lib/auth/effective-plan", () => ({ readEffectivePlan: async () => "max" }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (tabla: string) => {
      h.consultas.push(tabla);
      return (h.base as BaseEnMemoria).from(tabla);
    },
  }),
}));
vi.mock("@/lib/push/config", () => ({
  configFcm: () => (h.llaves ? {} : null),
  configApns: () => null,
}));
vi.mock("@/lib/push/index", () => ({ enviarPushAPersona: h.enviar }));
vi.mock("@/lib/ingestion/email/imap-client", () => ({
  isEmailIngestConfigured: () => true,
  createExpungeClient: vi.fn(),
  createImapClient: async () => ({
    listUnseen: async () => h.correos,
    markSeen: async () => {},
    close: async () => {},
  }),
}));

import { runEmailIngestPoll } from "@/lib/ingestion/email/run-poll";
import { avisarGastos } from "@/lib/push/avisar-gastos";
import {
  CUERPO_MAX,
  MAX_SUELTOS,
  TITULO_MAX,
  textoDelGasto,
  textoDelResumen,
  type GastoPorAvisar,
} from "@/lib/push/gasto-detectado";

const AHORA = new Date("2026-12-10T19:00:00Z"); // 13:00 en Costa Rica
const haceMin = (n: number) => new Date(AHORA.getTime() - n * 60_000).toISOString();

const compra = (ref: number, over: { monto?: string; fecha?: string; tipo?: string } = {}) =>
  `A continuación le detallamos la transacción realizada:
Comercio: CAFE PRUEBA
Ciudad y país: SAN JOSE, Costa Rica
Fecha: ${over.fecha ?? "Dec 10, 2026"}, 12:20
VISA: ************4242
Autorización: ${ref}
Referencia: 9000000${ref}
Tipo de Transacción: ${over.tipo ?? "COMPRA"}
Monto: ${over.monto ?? "CRC 5,600.00"}`;
const INGRESO = `BAC le comunica que recibió una transferencia SINPE con el número de referencia 900000000007, el día 10/12/2026 a las 06:54:00 p.m. horas, acreditando la cuenta un monto de 2,500.00 Colones, por concepto de cafe prueba.`;
const SIN_REFERENCIA = `Banco Popular le informa: compra por CRC 5,600.00 en CAFE PRUEBA con su tarjeta terminada en 4242 el 10/12/2026.`;

let uid = 0;
const correo = (text: string, over: Record<string, unknown> = {}) => {
  uid += 1;
  return {
    uid,
    messageId: `<prueba-${uid}@example.invalid>`,
    from: "avisos@example.invalid",
    recipients: [],
    envelopeTo: ["buzon-prueba@example.invalid"],
    subject: "Aviso",
    text,
    receivedAt: haceMin(4),
    fromAuthenticated: false,
    ...over,
  };
};

const applePay = (over: FilaMem = {}): FilaMem => ({
  id: "p-1",
  user_id: "u-otra",
  household_id: "hogar-1",
  kind: "gasto",
  amount: 5600,
  currency: "CRC",
  occurred_on: "2026-12-10",
  merchant: "Café Prueba",
  source_kind: "apple_wallet",
  status: "pending",
  external_ref: "wallet:1",
  bank_code: null,
  card_last4: null,
  created_at: "2026-12-10T18:20:00Z",
  ...over,
});

let base: BaseEnMemoria;
function montar(over: { ajustes?: FilaMem; notifications?: FilaMem; tablas?: object } = {}) {
  base = baseEnMemoria({
    ingest_addresses: [
      {
        address: "buzon-prueba@example.invalid",
        user_id: "u-correo",
        household_id: "hogar-1",
        revoked_at: null,
      },
    ],
    user_settings: [
      {
        user_id: "u-correo",
        email_auto_confirm: true,
        timezone: "America/Costa_Rica",
        notifications: over.notifications ?? { gastoConDetalle: true },
        ...over.ajustes,
      },
      { user_id: "u-otra", wallet_import_enabled: true, wallet_auto_confirm: true },
    ],
    push_devices: [{ user_id: "u-correo" }, { user_id: "u-otra" }],
    expense_categories: [{ id: "cat-1", name: "Comidas" }],
    ...over.tablas,
  });
  h.base = base;
}

/** Una lectura del buzón y, después, lo que quedó para cuando ya se contestó. */
async function leer(...correos: unknown[]) {
  h.correos = correos;
  const r = await runEmailIngestPoll();
  const tareas = h.despues.splice(0);
  for (const t of tareas) await t();
  return r;
}
const enviados = () => h.enviar.mock.calls.map(([userId, m]) => ({ userId, ...m }));
const conocido = { suggestedCategoryId: "cat-1", suggestedAccountId: null };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: AHORA });
  vi.stubEnv("NEXT_PUBLIC_PUSH", "1");
  vi.clearAllMocks();
  h.crear.mockReset().mockResolvedValue({ id: "txn-1" });
  h.regla.mockReset().mockResolvedValue(null);
  h.enviar.mockReset().mockResolvedValue({ dispositivos: 1, entregados: 1, muertos: 0 });
  h.despues.length = 0;
  h.consultas.length = 0;
  h.sinPeticion = false;
  h.llaves = true;
  montar();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("qué dice en cada caso", () => {
  it("entró solo a su sobre", async () => {
    h.regla.mockResolvedValue(conocido);
    expect(await leer(correo(compra(101)))).toMatchObject({ registradosSolos: 1 });
    expect(enviados()).toEqual([
      {
        userId: "u-correo",
        tipo: "gasto_detectado",
        titulo: "₡5.600 en CAFE PRUEBA",
        cuerpo: "Quedó en Comidas",
        ruta: "/m/transacciones",
        venceEnSegundos: (180 - 4) * 60,
        reemplaza: expect.stringMatching(/^[0-9a-f]{64}$/),
      },
    ]);
  });

  it("espera a la persona", async () => {
    await leer(correo(compra(101)));
    expect(enviados()).toMatchObject([
      { titulo: "₡5.600 en CAFE PRUEBA", cuerpo: "¿A qué sobre va?" },
    ]);
  });

  it("completó el monto de un pago de Apple Pay y quedó guardado", async () => {
    montar({
      tablas: { ingest_proposals: [applePay({ status: "sin_monto", amount: null })] },
    });
    h.regla.mockResolvedValue(conocido);
    expect(await leer(correo(compra(101)))).toMatchObject({ completadosWallet: 1 });
    expect(enviados()).toMatchObject([
      { titulo: "₡5.600 en Café Prueba", cuerpo: "Ya tiene su monto. Quedó en Comidas" },
    ]);
  });

  it("completó el monto y falta el sobre", async () => {
    montar({
      tablas: { ingest_proposals: [applePay({ status: "sin_monto", amount: null })] },
    });
    await leer(correo(compra(101)));
    expect(enviados()).toMatchObject([
      {
        // Pagó otra persona del hogar: el aviso es de la dueña del correo.
        userId: "u-correo",
        titulo: "₡5.600 en Café Prueba",
        cuerpo: "Ya tiene su monto. ¿A qué sobre va?",
      },
    ]);
  });

  it.each([
    ["USD 12.50", "$12,50 en CAFE PRUEBA"],
    ["USD 40.00", "$40 en CAFE PRUEBA"],
    ["CRC 123,456,789.55", "₡123.456.789,55 en CAFE PRUEBA"],
  ])("%s", async (monto, titulo) => {
    await leer(correo(compra(101, { monto })));
    expect(enviados()).toMatchObject([{ titulo }]);
  });
});

describe("lo que no avisa", () => {
  it("se unió a un pago de Apple Pay que ya tenía monto, en la cola o ya guardado", async () => {
    montar({ tablas: { ingest_proposals: [applePay()] } });
    expect(await leer(correo(compra(101)))).toMatchObject({ unidosWallet: 1 });

    montar({
      tablas: {
        transactions: [
          { ...applePay({ id: "t-1", origin: "apple_wallet" }), merchant_or_source: "Café Prueba" },
        ],
      },
    });
    expect(await leer(correo(compra(102)))).toMatchObject({ unidosWallet: 1 });
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("un ingreso, una compra reversada y una rechazada", async () => {
    await leer(
      correo(INGRESO),
      correo(compra(101, { tipo: "COMPRA REVERSADA" })),
      correo(compra(102) + "\nSu transacción fue rechazada"),
      correo(compra(103) + "\nLa compra no fue autorizada"),
    );
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("con la bandera apagada: ni consultas ni envíos nuevos, y se guarda igual", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSH", "");
    expect(await leer(correo(compra(101)))).toMatchObject({ propuestos: 1 });
    expect(h.despues).toHaveLength(0);
    expect(h.enviar).not.toHaveBeenCalled();
    expect(h.consultas).not.toContain("push_devices");
    expect(base.tablas.processed_events!.map((f) => f.provider)).toEqual(["email_ingest"]);
  });

  it.each([
    ["los avisos de gastos apagados", { gastoNuevo: false, gastoConDetalle: true }],
    ["todo el push apagado", { push: false }],
  ])("con %s", async (_, notifications) => {
    montar({ notifications });
    await leer(correo(compra(101)));
    expect(h.enviar).not.toHaveBeenCalled();
    expect(base.tablas.ingest_proposals).toHaveLength(1);
  });

  it("sin teléfono registrado, o sin llaves", async () => {
    montar({ tablas: { push_devices: [] } });
    await leer(correo(compra(101)));
    h.llaves = false;
    montar();
    await leer(correo(compra(102)));
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("de noche en la zona de la persona", async () => {
    vi.setSystemTime(new Date("2026-12-11T03:30:00Z")); // 21:30 en Costa Rica
    await leer(correo(compra(101), { receivedAt: "2026-12-11T03:28:00Z" }));
    expect(h.enviar).not.toHaveBeenCalled();
  });
});

describe("solo lo reciente", () => {
  it.each([
    ["llegó hace más de tres horas", { receivedAt: haceMin(181) }, "Dec 10, 2026"],
    ["reenviaron ahora una compra de ayer", {}, "Dec 09, 2026"],
    ["el correo no dice cuándo llegó", { receivedAt: null }, "Dec 10, 2026"],
  ])("%s: no avisa", async (_, over, fecha) => {
    expect(await leer(correo(compra(101, { fecha }), over))).toMatchObject({ propuestos: 1 });
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("lo que llega tarde vence a las tres horas de haber llegado, no después", async () => {
    await leer(correo(compra(101), { receivedAt: haceMin(170) }));
    expect(enviados()).toMatchObject([{ venceEnSegundos: 600 }]);
  });

  it("no se entrega después de las 21:00", async () => {
    vi.setSystemTime(new Date("2026-12-11T02:05:00Z")); // 20:05 en Costa Rica
    await leer(correo(compra(101), { receivedAt: "2026-12-11T02:04:00Z" }));
    expect(enviados()).toMatchObject([{ venceEnSegundos: 3600 }]);
  });
});

describe("una sola vez por gasto", () => {
  const gasto = (n: number, over: Partial<GastoPorAvisar> = {}): GastoPorAvisar => ({
    userId: "u-correo",
    timezone: null,
    clave: `clave-${n}`,
    recibidoMs: AHORA.getTime() - 60_000 + n,
    ocurrioEl: "2026-12-10",
    monto: 5600,
    moneda: "CRC",
    comercio: "Comercio",
    guardado: null,
    completoPago: false,
    ...over,
  });

  it("dos corridas a la vez mandan uno", async () => {
    await Promise.all([avisarGastos([gasto(1)]), avisarGastos([gasto(1)])]);
    expect(h.enviar).toHaveBeenCalledTimes(1);
  });

  it("dos corridas a la vez con la misma tanda mandan un resumen", async () => {
    const tanda = [1, 2, 3, 4, 5].map((n) => gasto(n));
    await Promise.all([avisarGastos(tanda), avisarGastos(tanda)]);
    expect(h.enviar).toHaveBeenCalledTimes(1);
  });

  it("se lee otra vez el mismo correo: no se repite, ni siquiera sin número de referencia", async () => {
    const c = correo(SIN_REFERENCIA);
    await leer(c);
    // Las dos lecturas empezaron antes de que ninguna lo marcara como leído.
    base.tablas.processed_events = base.tablas.processed_events!.filter(
      (f) => f.provider !== "email_ingest",
    );
    await leer(c);
    expect(base.tablas.ingest_proposals).toHaveLength(2); // así era antes de este aviso
    expect(h.enviar).toHaveBeenCalledTimes(1);
  });

  it("dos compras iguales son dos avisos, y uno no tapa al otro", async () => {
    await leer(correo(compra(101)), correo(compra(102)));
    const claves = enviados().map((m) => m.reemplaza);
    expect(new Set(claves).size).toBe(2);
  });

  it("si el envío falla no se reintenta, y el gasto queda", async () => {
    h.enviar.mockRejectedValue(new Error("proveedor caído"));
    const c = correo(compra(101));
    expect(await leer(c)).toMatchObject({ propuestos: 1 });
    await leer(c);
    expect(h.enviar).toHaveBeenCalledTimes(1);
    expect(base.tablas.ingest_proposals).toMatchObject([{ status: "pending", amount: 5600 }]);
  });

  it.each([
    ["el candado", (t: string, op?: string) => t === "processed_events" && op === "upsert", false],
    ["las preferencias", (t: string) => t === "user_settings", true],
  ])("si no se puede leer o tomar %s, no se envía", async (_, falla, lectura) => {
    const error = { code: "57014", message: "caída" };
    if (lectura) base.fallarLectura = (t) => (falla(t) ? error : null);
    else base.fallar = (t, op) => (falla(t, op) ? error : null);
    await expect(avisarGastos([gasto(1)])).resolves.toBeUndefined();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("no toca el candado del ritmo: el recordatorio de hoy sigue en pie", async () => {
    await leer(correo(compra(101)));
    expect(h.enviar).toHaveBeenCalledTimes(1);
    expect(h.consultas).not.toContain("notification_log");
  });
});

describe("muchos juntos", () => {
  const varios = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      correo(compra(101 + i, { monto: `CRC ${i + 1},000.00` }), { receivedAt: haceMin(30 - i) }),
    );

  it("hasta tres, uno por uno y en orden", async () => {
    await leer(...varios(MAX_SUELTOS));
    expect(enviados().map((m) => m.titulo)).toEqual([
      "₡1.000 en CAFE PRUEBA",
      "₡2.000 en CAFE PRUEBA",
      "₡3.000 en CAFE PRUEBA",
    ]);
  });

  it("con cuatro o más, uno solo sin montos", async () => {
    await leer(...varios(MAX_SUELTOS + 1), correo(compra(200, { fecha: "Dec 01, 2026" })));
    expect(enviados()).toMatchObject([
      {
        titulo: "Tenés 4 gastos nuevos",
        cuerpo: "Falta elegir el sobre de cada uno",
        venceEnSegundos: 150 * 60,
      },
    ]);
  });

  it("el resumen cuenta los que esperan", () => {
    const g = (guardado: boolean) =>
      ({ guardado: guardado ? { sobre: "Comidas" } : null }) as GastoPorAvisar;
    expect(textoDelResumen([g(true), g(true), g(true), g(true)]).cuerpo).toBe(
      "Cada uno quedó en su sobre",
    );
    expect(textoDelResumen([g(true), g(true), g(true), g(false)]).cuerpo).toBe(
      "A 1 le falta el sobre",
    );
    expect(textoDelResumen([g(true), g(false), g(false), g(false)]).cuerpo).toBe(
      "A 3 les falta el sobre",
    );
  });
});

describe("privacidad", () => {
  it.each([
    ["sin haber elegido nada", {}],
    ["con el detalle apagado", { gastoConDetalle: false }],
    ["con un valor que no se entiende", { gastoConDetalle: "sí" }],
  ])("%s, no sale monto, comercio ni sobre", async (_, notifications) => {
    montar({ notifications });
    h.regla.mockResolvedValue(conocido);
    await leer(correo(compra(101)));
    expect(enviados()).toMatchObject([
      { titulo: "Tenés un gasto nuevo", cuerpo: "Quedó en su sobre" },
    ]);
    expect(JSON.stringify(enviados())).not.toMatch(/5\.600|CAFE|Comidas/i);
  });

  it("un pago de Apple Pay que recibió su monto lo dice sin mostrarlo", async () => {
    montar({
      notifications: {},
      tablas: { ingest_proposals: [applePay({ status: "sin_monto", amount: null })] },
    });
    await leer(correo(compra(101)));
    expect(enviados()).toMatchObject([
      { titulo: "Tu pago ya tiene su monto", cuerpo: "¿A qué sobre va?" },
    ]);
  });

  it("en un hogar, solo a la persona dueña del correo", async () => {
    await leer(correo(compra(101)));
    expect(enviados().map((m) => m.userId)).toEqual(["u-correo"]);
  });

  it("los registros no llevan monto, comercio ni persona", async () => {
    h.enviar.mockRejectedValue(new Error("falló"));
    await leer(correo(compra(101)));
    const escrito = JSON.stringify(Object.values(h.log).flatMap((f) => f.mock.calls));
    expect(escrito).toContain("push_gasto");
    expect(escrito).not.toMatch(/5600|5\.600|CAFE|u-correo/i);
  });
});

describe("nunca demora", () => {
  it("la lectura contesta antes de enviar nada", async () => {
    h.correos = [correo(compra(101))];
    await runEmailIngestPoll();
    expect(h.enviar).not.toHaveBeenCalled();
    expect(h.despues).toHaveLength(1);
  });

  it("fuera de una petición se envía sin que nadie espere", async () => {
    h.sinPeticion = true;
    await leer(correo(compra(101)));
    await vi.waitFor(() => expect(h.enviar).toHaveBeenCalledTimes(1));
  });
});

describe("el largo", () => {
  const g = {
    monto: 123456789.55,
    moneda: "CRC",
    comercio: "SUPERMERCADO DE NOMBRE LARGUÍSIMO SUCURSAL CENTRO",
    guardado: { sobre: "Alimentación y cosas del hogar de todos los días" },
    completoPago: true,
  } as GastoPorAvisar;

  it("entra en un renglón, con el monto siempre entero", () => {
    const t = textoDelGasto(g, true);
    expect(t.titulo).toMatch(/^₡123\.456\.789,55 en .+…$/);
    expect([...t.titulo].length).toBeLessThanOrEqual(TITULO_MAX);
    expect([...t.cuerpo].length).toBeLessThanOrEqual(CUERPO_MAX);
    for (const guardado of [null, { sobre: null }]) {
      const oculto = textoDelGasto({ ...g, guardado }, false);
      expect([...oculto.cuerpo].length).toBeLessThanOrEqual(CUERPO_MAX);
    }
  });

  it("sin comercio", () => {
    expect(textoDelGasto({ ...g, comercio: null, monto: 5600 }, true).titulo).toBe(
      "Gasto de ₡5.600",
    );
  });
});
