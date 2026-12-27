/**
 * EL AVISO DE UN GASTO QUE LLEGÓ POR EL CORREO DEL BANCO, de punta a punta: el lector de correos, el
 * almacén, las preferencias y el candado son los reales, sobre una base en memoria. Solo se simulan
 * el buzón, las llaves, el envío, la regla del comercio y el alta del gasto.
 */
import { readFileSync } from "node:fs";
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
import { MAX_SUELTOS, type GastoPorAvisar } from "@/lib/push/gasto-detectado";
import type { MensajePush } from "@/lib/push/mensaje";
import {
  HORA_UTC_DEL_RITMO,
  horaDelRecordatorio,
  recordarGastosDeLaNoche,
} from "@/lib/push/recordar-gastos";
import { textoDeLaManana, textoDeUno, textoDeVarios } from "@/lib/push/texto-de-gasto";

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
        notifications: over.notifications ?? {},
        ...over.ajustes,
      },
      { user_id: "u-otra", wallet_import_enabled: true, wallet_auto_confirm: true },
    ],
    push_devices: ["u-correo", "u-otra"].map((user_id) => ({
      user_id,
      last_seen_at: "2026-12-09T15:00:00.000Z",
    })),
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
/** Todo lo que un aviso de gastos puede decir. */
const FRASES = [
  "Tenés un gasto nuevo",
  "Tenés N gastos nuevos",
  "Tu pago ya tiene su monto",
  "Quedó en su sobre",
  "¿A qué sobre va?",
  "Cada uno quedó en su sobre",
  "Falta elegir el sobre de cada uno",
  "A N le falta el sobre",
  "A N les falta el sobre",
];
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
        titulo: "Tenés un gasto nuevo",
        cuerpo: "Quedó en su sobre",
        ruta: "/m/transacciones",
        venceEnSegundos: (180 - 4) * 60,
        reemplaza: expect.stringMatching(/^[0-9a-f]{64}$/),
      },
    ]);
  });

  it("espera a la persona", async () => {
    await leer(correo(compra(101)));
    expect(enviados()).toMatchObject([
      { titulo: "Tenés un gasto nuevo", cuerpo: "¿A qué sobre va?" },
    ]);
  });

  it.each([
    ["quedó guardado", conocido, "Quedó en su sobre"],
    ["falta el sobre", null, "¿A qué sobre va?"],
  ])("completó el monto de un pago de Apple Pay y %s", async (_, regla, cuerpo) => {
    montar({ tablas: { ingest_proposals: [applePay({ status: "sin_monto", amount: null })] } });
    h.regla.mockResolvedValue(regla);
    expect(await leer(correo(compra(101)))).toMatchObject({ completadosWallet: 1 });
    // Pagó otra persona del hogar: el aviso es de la dueña del correo.
    expect(enviados()).toMatchObject([
      { userId: "u-correo", titulo: "Tu pago ya tiene su monto", cuerpo },
    ]);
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
    ["los avisos de gastos apagados", { gastoNuevo: false }],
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
});

describe("una sola vez por gasto", () => {
  const gasto = (n: number, over: Partial<GastoPorAvisar> = {}): GastoPorAvisar => ({
    userId: "u-correo",
    timezone: null,
    clave: `clave-${n}`,
    recibidoMs: AHORA.getTime() - 60_000 + n,
    ocurrioEl: "2026-12-10",
    avisoId: `aviso-${n}`,
    guardado: false,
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
    expect(enviados().map((m) => m.titulo)).toEqual(Array(3).fill("Tenés un gasto nuevo"));
    // El que llegó antes sale antes: es el que vence primero.
    const vence = enviados().map((m) => m.venceEnSegundos);
    expect(vence).toEqual([...vence].sort((a, b) => a - b));
  });

  it("con cuatro o más, uno solo", async () => {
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
    expect(textoDeVarios(4, 0).cuerpo).toBe("Cada uno quedó en su sobre");
    expect(textoDeVarios(4, 1).cuerpo).toBe("A 1 le falta el sobre");
    expect(textoDeVarios(4, 3).cuerpo).toBe("A 3 les falta el sobre");
    expect(textoDeVarios(4, 4).cuerpo).toBe("Falta elegir el sobre de cada uno");
  });
});

