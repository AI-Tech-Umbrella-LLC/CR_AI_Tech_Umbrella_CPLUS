/**
 * El camino completo sin salir a la red: FCM contra un fetch falso, APNs contra un servidor HTTP/2
 * local, y `enviarPushAPersona` contra una base falsa. Las garantías: nadie lanza, la sesión HTTP/2
 * se cierra siempre, se borran SOLO los token_muerto y el token nunca llega al log.
 */
import { generateKeyPairSync } from "node:crypto";
import { connect, createServer, type ClientHttp2Session, type Http2Server } from "node:http2";
import type { AddressInfo } from "node:net";
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";

const pkcs8 = { type: "pkcs8", format: "pem" } as const;
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const p256 = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
const cfgFcm = { projectId: "proyecto-prueba", clientEmail: "c@example.invalid", llave: rsa };
const cfgApns = { teamId: "TEAMPRUEBA", keyId: "KEYPRUEBA1", llave: p256 };

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock("@/lib/env", () => ({ getServerEnv: () => env }));

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: log }));

// Base falsa: registra cada consulta como [método, ...argumentos] y responde lo que diga `responder`.
type Paso = [string, ...unknown[]];
const db = vi.hoisted(() => ({
  consultas: [] as [string, ...unknown[]][][],
  responder: (_pasos: [string, ...unknown[]][]): { data?: unknown; error: unknown } => ({
    error: null,
  }),
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (tabla: string) => {
      const pasos: Paso[] = [["from", tabla]];
      db.consultas.push(pasos);
      const q: unknown = new Proxy(
        {},
        {
          get: (_t, metodo: string) =>
            metodo === "then"
              ? (ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) =>
                  Promise.resolve({ data: null, ...db.responder(pasos) }).then(ok, mal)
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

import { enviarApns, olvidarJwtApns } from "@/lib/push/apns";
import { olvidarDispositivo, registrarDispositivo } from "@/lib/push/devices";
import { enviarFcm, olvidarAccesoFcm } from "@/lib/push/fcm";
import { enviarPushAPersona, type MensajePush } from "@/lib/push";

const mensaje: MensajePush = {
  tipo: "cierre_mes",
  titulo: "T",
  cuerpo: "C",
  ruta: "/m/gastos",
  venceEnSegundos: 60,
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const acceso = () => json(200, { access_token: "acceso-de-prueba", expires_in: 3600 });
const errorFcm = (status: number, errorCode: string) =>
  json(status, { error: { status: "X", details: [{ errorCode }] } });

/** fetch falso: el canje siempre sale bien; los envíos responden según el token del dispositivo. */
function fetchFcm(porToken: Record<string, () => Response>) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("oauth2")) return acceso();
    const { message } = JSON.parse(String(init?.body)) as { message: { token: string } };
    return porToken[message.token]!();
  });
}

let servidor: Http2Server;
let origen: string;
const autorizaciones: (string | undefined)[] = [];
/** Respuesta por token; los que no están no contestan nunca. */
const RESPUESTAS: Record<string, [number, string?]> = {
  vivo: [200],
  muerto: [410, "Unregistered"],
  caido: [503, "ServiceUnavailable"],
  vencido: [403, "ExpiredProviderToken"],
};
beforeAll(async () => {
  servidor = createServer();
  servidor.on("stream", (stream, h) => {
    autorizaciones.push(h.authorization);
    stream.on("error", () => {});
    const r = RESPUESTAS[String(h[":path"]).replace("/3/device/", "")];
    if (!r) return;
    stream.respond({ ":status": r[0] });
    stream.end(r[1] ? JSON.stringify({ reason: r[1] }) : undefined);
  });
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  origen = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => servidor.close(() => ok())));

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  for (const k of Object.keys(env)) delete env[k];
  db.consultas.length = 0;
  db.responder = () => ({ error: null });
  autorizaciones.length = 0;
  olvidarAccesoFcm();
  olvidarJwtApns();
});

describe("enviarFcm", () => {
  it("un resultado por token, en orden, y un solo canje entre tandas", async () => {
    const fetchImpl = fetchFcm({
      a: () => json(200, { name: "x" }),
      b: () => errorFcm(404, "UNREGISTERED"),
      c: () => {
        throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
      },
    });
    await expect(enviarFcm(cfgFcm, ["a", "b", "c"], mensaje, { fetchImpl })).resolves.toEqual([
      { clase: "entregado", status: 200, motivo: null },
      { clase: "token_muerto", status: 404, motivo: "UNREGISTERED" },
      { clase: "reintentable", status: null, motivo: "ECONNRESET" },
    ]);
    await enviarFcm(cfgFcm, ["a"], mensaje, { fetchImpl });
    const canjes = fetchImpl.mock.calls.filter(([u]) => String(u).includes("oauth2"));
    expect(canjes).toHaveLength(1);
  });

  it("el acceso se renueva un minuto antes de vencer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const fetchImpl = fetchFcm({ a: () => json(200, {}) });
      const canjes = () =>
        fetchImpl.mock.calls.filter(([u]) => String(u).includes("oauth2")).length;
      const t0 = Date.now();
      await enviarFcm(cfgFcm, ["a"], mensaje, { fetchImpl });
      vi.setSystemTime(t0 + 3539_000);
      await enviarFcm(cfgFcm, ["a"], mensaje, { fetchImpl });
      expect(canjes()).toBe(1);
      vi.setSystemTime(t0 + 3540_000);
      await enviarFcm(cfgFcm, ["a"], mensaje, { fetchImpl });
      expect(canjes()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [() => json(400, { error: "invalid_grant" }), "config", 400, "oauth_invalid_grant"],
    [() => json(503, {}), "reintentable", 503, "oauth_error"],
    [() => json(200, {}), "config", 200, "oauth_sin_token"],
  ] as const)("si el canje falla no se envía nada (%#)", async (canje, clase, status, motivo) => {
    const fetchImpl = vi.fn(async () => canje());
    await expect(enviarFcm(cfgFcm, ["a"], mensaje, { fetchImpl })).resolves.toEqual([
      { clase, status, motivo },
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("enviarApns contra un servidor HTTP/2 local", () => {
  let sesion: ClientHttp2Session;
  const conectar = (a = origen) => {
    return () => (sesion = connect(a));
  };

  it("un resultado por token y la sesión queda cerrada", async () => {
    await expect(
      enviarApns(cfgApns, ["vivo", "muerto", "caido"], mensaje, { conectar: conectar() }),
    ).resolves.toEqual([
      { clase: "entregado", status: 200, motivo: null },
      { clase: "token_muerto", status: 410, motivo: "Unregistered" },
      { clase: "reintentable", status: 503, motivo: "ServiceUnavailable" },
    ]);
    expect(sesion.destroyed).toBe(true);
  });

  it("uno que no contesta vence por tiempo sin afectar a los demás", async () => {
    await expect(
      enviarApns(cfgApns, ["mudo", "vivo"], mensaje, { conectar: conectar(), timeoutMs: 200 }),
    ).resolves.toEqual([
      { clase: "reintentable", status: null, motivo: "timeout" },
      { clase: "entregado", status: 200, motivo: null },
    ]);
    expect(sesion.destroyed).toBe(true);
  });

  it("sin conexión: reintentable, sin lanzar", async () => {
    const [r] = await enviarApns(cfgApns, ["vivo"], mensaje, {
      conectar: conectar("http://127.0.0.1:1"),
    });
    expect(r).toMatchObject({ clase: "reintentable", status: null });
    expect(sesion.destroyed).toBe(true);
  });

  it("reusa el JWT 50 minutos, y ExpiredProviderToken lo descarta", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const enviar = (t: string) => enviarApns(cfgApns, [t], mensaje, { conectar: conectar() });
      const t0 = Date.now();
      await enviar("vivo");
      vi.setSystemTime(t0 + 49 * 60_000);
      await enviar("vivo");
      expect(autorizaciones[1]).toBe(autorizaciones[0]);
      vi.setSystemTime(t0 + 51 * 60_000);
      await enviar("vencido");
      expect(autorizaciones[2]).not.toBe(autorizaciones[0]);
      await enviar("vivo");
      expect(autorizaciones[3]).not.toBe(autorizaciones[2]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("dispositivos", () => {
  it("registrar: upsert por token y borra lo que pasa de 10", async () => {
    db.responder = (pasos) =>
      pasos.some(([m]) => m === "select")
        ? { data: Array.from({ length: 12 }, (_, i) => ({ id: 100 - i })), error: null }
        : { error: null };
    await registrarDispositivo("persona-1", "ios", "ab".repeat(32));
    const [alta, lista, baja] = db.consultas;
    expect(alta).toContainEqual([
      "upsert",
      {
        user_id: "persona-1",
        platform: "ios",
        token: "ab".repeat(32),
        last_seen_at: expect.any(String),
      },
      { onConflict: "token" },
    ]);
    expect(lista).toContainEqual(["eq", "user_id", "persona-1"]);
    expect(lista).toContainEqual(["order", "last_seen_at", { ascending: false }]);
    expect(baja).toEqual([["from", "push_devices"], ["delete"], ["in", "id", [90, 89]]]);
  });

  it("olvidar filtra por persona Y token", async () => {
    await olvidarDispositivo("persona-1", "tok");
    expect(db.consultas[0]).toEqual([
      ["from", "push_devices"],
      ["delete"],
      ["eq", "user_id", "persona-1"],
      ["eq", "token", "tok"],
    ]);
  });
});

describe("enviarPushAPersona", () => {
  const conFcm = () => {
    env.FCM_SERVICE_ACCOUNT_BASE64 = Buffer.from(
      JSON.stringify({
        client_email: "c@example.invalid",
        private_key: rsa.export(pkcs8),
        project_id: "proyecto-prueba",
      }),
    ).toString("base64");
  };
  const dispositivos = (...ds: [number, string, string][]) => {
    db.responder = (pasos) =>
      pasos.some(([m]) => m === "select")
        ? { data: ds.map(([id, platform, token]) => ({ id, platform, token })), error: null }
        : { error: null };
  };
  const borrados = () =>
    db.consultas.filter((c) => c.some(([m]) => m === "delete")).map((c) => c.at(-1));

  it("cuenta, borra solo los muertos y saltea la plataforma sin llaves con UN log", async () => {
    conFcm();
    dispositivos(
      [1, "android", "tok-vivo"],
      [2, "android", "tok-muerto"],
      [3, "android", "tok-raro"],
      [4, "ios", "tok-ios-1"],
      [5, "ios", "tok-ios-2"],
    );
    vi.stubGlobal(
      "fetch",
      fetchFcm({
        "tok-vivo": () => json(200, {}),
        "tok-muerto": () => errorFcm(404, "UNREGISTERED"),
        "tok-raro": () => errorFcm(400, "INVALID_ARGUMENT"),
      }),
    );
    await expect(enviarPushAPersona("persona-1", mensaje)).resolves.toEqual({
      dispositivos: 5,
      entregados: 1,
      muertos: 1,
    });
    expect(borrados()).toEqual([["in", "id", [2]]]);
    expect(log.info.mock.calls.filter(([m]) => m === "push_sin_config")).toEqual([
      ["push_sin_config", { plataformas: ["ios"] }],
    ]);
    expect(JSON.stringify([log.info.mock.calls, log.warn.mock.calls])).not.toContain("tok-");
  });

  it("sin dispositivos no pide llaves ni loguea", async () => {
    dispositivos();
    await expect(enviarPushAPersona("persona-1", mensaje)).resolves.toEqual({
      dispositivos: 0,
      entregados: 0,
      muertos: 0,
    });
    expect(log.info).not.toHaveBeenCalled();
  });

  it("la base falla: ceros, sin lanzar, y el log no cita la fila", async () => {
    db.responder = () => ({ error: { code: "57014", message: "fila tok-secreto" } });
    await expect(enviarPushAPersona("persona-1", mensaje)).resolves.toEqual({
      dispositivos: 0,
      entregados: 0,
      muertos: 0,
    });
    expect(JSON.stringify(log.warn.mock.calls)).toContain("57014");
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain("tok-");
  });
});
