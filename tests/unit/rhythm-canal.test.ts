/**
 * POR DÓNDE SALE CADA AVISO DEL RITMO. Corren los tres crons de verdad contra una base falsa que
 * anota cada consulta; solo se simulan el envío del push, el envío del correo y las llaves. El
 * candado (`reclamarEnvio`) y las preferencias son los reales.
 *
 * La garantía que importa: con `push_devices` vacía, los crons hacen lo mismo que antes del push.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

type Paso = [string, ...unknown[]];
const base = vi.hoisted(() => ({
  consultas: [] as [string, ...unknown[]][][],
  personas: [] as { id: string; email: string | null }[],
  prefs: {} as Record<string, boolean>,
  /** user_id de cada fila de push_devices; "falla" simula la base caída. */
  dispositivos: [] as string[] | "falla",
  /** Candados tomados: "persona|canal|aviso". */
  log: new Set<string>(),
  logIlegible: false,
  /** Para el cierre: una meta sin su aporte del mes. */
  hayPendientes: true,
}));

function responder(pasos: Paso[]): unknown {
  const tabla = pasos[0]![1];
  const arg = (metodo: string, col?: string) =>
    pasos.find((p) => p[0] === metodo && (col === undefined || p[1] === col));
  const persona = arg("eq", "user_id")?.[2];
  switch (tabla) {
    case "user_settings":
      return arg("eq", "user_id")
        ? { data: { notifications: base.prefs } }
        : { data: base.personas.map((p) => ({ user_id: p.id, timezone: "America/Costa_Rica" })) };
    case "product_events":
      return { data: { local_day: new Date().toISOString().slice(0, 10) } };
    case "savings_goals":
      return { data: base.hayPendientes ? [{ id: "meta-1", monthly_contribution: 10 }] : [] };
    case "budget_items":
      return { data: [], count: 2 };
    case "transactions":
      return { data: arg("maybeSingle") ? null : [], count: 0 };
    case "push_devices":
      return base.dispositivos === "falla"
        ? { data: null, error: { code: "57014" } }
        : { data: base.dispositivos.map((user_id) => ({ user_id })) };
    case "notification_log": {
      const alta = arg("insert")?.[1] as Record<string, string> | undefined;
      if (alta) {
        const candado = `${alta.user_id}|${alta.channel}|${alta.kind}`;
        if (base.log.has(candado)) return { error: { code: "23505", message: "duplicada" } };
        base.log.add(candado);
        return { error: null };
      }
      if (base.logIlegible) return { data: null, error: { message: "caída" } };
      const prefijo = `${String(persona)}|${String(arg("eq", "channel")?.[2])}|`;
      return {
        data: [...base.log]
          .filter((c) => c.startsWith(prefijo))
          .map((c) => ({ kind: c.slice(prefijo.length) })),
      };
    }
    default:
      return { data: null };
  }
}

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    auth: {
      admin: {
        listUsers: async () => ({
          data: {
            users: base.personas.map((p) => ({ ...p, created_at: "2026-01-01T12:00:00Z" })),
          },
          error: null,
        }),
      },
    },
    from: (tabla: string) => {
      const pasos: Paso[] = [["from", tabla]];
      base.consultas.push(pasos);
      const q: unknown = new Proxy(
        {},
        {
          get: (_t, metodo: string) =>
            metodo === "then"
              ? (ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) =>
                  Promise.resolve({
                    data: null,
                    error: null,
                    ...(responder(pasos) as object),
                  }).then(ok, mal)
              : (...args: unknown[]) => {
                  pasos.push([metodo, ...args]);
                  return q;
                },
        },
      );
      return q;
    },
  }),
}));

const ingresos = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/modules/financial-base/services/budget-service", () => ({
  ensureRecurringIncome: ingresos,
}));

const llaves = vi.hoisted(() => ({ fcm: true, apns: false }));
vi.mock("@/lib/push/config", () => ({
  configFcm: () => (llaves.fcm ? {} : null),
  configApns: () => (llaves.apns ? {} : null),
}));

const push = vi.hoisted(() => vi.fn());
vi.mock("@/lib/push", () => ({ enviarPushAPersona: push }));

const evento = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/product-events", () => ({ recordProductEvent: evento }));

const correo = vi.hoisted(() => vi.fn());
vi.mock("@/lib/email/send", () => ({ sendEmail: correo, isEmailConfigured: () => true }));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ UNSUBSCRIBE_SECRET: "secreto-de-prueba" }) }));

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

import {
  runCierreCron,
  runRecordatorioDiarioCron,
  runVentanaCron,
} from "@/lib/rhythm/cron-service";

/** Costa Rica es UTC−6 todo el año. */
const enCostaRica = (dia: string, hora: number) =>
  vi.setSystemTime(new Date(`${dia}T${String(hora).padStart(2, "0")}:00:00-06:00`));