describe("privacidad: ningún aviso lleva monto, comercio ni sobre", () => {
  it("con ningún camino, ni aunque quede guardada una preferencia vieja", async () => {
    const correos = [
      () => correo(compra(101)),
      () => correo(compra(102, { monto: "USD 12.50" })),
      () => correo(compra(103, { monto: "CRC 123,456,789.55" })),
    ];
    for (const regla of [null, conocido]) {
      for (const uno of correos) {
        montar({ notifications: { gastoConDetalle: true } });
        h.regla.mockResolvedValue(regla);
        await leer(uno());
      }
      montar({ tablas: { ingest_proposals: [applePay({ status: "sin_monto", amount: null })] } });
      await leer(correo(compra(104)));
      montar();
      await leer(...[1, 2, 3, 4].map((n) => correo(compra(200 + n))));
    }
    expect(h.enviar.mock.calls.length).toBeGreaterThanOrEqual(10);
    for (const { reemplaza, userId, venceEnSegundos, ...visible } of enviados()) {
      void [reemplaza, userId, venceEnSegundos];
      expect(Object.keys(visible).sort()).toEqual(["cuerpo", "ruta", "tipo", "titulo"]);
      expect(JSON.stringify(visible)).not.toMatch(/₡|\$|5\.?600|12[.,]50|123|caf[eé]|comidas/i);
      expect(FRASES).toContain(visible.titulo.replace(/\d+/, "N"));
      expect(FRASES).toContain(visible.cuerpo.replace(/\d+/, "N"));
    }
  });

  it("el tipo del mensaje no los admite", () => {
    const comun = { tipo: "gasto_detectado", ruta: "/m", venceEnSegundos: 1 } as const;
    const bien: MensajePush = { ...comun, ...textoDeUno({ guardado: true, completoPago: false }) };
    // @ts-expect-error un monto y un comercio en el título no compilan
    const conMonto: MensajePush = { ...bien, titulo: "₡5.600 en Comercio" };
    // @ts-expect-error el nombre del sobre en el cuerpo no compila
    const conSobre: MensajePush = { ...bien, cuerpo: "Quedó en Comidas" };
    // @ts-expect-error un texto armado con datos tampoco
    const armado: MensajePush = { ...bien, titulo: `Gasto en ${String(conMonto.ruta)}` };
    // @ts-expect-error el gasto que se avisa no tiene dónde llevar el monto
    const gasto: Partial<GastoPorAvisar> = { monto: 5600 };
    expect([conSobre, armado, gasto]).toHaveLength(3);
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

/** Un instante en hora de Costa Rica. */
const cr = (dia: number, hora: string) => new Date(`2026-12-${dia}T${hora}:00-06:00`);

/** Llega un correo del banco a esa hora, con la compra de esa fecha. */
async function llega(cuando: Date, ref = 101, fecha = "Dec 10, 2026") {
  vi.setSystemTime(cuando);
  await leer(
    correo(compra(ref, { fecha }), {
      receivedAt: new Date(cuando.getTime() - 60_000).toISOString(),
    }),
  );
}
async function manana(cuando = cr(11, "08:00")) {
  h.enviar.mockClear();
  vi.setSystemTime(cuando);
  await recordarGastosDeLaNoche();
}

describe("de noche", () => {
  it.each([
    ["20:59", 10, undefined],
    ["21:15", 10, true],
    ["02:00", 11, true],
    ["06:59", 11, true],
    ["07:00", 11, undefined],
  ])("a las %s avisa; sin sonido solo entre las 21:00 y las 7:00", async (hora, dia, mudo) => {
    await llega(cr(dia, hora), 101, `Dec ${dia}, 2026`);
    expect(enviados()).toHaveLength(1);
    expect(enviados()[0]!.sinSonido).toBe(mudo);
  });

  it("la noche es la de la persona, no la del banco", async () => {
    montar({ ajustes: { timezone: "Europe/Madrid" } });
    await llega(cr(10, "15:00")); // 22:00 en Madrid
    expect(enviados()).toMatchObject([{ sinSonido: true }]);
  });
});

describe("el recordatorio de la mañana", () => {
  it("un gasto de las 21:15 es de ayer", async () => {
    await llega(cr(10, "21:15"));
    await manana();
    expect(enviados()).toEqual([
      {
        userId: "u-correo",
        tipo: "gasto_detectado",
        titulo: "Tenés un gasto nuevo de ayer",
        cuerpo: "¿A qué sobre va?",
        ruta: "/m/transacciones",
        venceEnSegundos: 3 * 60 * 60,
        reemplaza: expect.stringMatching(/^[0-9a-f]{64}$/),
      },
    ]);
  });

  it("uno de las 2:00 es de hoy; uno de cada uno, de ayer y hoy", async () => {
    await llega(cr(11, "02:00"), 102, "Dec 11, 2026");
    await manana();
    expect(enviados()).toMatchObject([{ titulo: "Tenés un gasto nuevo de hoy" }]);

    montar();
    await llega(cr(10, "21:15"), 101);
    await llega(cr(11, "02:00"), 102, "Dec 11, 2026");
    await manana();
    expect(enviados()).toMatchObject([
      {
        titulo: "Tenés 2 gastos nuevos de ayer y hoy",
        cuerpo: "Falta elegir el sobre de cada uno",
      },
    ]);
  });

  it("varios de la noche, también los que salieron resumidos: uno solo", async () => {
    vi.setSystemTime(cr(10, "22:00"));
    await leer(
      ...[1, 2, 3, 4].map((n) => correo(compra(n + 100), { receivedAt: cr(10, "21:58") })),
    );
    await llega(cr(10, "23:00"), 110);
    await manana();
    expect(enviados()).toMatchObject([{ titulo: "Tenés 5 gastos nuevos de ayer" }]);
  });

  it("los del día no se recuerdan", async () => {
    await llega(cr(10, "20:30"));
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it.each([
    [
      "un evento de producto",
      () => {
        base.tablas.product_events = [
          { user_id: "u-correo", name: "dia_activo", created_at: cr(11, "07:10").toISOString() },
        ];
      },
    ],
    [
      "el teléfono que se registró al abrir",
      () => {
        base.tablas.push_devices![0]!.last_seen_at = cr(10, "21:30").toISOString();
      },
    ],
  ])("abrió la app después, según %s: no sale", async (_, abrir) => {
    await llega(cr(10, "21:15"));
    abrir();
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("abrirla antes de ese aviso no cuenta, y lo que escribe un cron tampoco", async () => {
    await llega(cr(11, "02:00"), 101, "Dec 11, 2026");
    base.tablas.product_events = [
      { user_id: "u-correo", name: "dia_activo", created_at: cr(11, "00:10").toISOString() },
      { user_id: "u-correo", name: "push_enviado", created_at: cr(11, "07:30").toISOString() },
    ];
    await manana();
    expect(enviados()).toHaveLength(1);
  });

  it("solo cuenta los que llegaron después de la última vez que abrió", async () => {
    await llega(cr(10, "21:15"), 101);
    await llega(cr(10, "23:15"), 102);
    base.tablas.push_devices![0]!.last_seen_at = cr(10, "22:00").toISOString();
    await manana();
    expect(enviados()).toMatchObject([{ titulo: "Tenés un gasto nuevo de ayer" }]);
  });

  it.each(["confirmed", "discarded"])("si alguien ya lo resolvió (%s), no sale", async (status) => {
    await llega(cr(10, "21:15"));
    base.tablas.ingest_proposals![0]!.status = status;
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("si el gasto se borró, no sale", async () => {
    await llega(cr(10, "21:15"));
    base.tablas.ingest_proposals = [];
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("el que entró solo a su sobre no espera nada: no se recuerda", async () => {
    h.regla.mockResolvedValue(conocido);
    await llega(cr(10, "21:15"));
    expect(enviados()).toHaveLength(1);
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("un pago de Apple Pay que recibió su monto: mientras espere su sobre, sí", async () => {
    const montarPago = () =>
      montar({ tablas: { ingest_proposals: [applePay({ status: "sin_monto", amount: null })] } });
    montarPago();
    await llega(cr(10, "21:15"));
    await manana();
    expect(enviados()).toMatchObject([
      { userId: "u-correo", titulo: "Tenés un gasto nuevo de ayer" },
    ]);
    montarPago();
    await llega(cr(10, "21:15"));
    base.tablas.ingest_proposals!.find((p) => p.id === "p-1")!.status = "confirmed";
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("a las 8:00 de la persona, en su zona", async () => {
    montar({ ajustes: { timezone: "Europe/Madrid" } });
    await llega(cr(10, "15:00")); // 22:00 en Madrid
    await manana(); // 15:00 en Madrid
    expect(h.enviar).not.toHaveBeenCalled();
    await manana(new Date("2026-12-11T08:00:00+01:00"));
    expect(enviados()).toMatchObject([{ titulo: "Tenés un gasto nuevo de ayer" }]);
  });

  it("dos corridas a la vez, y otra después: uno solo", async () => {
    await llega(cr(10, "21:15"));
    h.enviar.mockClear();
    vi.setSystemTime(cr(11, "08:00"));
    await Promise.all([recordarGastosDeLaNoche(), recordarGastosDeLaNoche()]);
    vi.setSystemTime(cr(11, "08:40"));
    await recordarGastosDeLaNoche();
    expect(h.enviar).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["el aviso apagado", { gastoNuevo: false }],
    ["el push apagado", { push: false }],
  ])("con %s desde anoche, no sale", async (_, notifications) => {
    await llega(cr(10, "21:15"));
    base.tablas.user_settings![0]!.notifications = notifications;
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("con la bandera apagada no hay ni una consulta", async () => {
    await llega(cr(10, "21:15"));
    vi.stubEnv("NEXT_PUBLIC_PUSH", "");
    h.consultas.length = 0;
    await manana();
    expect(h.consultas).toEqual([]);
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("si anoche no le llegó a ningún teléfono, no hay nada que recordar", async () => {
    h.enviar.mockResolvedValue({ dispositivos: 1, entregados: 0, muertos: 0 });
    await llega(cr(10, "21:15"));
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it.each([
    "processed_events",
    "ingest_proposals",
    "user_settings",
    "push_devices",
    "product_events",
  ])("si no se puede leer %s, no sale", async (tabla) => {
    await llega(cr(10, "21:15"));
    base.fallarLectura = (t) => (t === tabla ? { code: "57014", message: "caída" } : null);
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("si no se puede tomar el candado, no sale", async () => {
    await llega(cr(10, "21:15"));
    base.fallar = (_t, op) => (op === "upsert" ? { code: "57014", message: "caída" } : null);
    await manana();
    expect(h.enviar).not.toHaveBeenCalled();
  });

  it("no lee ni escribe el candado del ritmo", async () => {
    await llega(cr(10, "21:15"));
    await manana();
    expect(h.enviar).toHaveBeenCalledTimes(1);
    expect(h.consultas).not.toContain("notification_log");
  });
});

describe("a qué hora sale, sin juntarse con un aviso del ritmo", () => {
  const TZ = "America/Costa_Rica";

  it("la hora del ritmo es la de vercel.json", () => {
    const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    for (const job of ["ventana", "cierre"]) {
      expect(crons.find((c) => c.path === `/api/rhythm/${job}`)?.schedule).toBe(
        `0 ${HORA_UTC_DEL_RITMO} * * *`,
      );
    }
  });

  it.each([
    [cr(11, "08:00"), TZ, 8],
    [cr(27, "08:00"), TZ, 8],
    [cr(28, "08:00"), TZ, 9], // cierre de mes, a las 14:00 UTC
    [new Date("2027-01-05T14:00:00Z"), TZ, 9], // ventana de los sobres
    [new Date("2027-01-06T14:00:00Z"), TZ, 8],
    [cr(28, "08:00"), "Europe/Madrid", 8], // allá el del ritmo cae a las 15:00
  ])("%s en %s: a las %i", (ahora, tz, hora) => {
    expect(horaDelRecordatorio(tz, ahora)).toBe(hora);
  });

  it("la noche del 27 se recuerda el 28 a las 9:00 y no a las 8:00", async () => {
    await llega(cr(27, "21:15"), 101, "Dec 27, 2026");
    await manana(cr(28, "08:00"));
    expect(h.enviar).not.toHaveBeenCalled();
    await manana(cr(28, "09:00"));
    expect(enviados()).toMatchObject([{ titulo: "Tenés un gasto nuevo de ayer" }]);
  });
});

describe("los textos", () => {
  it("si la fecha no es ni de ayer ni de hoy, no se dice cuándo", () => {
    const dias = { ayer: "2026-12-10", hoy: "2026-12-11" };
    expect(textoDeLaManana(["2026-12-09"], dias).titulo).toBe("Tenés un gasto nuevo");
    expect(textoDeLaManana(["2026-12-09", dias.hoy], dias).titulo).toBe("Tenés 2 gastos nuevos");
    expect(textoDeLaManana([dias.hoy, dias.hoy], dias).titulo).toBe("Tenés 2 gastos nuevos de hoy");
  });

  it("entran en un renglón de la pantalla bloqueada", () => {
    const dias = { ayer: "a", hoy: "h" };
    for (const t of [
      textoDeUno({ guardado: false, completoPago: true }),
      textoDeVarios(99, 98),
      textoDeVarios(99, 99),
      textoDeLaManana([...Array(98).fill("a"), "h"], dias),
    ]) {
      expect(t.titulo.length).toBeLessThanOrEqual(40);
      expect(t.cuerpo.length).toBeLessThanOrEqual(40);
    }
  });
});
