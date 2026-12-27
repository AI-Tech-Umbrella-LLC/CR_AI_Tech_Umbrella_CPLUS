/**
 * Lo que sale hacia FCM y APNs: forma exacta del mensaje y JWT que verifican. Sin red; las llaves se
 * generan acá.
 */
import { generateKeyPairSync, verify, type KeyObject } from "node:crypto";
import { describe, it, expect, vi } from "vitest";
import { armarPedidoApns, enviarApns, firmarJwtApns } from "@/lib/push/apns";
import { armarMensajeFcm, enviarFcm, firmarJwtFcm } from "@/lib/push/fcm";
import type { MensajePush } from "@/lib/push/mensaje";

const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const p256 = generateKeyPairSync("ec", { namedCurve: "P-256" });
const cfgFcm = {
  projectId: "proyecto-prueba",
  clientEmail: "cuenta@example.invalid",
  llave: rsa.privateKey,
};
const cfgApns = { teamId: "TEAMPRUEBA", keyId: "KEYPRUEBA1", llave: p256.privateKey };

const TOKEN = "ab".repeat(32);
const AHORA = 1_800_000_000;
const mensaje: MensajePush = {
  tipo: "registro_diario",
  titulo: "Título",
  cuerpo: "Cuerpo",
  ruta: "/m/gastos?nuevo=1",
  venceEnSegundos: 3600,
};

function abrirJwt(jwt: string, publica: KeyObject) {
  const [c, p, f] = jwt.split(".") as [string, string, string];
  const leer = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString("utf8")) as unknown;
  const llave =
    publica.asymmetricKeyType === "ec"
      ? { key: publica, dsaEncoding: "ieee-p1363" as const }
      : publica;
  return {
    cabecera: leer(c),
    cuerpo: leer(p),
    valida: verify("sha256", Buffer.from(`${c}.${p}`), llave, Buffer.from(f, "base64url")),
  };
}

describe("mensaje de FCM", () => {
  const esperado = {
    message: {
      token: TOKEN,
      notification: { title: "Título", body: "Cuerpo" },
      data: { tipo: "registro_diario", ruta: "/m/gastos?nuevo=1" },
      android: {
        ttl: "3600s",
        collapse_key: "registro_diario",
        notification: { channel_id: "ritmo" },
      },
    },
  };

  it("forma exacta", () => {
    expect(armarMensajeFcm(TOKEN, mensaje)).toStrictEqual(esperado);
  });

  it("validate_only va solo cuando se pide", () => {
    expect(armarMensajeFcm(TOKEN, mensaje, true)).toStrictEqual({
      validate_only: true,
      ...esperado,
    });
  });
});

describe("pedido de APNs", () => {
  it("forma exacta", () => {
    expect(armarPedidoApns(TOKEN, "jwt.de.prueba", mensaje, AHORA)).toStrictEqual({
      headers: {
        ":method": "POST",
        ":path": `/3/device/${TOKEN}`,
        authorization: "bearer jwt.de.prueba",
        "apns-topic": "com.compoundascend.cartera",
        "apns-push-type": "alert",
        "apns-priority": "10",
        "apns-expiration": String(AHORA + 3600),
        "apns-collapse-id": "registro_diario",
      },
      body: {
        aps: { alert: { title: "Título", body: "Cuerpo" }, sound: "default" },
        tipo: "registro_diario",
        ruta: "/m/gastos?nuevo=1",
      },
    });
  });
});

describe("qué aviso reemplaza a cuál", () => {
  it("con `reemplaza`, esa es la clave en los dos proveedores", () => {
    const uno = { ...mensaje, reemplaza: "a".repeat(64) };
    expect(armarMensajeFcm(TOKEN, uno)?.message.android.collapse_key).toBe(uno.reemplaza);
    // APNs rechaza el aviso si la clave pasa de 64 bytes.
    expect(armarPedidoApns(TOKEN, "jwt", uno, AHORA)?.headers["apns-collapse-id"]).toBe(
      uno.reemplaza,
    );
  });
});

describe("sin sonido", () => {
  it("en iPhone queda en la lista sin sonar, y nunca se salta el modo de concentración", () => {
    const aps = (sinSonido?: boolean) =>
      armarPedidoApns(TOKEN, "jwt", { ...mensaje, sinSonido }, AHORA)?.body.aps;
    expect(aps(true)).toStrictEqual({
      alert: { title: "Título", body: "Cuerpo" },
      "interruption-level": "passive",
    });
    expect(aps()).toStrictEqual({ alert: { title: "Título", body: "Cuerpo" }, sound: "default" });
  });

  it("en Android el mensaje es el mismo: el sonido lo decide el canal", () => {
    expect(armarMensajeFcm(TOKEN, { ...mensaje, sinSonido: true })).toStrictEqual(
      armarMensajeFcm(TOKEN, mensaje),
    );
  });
});

describe("ruta inválida", () => {
  it.each(["", "m/gastos", "https://example.invalid/x", "//example.invalid", "/\\example.invalid"])(
    "%j no se envía por ningún proveedor",
    async (ruta) => {
      const malo = { ...mensaje, ruta };
      const noEnviado = [{ clase: "config", status: null, motivo: "ruta_invalida" }];
      const fetchImpl = vi.fn();
      const conectar = vi.fn();

      expect(armarMensajeFcm(TOKEN, malo)).toBeNull();
      expect(armarPedidoApns(TOKEN, "jwt", malo, AHORA)).toBeNull();
      await expect(enviarFcm(cfgFcm, [TOKEN], malo, { fetchImpl })).resolves.toEqual(noEnviado);
      await expect(enviarApns(cfgApns, [TOKEN], malo, { conectar })).resolves.toEqual(noEnviado);
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(conectar).not.toHaveBeenCalled();
    },
  );
});

describe("JWT", () => {
  it("FCM: RS256, verifica con la pública y trae los campos de Google", () => {
    const jwt = abrirJwt(firmarJwtFcm(cfgFcm, AHORA), rsa.publicKey);
    expect(jwt.valida).toBe(true);
    expect(jwt.cabecera).toStrictEqual({ alg: "RS256", typ: "JWT" });
    expect(jwt.cuerpo).toStrictEqual({
      iss: "cuenta@example.invalid",
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: AHORA,
      exp: AHORA + 3600,
    });
  });

  it("APNs: ES256 en r||s, verifica con la pública y trae solo iss e iat", () => {
    const crudo = firmarJwtApns(cfgApns, AHORA);
    const jwt = abrirJwt(crudo, p256.publicKey);
    expect(jwt.valida).toBe(true);
    expect(Buffer.from(crudo.split(".")[2]!, "base64url")).toHaveLength(64);
    expect(jwt.cabecera).toStrictEqual({ alg: "ES256", kid: "KEYPRUEBA1" });
    expect(jwt.cuerpo).toStrictEqual({ iss: "TEAMPRUEBA", iat: AHORA });
  });
});