/** Las consultas de UNA persona, en orden, como "tabla" o "tabla:insert". */
const consultasDe = (persona: string) =>
  base.consultas
    .filter((c) =>
      c.some(
        ([m, a, b]) =>
          (m === "eq" && a === "user_id" && b === persona) ||
          (m === "insert" && (a as { user_id?: string }).user_id === persona),
      ),
    )
    .map((c) => `${String(c[0]![1])}${c.some(([m]) => m === "insert") ? ":insert" : ""}`);
const consultasA = (tabla: string) => base.consultas.filter((c) => c[0]![1] === tabla);
const candados = () => [...base.log].sort();
const entrega = (entregados: number) => ({ dispositivos: 1, entregados, muertos: 0 });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.invalid");
  base.consultas.length = 0;
  base.personas = [{ id: "ana", email: "ana@example.invalid" }];
  base.prefs = {};
  base.dispositivos = [];
  base.log.clear();
  base.logIlegible = false;
  base.hayPendientes = true;
  llaves.fcm = true;
  llaves.apns = false;
  push.mockResolvedValue(entrega(1));
  correo.mockResolvedValue({ ok: true });
  enCostaRica("2026-12-24", 19);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("con push_devices vacía, los crons hacen lo mismo que antes", () => {
  const SENAL = ["product_events", "transactions"];
  const CORREO = ["household_members", "notification_log:insert"];
  const CASOS = [
    {
      aviso: "ventana_presupuesto",
      correr: runVentanaCron,
      ahora: () => enCostaRica("2026-12-02", 8),
      asunto: "Ajustá tus sobres de diciembre",
      porPersona: [
        "household_members",
        "budget_month_config",
        ...SENAL,
        "user_settings",
        ...CORREO,
        "budget_items",
      ],
    },
    {
      aviso: "cierre_mes",
      correr: runCierreCron,
      ahora: () => enCostaRica("2026-12-29", 8),
      asunto: "Cerrá diciembre con todo registrado",
      porPersona: [
        ...SENAL,
        "user_settings",
        "transactions",
        "savings_goals",
        "debts",
        "budget_items",
        ...CORREO,
      ],
    },
    {
      aviso: "registro_diario",
      correr: runRecordatorioDiarioCron,
      ahora: () => enCostaRica("2026-12-24", 19),
      asunto: "¿Algún gasto de hoy para registrar?",
      porPersona: ["transactions", ...SENAL, "user_settings", ...CORREO],
    },
  ];

  it.each(CASOS)("$aviso: un correo, su candado y ni una consulta de más", async (c) => {
    c.ahora();
    base.personas.push({ id: "beto", email: "beto@example.invalid" });
    await expect(c.correr()).resolves.toEqual({
      candidates: 2,
      sent: 2,
      porPush: 0,
      skipped: 0,
      frenados: 0,
    });

    expect(consultasDe("ana")).toEqual(c.porPersona);
    expect(consultasDe("beto")).toEqual(c.porPersona);
    // Lo único nuevo es UNA lectura por corrida, no por persona.
    expect(consultasA("push_devices")).toHaveLength(1);
    expect(consultasA("notification_log").every((q) => q[1]![0] === "insert")).toBe(true);

    expect(push).not.toHaveBeenCalled();
    expect(evento).not.toHaveBeenCalled();
    expect(candados()).toEqual([`ana|email|${c.aviso}`, `beto|email|${c.aviso}`]);
    expect(correo.mock.calls.map(([m]) => [m.to, m.subject])).toEqual([
      ["ana@example.invalid", c.asunto],
      ["beto@example.invalid", c.asunto],
    ]);
  });

  it("sin correo no se leen ni las preferencias", async () => {
    base.personas = [{ id: "ana", email: null }];
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(consultasDe("ana")).toEqual(["transactions", ...SENAL]);
  });

  it("sin llaves no se pregunta por dispositivos ni se loguea nada", async () => {
    llaves.fcm = false;
    base.dispositivos = ["ana"];
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 1, porPush: 0 });
    expect(consultasA("push_devices")).toHaveLength(0);
    expect(consultasDe("ana")).toEqual(["transactions", ...SENAL, "user_settings", ...CORREO]);
    expect(log.info).not.toHaveBeenCalled();
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("si nadie llega a la etapa de envío, no se pregunta por dispositivos", async () => {
    enCostaRica("2026-12-24", 15);
    await runRecordatorioDiarioCron();
    expect(consultasA("push_devices")).toHaveLength(0);
  });

  it("si no se puede leer quién tiene teléfono, todos reciben su correo", async () => {
    base.dispositivos = "falla";
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 1, porPush: 0 });
    expect(correo).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });
});

