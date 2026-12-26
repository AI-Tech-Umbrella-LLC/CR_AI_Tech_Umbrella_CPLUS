import { describe, expect, it } from "vitest";

import { banderasDeProduccion } from "@/lib/banderas-de-produccion";

describe("banderasDeProduccion", () => {
  it("enciende la interfaz nueva de /m en el build de producción de Vercel", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "production" })).toEqual({
      NEXT_PUBLIC_M_SHELL_V2: "1",
    });
  });

  it("trata la variable vacía como no puesta", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "production", NEXT_PUBLIC_M_SHELL_V2: "" })).toEqual({
      NEXT_PUBLIC_M_SHELL_V2: "1",
    });
  });

  it("respeta un valor puesto en Vercel: «0» la deja apagada", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "production", NEXT_PUBLIC_M_SHELL_V2: "0" })).toEqual(
      {},
    );
  });

  it("en producción no enciende la dirección C", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "production" })).not.toHaveProperty(
      "NEXT_PUBLIC_DIRECCION_C",
    );
  });

  it("en una vista previa enciende la dirección C y nada más", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "preview" })).toEqual({
      NEXT_PUBLIC_DIRECCION_C: "1",
    });
  });

  it("en una vista previa respeta un valor puesto en Vercel: «0» la deja apagada", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "preview", NEXT_PUBLIC_DIRECCION_C: "0" })).toEqual(
      {},
    );
  });

  it.each([
    ["desarrollo de Vercel", { VERCEL_ENV: "development" }],
    ["CI y local (sin VERCEL_ENV)", {}],
  ])("no cambia nada en %s", (_nombre, env) => {
    expect(banderasDeProduccion(env)).toEqual({});
  });

  it("no toca la web de escritorio", () => {
    expect(banderasDeProduccion({ VERCEL_ENV: "production" })).not.toHaveProperty(
      "NEXT_PUBLIC_WEB_V2",
    );
  });
});
