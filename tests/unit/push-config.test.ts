/**
 * Llaves de push: en local, en CI y en los previews no existen, y una mal cargada no puede tumbar
 * nada. Todo da null sin lanzar y sin escribir un valor en el log.
 */
import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
const roto = vi.hoisted(() => ({ si: false }));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => {
    if (roto.si) throw new Error("[env] inválidas");
    return env;
  },
}));

import { configApns, configFcm, hayVariablesApns, hayVariablesFcm } from "@/lib/push/config";

const pem = (k: KeyObject) => k.export({ type: "pkcs8", format: "pem" }).toString();
const b64 = (s: string) => Buffer.from(s).toString("base64");
const RSA = pem(generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey);
const P256 = pem(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey);
const P384 = pem(generateKeyPairSync("ec", { namedCurve: "P-384" }).privateKey);

const cuenta = {
  client_email: "cuenta@example.invalid",
  private_key: RSA,
  project_id: "proyecto-prueba",
};

const consola = (["log", "warn", "error"] as const).map((m) => vi.spyOn(console, m));

beforeEach(() => {
  for (const k of Object.keys(env)) delete env[k];
  roto.si = false;
  consola.forEach((s) => s.mockClear());
});
afterEach(() => {
  consola.forEach((s) => expect(s).not.toHaveBeenCalled());
});

describe("configFcm", () => {
  it("cuenta completa: lee los tres campos, aunque el base64 venga en varias líneas", () => {
    env.FCM_SERVICE_ACCOUNT_BASE64 = b64(JSON.stringify(cuenta)).replace(/(.{76})/g, "$1\n");
    expect(configFcm()).toMatchObject({
      clientEmail: "cuenta@example.invalid",
      projectId: "proyecto-prueba",
    });
  });

  it("variable ausente → null", () => {
    expect(configFcm()).toBeNull();
    expect(hayVariablesFcm()).toBe(false);
  });

  it.each([
    ["base64 roto", "%%%no-es-base64%%%"],
    ["el JSON pegado sin codificar", JSON.stringify(cuenta)],
    ["base64 de algo que no es JSON", b64("hola")],
    ["base64 de null", b64("null")],
    ["sin client_email", b64(JSON.stringify({ ...cuenta, client_email: undefined }))],
    ["sin private_key", b64(JSON.stringify({ ...cuenta, private_key: undefined }))],
    ["sin project_id", b64(JSON.stringify({ ...cuenta, project_id: "" }))],
    ["llave ilegible", b64(JSON.stringify({ ...cuenta, private_key: "no es un PEM" }))],
    ["llave que no es RSA", b64(JSON.stringify({ ...cuenta, private_key: P256 }))],
  ])("%s → null, pero la variable está", (_caso, valor) => {
    env.FCM_SERVICE_ACCOUNT_BASE64 = valor;
    expect(configFcm()).toBeNull();
    expect(hayVariablesFcm()).toBe(true);
  });
});

describe("configApns", () => {
  const completa = () =>
    Object.assign(env, {
      APNS_KEY_P8_BASE64: b64(P256),
      APNS_KEY_ID: "KEYPRUEBA1",
      APNS_TEAM_ID: "TEAMPRUEBA",
      APPLE_TEAM_ID: "OTROTEAM01",
    });

  it("completa: APNS_TEAM_ID gana", () => {
    completa();
    expect(configApns()).toMatchObject({ teamId: "TEAMPRUEBA", keyId: "KEYPRUEBA1" });
  });

  it("sin APNS_TEAM_ID usa APPLE_TEAM_ID", () => {
    completa();
    delete env.APNS_TEAM_ID;
    expect(configApns()?.teamId).toBe("OTROTEAM01");
    expect(hayVariablesApns()).toBe(true);
  });

  it.each([["APNS_KEY_P8_BASE64"], ["APNS_KEY_ID"], ["APNS_TEAM_ID", "APPLE_TEAM_ID"]])(
    "sin %s → null",
    (...claves) => {
      completa();
      claves.forEach((k) => delete env[k]);
      expect(configApns()).toBeNull();
      expect(hayVariablesApns()).toBe(false);
    },
  );

  it.each([
    ["base64 roto", "%%%no-es-base64%%%"],
    ["el .p8 pegado sin codificar", P256],
    [".p8 que no es una llave", b64("no es un PEM")],
    ["llave RSA", b64(RSA)],
    ["otra curva", b64(P384)],
  ])("%s → null, pero las variables están", (_caso, valor) => {
    completa();
    env.APNS_KEY_P8_BASE64 = valor;
    expect(configApns()).toBeNull();
    expect(hayVariablesApns()).toBe(true);
  });
});

it("si getServerEnv lanza, tampoco lanza la config", () => {
  roto.si = true;
  expect(configFcm()).toBeNull();
  expect(configApns()).toBeNull();
  expect(hayVariablesFcm()).toBe(false);
  expect(hayVariablesApns()).toBe(false);
});