describe("con dispositivo", () => {
  beforeEach(() => {
    base.dispositivos = ["ana", "ana"];
  });

  it("entregado: push en «vos», a la ruta móvil, y ningún correo", async () => {
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 1, porPush: 1 });
    expect(push.mock.calls).toEqual([
      [
        "ana",
        {
          tipo: "registro_diario",
          titulo: "¿Algún gasto de hoy para registrar?",
          cuerpo: expect.stringContaining("Podés dictárselo"),
          ruta: "/m/transacciones",
          venceEnSegundos: 7200,
        },
      ],
    ]);
    expect(correo).not.toHaveBeenCalled();
    expect(candados()).toEqual(["ana|push|registro_diario"]);
    expect(consultasDe("ana").filter((t) => t === "user_settings")).toHaveLength(1);
  });

  it("registra push_enviado con el día de la persona, solo si se entregó", async () => {
    await runRecordatorioDiarioCron();
    // A las 19:00 de Costa Rica en UTC ya es 25.
    expect(evento.mock.calls).toEqual([
      ["ana", "2026-12-24", { kind: "push_enviado", aviso: "registro_diario" }],
    ]);

    evento.mockClear();
    base.log.clear();
    push.mockResolvedValue(entrega(0));
    await runRecordatorioDiarioCron();
    expect(evento).not.toHaveBeenCalled();
  });

  it("push_enviado no cuenta como señal de vida: el freno no se levanta solo", async () => {
    await runRecordatorioDiarioCron();
    expect(consultasA("product_events")[0]).toContainEqual(["neq", "name", "push_enviado"]);
  });

  it.each([
    [runVentanaCron, "2026-12-02", "Ajustá tus sobres de diciembre", "/m/gastos"],
    [runCierreCron, "2026-12-29", "Cerrá diciembre con todo registrado", "/m/transacciones"],
  ])("los otros dos avisos también (%#)", async (correr, dia, titulo, ruta) => {
    enCostaRica(dia, 8);
    await expect(correr()).resolves.toMatchObject({ sent: 1, porPush: 1 });
    expect(push).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ titulo, ruta, venceEnSegundos: 13 * 3600 }),
    );
    expect(correo).not.toHaveBeenCalled();
  });

  it("cero entregas: push y después correo, con su propio candado", async () => {
    push.mockResolvedValue(entrega(0));
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 1, porPush: 0 });
    expect(push).toHaveBeenCalledTimes(1);
    expect(correo).toHaveBeenCalledTimes(1);
    expect(correo.mock.calls[0]![0].html).toContain("Podés dictárselo");
    expect(candados()).toEqual(["ana|email|registro_diario", "ana|push|registro_diario"]);
  });

  it.each([["correo apagado"], ["sin correo"]])("cero entregas y %s: nada más", async (caso) => {
    push.mockResolvedValue(entrega(0));
    if (caso === "sin correo") base.personas = [{ id: "ana", email: null }];
    else base.prefs = { email: false };
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(push).toHaveBeenCalledTimes(1);
    expect(correo).not.toHaveBeenCalled();
    expect(candados()).toEqual(["ana|push|registro_diario"]);
  });

  it("dos corridas a la vez: la que pierde el candado del push no manda nada", async () => {
    // Las dos leen la bitácora vacía antes de que cualquiera reclame; el índice único decide.
    const [a, b] = await Promise.all([runRecordatorioDiarioCron(), runRecordatorioDiarioCron()]);
    expect([a.porPush, b.porPush].sort()).toEqual([0, 1]);
    expect(consultasA("notification_log").filter((q) => q[1]![0] === "insert")).toHaveLength(2);
    expect(push).toHaveBeenCalledTimes(1);
    expect(correo).not.toHaveBeenCalled();
  });

  it("el mismo cron otra vez el mismo día: ni push ni correo", async () => {
    await runRecordatorioDiarioCron();
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(push).toHaveBeenCalledTimes(1);
    expect(correo).not.toHaveBeenCalled();
  });

  it("ya hubo push hoy por OTRO aviso: este va por correo", async () => {
    base.log.add("ana|push|cierre_mes");
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 1, porPush: 0 });
    expect(push).not.toHaveBeenCalled();
    expect(correo).toHaveBeenCalledTimes(1);
  });

  it("no se puede leer si ya hubo push: no se envía nada", async () => {
    base.logIlegible = true;
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(push).not.toHaveBeenCalled();
    expect(correo).not.toHaveBeenCalled();
  });

  it("fuera de hora: correo", async () => {
    enCostaRica("2026-12-02", 6);
    await expect(runVentanaCron()).resolves.toMatchObject({ sent: 1, porPush: 0 });
    expect(push).not.toHaveBeenCalled();
    expect(correo).toHaveBeenCalledTimes(1);
  });

  it("push apagado en sus preferencias: correo", async () => {
    base.prefs = { push: false };
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 1, porPush: 0 });
    expect(push).not.toHaveBeenCalled();
  });

  it("el teléfono de una persona no cambia el canal de otra", async () => {
    base.personas.push({ id: "beto", email: "beto@example.invalid" });
    await expect(runRecordatorioDiarioCron()).resolves.toMatchObject({ sent: 2, porPush: 1 });
    expect(candados()).toEqual(["ana|push|registro_diario", "beto|email|registro_diario"]);
  });

  it("el cierre sin pendientes no reclama ningún candado", async () => {
    enCostaRica("2026-12-29", 8);
    base.hayPendientes = false;
    await expect(runCierreCron()).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(push).not.toHaveBeenCalled();
    expect(candados()).toEqual([]);
  });
});
