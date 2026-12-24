/**
 * Qué se hace con cada respuesta del proveedor. Lo que está en juego es `token_muerto`, que BORRA el
 * dispositivo: una respuesta mal clasificada ahí deja a la persona sin avisos.
 */
import { describe, it, expect } from "vitest";
import { clasificarApns } from "@/lib/push/apns";
import { clasificarFcm, motivoFcm } from "@/lib/push/fcm";

describe("clasificarFcm", () => {
  it("INVALID_ARGUMENT es config y NO borra el token: el mensaje puede ser lo mal armado", () => {
    expect(clasificarFcm(400, "INVALID_ARGUMENT")).toBe("config");
  });

  it.each([
    [200, null, "entregado"],
    [404, "UNREGISTERED", "token_muerto"],
    [429, "QUOTA_EXCEEDED", "reintentable"],
    [500, "INTERNAL", "reintentable"],
    [502, null, "reintentable"],
    [503, "UNAVAILABLE", "reintentable"],
    [504, null, "reintentable"],
    // Un 404 sin UNREGISTERED es el proyecto mal escrito, no el teléfono.
    [404, "NOT_FOUND", "config"],
    [404, null, "config"],
    [400, null, "config"],
    [401, "UNAUTHENTICATED", "config"],
    [401, "THIRD_PARTY_AUTH_ERROR", "config"],
    [403, "SENDER_ID_MISMATCH", "config"],
    [403, "PERMISSION_DENIED", "config"],
  ] as const)("%s %s → %s", (status, motivo, clase) => {
    expect(clasificarFcm(status, motivo)).toBe(clase);
  });
});

describe("motivoFcm", () => {
  it("prefiere el código de FCM al genérico de Google", () => {
    expect(
      motivoFcm({
        error: { code: 404, status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] },
      }),
    ).toBe("UNREGISTERED");
  });

  it("sin detalle usa el status, y nunca deja pasar un texto libre", () => {
    expect(motivoFcm({ error: { status: "INVALID_ARGUMENT", details: [{}] } })).toBe(
      "INVALID_ARGUMENT",
    );
    expect(motivoFcm({ error: { status: "el token abc no sirve" } })).toBeNull();
    expect(motivoFcm(null)).toBeNull();
  });
});

describe("clasificarApns", () => {
  it.each([
    [200, null, "entregado"],
    [410, "Unregistered", "token_muerto"],
    [410, "ExpiredToken", "token_muerto"],
    [410, null, "token_muerto"],
    [400, "BadDeviceToken", "token_muerto"],
    [400, "DeviceTokenNotForTopic", "token_muerto"],
    [429, "TooManyRequests", "reintentable"],
    [429, "TooManyProviderTokenUpdates", "reintentable"],
    [500, "InternalServerError", "reintentable"],
    [503, "ServiceUnavailable", "reintentable"],
    [400, "BadTopic", "config"],
    [400, "PayloadEmpty", "config"],
    [400, null, "config"],
    [403, "ExpiredProviderToken", "config"],
    [403, "InvalidProviderToken", "config"],
    // El motivo solo cuenta con su status: un 403 nunca borra.
    [403, "BadDeviceToken", "config"],
    [404, "BadPath", "config"],
    [413, "PayloadTooLarge", "config"],
  ] as const)("%s %s → %s", (status, motivo, clase) => {
    expect(clasificarApns(status, motivo)).toBe(clase);
  });
});
