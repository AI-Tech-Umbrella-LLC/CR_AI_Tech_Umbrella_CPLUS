/**
 * Control de información sensible (scripts/calidad/revisar-secretos.mjs).
 *
 * Los secretos de prueba se ARMAN en tiempo de ejecución (concatenando) para que este
 * archivo no lleve ninguno literal: ni la push protection de GitHub ni el propio control lo
 * tienen que tomar por real.
 */
import { describe, expect, it } from "vitest";

import { archivoProhibido, revisarLineaSecretos } from "../../scripts/calidad/revisar-secretos.mjs";

const r = (linea: string) =>
  revisarLineaSecretos(linea).map((h: { nivel: string; regla: string }) => `${h.nivel}:${h.regla}`);
const x = (n: number, c = "A1b2") => c.repeat(Math.ceil(n / c.length)).slice(0, n);
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (rol: string) => ["ey" + b64({ alg: "HS256" }).slice(2), b64({ role: rol, iss: "supabase" }), x(43)].join(".");

describe("bloquea secretos", () => {
  it.each([
    ["stripe", `const k = "${"sk_" + "live_" + x(24)}";`],
    ["stripe-webhook", `${"whsec" + "_" + x(32)}`],
    ["aws", `${"AK" + "IA" + "ABCDEFGHIJKLMNOP"}`],
    ["llave-privada", `${"-----BEGIN " + "PRIVATE KEY-----"}`],
    ["github", `${"gh" + "p_" + x(36)}`],
    ["anthropic", `${"sk-" + "ant-" + x(40)}`],
  ])("%s", (regla, linea) => {
    expect(r(linea)).toContain(`BLOQUEA:secreto-${regla}`);
  });
  it("un valor asignado a una variable secreta", () => {
    expect(r(`SUPABASE_SERVICE_ROLE_KEY=${x(40)}`)).toContain("BLOQUEA:secreto-asignado");
  });
  it("un JWT con rol service_role bloquea; uno anon solo avisa", () => {
    expect(r(`key: "${jwt("service_role")}"`)).toContain("BLOQUEA:secreto-jwt");
    expect(r(`key: "${jwt("anon")}"`)).toEqual(["AVISO:jwt"]);
  });
  it("los secretos no tienen excepción, ni con el marcador", () => {
    expect(r(`${"sk_" + "live_" + x(24)} // qa-permitir-dato: es de prueba`)).toContain("BLOQUEA:secreto-stripe");
  });
});

describe("bloquea datos personales", () => {
  it.each([
    ["dato-correo", `contacto: ${"maria.perez" + "@" + "gmail.com"}`],
    ["dato-telefono", `Tel. ${"+506" + " 8888-1234"}`],
    ["dato-cedula", `cédula ${"1-1234" + "-5678"}`],
    ["dato-tarjeta", `${"4111 1111" + " 1111 1111"}`],
    ["dato-iban", `${"CR05" + " 0152 0200 1026 2840 66"}`],
  ])("%s", (regla, linea) => {
    expect(r(linea)).toContain(`BLOQUEA:${regla}`);
  });
  it("un dato sintético pasa con el marcador visible", () => {
    expect(r(`${"maria" + "@" + "gmail.com"} // qa-permitir-dato: correo inventado para la prueba`)).toEqual([]);
  });
});

describe("no marca lo legítimo", () => {
  it.each([
    "SUPABASE_SERVICE_ROLE_KEY=tu_llave_de_servicio_aqui",
    "SUPABASE_SERVICE_ROLE_KEY=process.env.SUPABASE_SERVICE_ROLE_KEY",
    "const key = process.env.STRIPE_SECRET_KEY;",
    `soporte: ${"support" + "@" + "aitechumbrella.com"}`,
    `usuario: ${"e2e" + "@" + "ci.local"}`,
    `de prueba: ${"ana" + "@" + "example.com"}`,
    "4242 4242 4242 4242",
    "Monto ₡1.250.000,50 el 2026-12-25",
    "Referencia 20261225123456",
  ])("%s", (linea) => {
    expect(r(linea).filter((h) => h.startsWith("BLOQUEA"))).toEqual([]);
  });
});

describe("archivos que no se versionan", () => {
  it.each([".env", ".env.local", "config/.env.production", "AuthKey_ABC.p8", "certs/app.pem", "firma.p12", "keystore.properties", "google-services.json", "service-account-prod.json"])(
    "%s",
    (a) => {
      expect(archivoProhibido(a)).not.toBeNull();
    },
  );
  it.each([".env.example", "mobile-shell/android/keystore.properties.example", "src/lib/env.ts", "docs/llaves.md"])("%s pasa", (a) => {
    expect(archivoProhibido(a)).toBeNull();
  });
});
