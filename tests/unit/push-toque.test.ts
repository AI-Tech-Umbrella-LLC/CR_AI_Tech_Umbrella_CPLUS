/**
 * Tocar un aviso push (`lib/push-toque`): solo se navega a una pantalla de la app. La ruta llega
 * desde afuera (FCM o APNs) y se trata como desconocida.
 */
import { describe, expect, it } from "vitest";

import { rutaDelToque, tipoDelToque } from "../../src/app/(mobile)/m/lib/push-toque";

const toque = (ruta: unknown) => ({ actionId: "tap", notification: { data: { ruta } } });

describe("adónde lleva tocar un aviso", () => {
  it.each(["/m", "/m/transacciones", "/m/transacciones?dia=hoy"])("%s navega", (ruta) => {
    expect(rutaDelToque(toque(ruta))).toBe(ruta);
  });

  it.each([
    ["un enlace afuera", "https://evil.example/m/x"],
    ["protocol-relative", "//evil.example/m"],
    ["contrabarra", "/\\evil.example"],
    ["una ruta de la web", "/dashboard"],
    ["algo que solo empieza con /m", "/mi-rich-life"],
    ["vacía", ""],
    ["no es texto", 42],
  ])("%s no navega", (_, ruta) => {
    expect(rutaDelToque(toque(ruta))).toBeNull();
  });

  it("sin ruta, o sin datos, no navega", () => {
    expect(rutaDelToque({ actionId: "tap", notification: {} })).toBeNull();
    expect(rutaDelToque({ actionId: "tap", notification: { data: null } })).toBeNull();
    expect(rutaDelToque(null)).toBeNull();
    expect(rutaDelToque(undefined)).toBeNull();
  });
});

describe("qué aviso se tocó", () => {
  it("el tipo que viene en los datos", () => {
    expect(tipoDelToque({ notification: { data: { tipo: "cierre_mes" } } })).toBe("cierre_mes");
  });

  it.each([{ tipo: "" }, { tipo: 42 }, {}, null, undefined])("%j: ninguno", (data) => {
    expect(tipoDelToque({ actionId: "tap", notification: { data } })).toBeNull();
  });

  it("sin acción no hay tipo", () => {
    expect(tipoDelToque(null)).toBeNull();
    expect(tipoDelToque(undefined)).toBeNull();
  });
});
