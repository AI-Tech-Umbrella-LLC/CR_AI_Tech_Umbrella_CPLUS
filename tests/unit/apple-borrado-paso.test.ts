/**
 * El paso de Apple en el cliente antes de borrar la cuenta (TN3194): cuándo se pide la hoja,
 * y que cancelarla cancela el borrado.
 */
import { describe, it, expect, vi } from "vitest";
import { pasoAppleAntesDeBorrar } from "@/lib/capacitor/apple-borrado";
import type { CodigoAppleResult } from "@/lib/capacitor/apple-native";

const pedir = (r: CodigoAppleResult) => vi.fn(async () => r);

describe("pasoAppleAntesDeBorrar", () => {
  it("Apple + iOS: pide la hoja y manda el código", async () => {
    const p = pedir({ ok: true, code: "abc" });
    expect(
      await pasoAppleAntesDeBorrar({ apple: true, plataforma: "ios", pedirCodigo: p }),
    ).toEqual({
      seguir: true,
      code: "abc",
    });
    expect(p).toHaveBeenCalledTimes(1);
  });

  it("Apple + iOS, la persona cancela la hoja → NO se borra", async () => {
    const p = pedir({ ok: false, cancelled: true });
    expect(
      await pasoAppleAntesDeBorrar({ apple: true, plataforma: "ios", pedirCodigo: p }),
    ).toEqual({
      seguir: false,
    });
  });

  it("Apple + iOS, la hoja falla por otra cosa → se borra sin código (el servidor lo registra)", async () => {
    const p = pedir({ ok: false, cancelled: false });
    expect(
      await pasoAppleAntesDeBorrar({ apple: true, plataforma: "ios", pedirCodigo: p }),
    ).toEqual({
      seguir: true,
    });
  });

  it.each(["web", "android"] as const)(
    "Apple en %s: no hay hoja, se borra igual",
    async (plataforma) => {
      const p = pedir({ ok: true, code: "no-debería" });
      expect(await pasoAppleAntesDeBorrar({ apple: true, plataforma, pedirCodigo: p })).toEqual({
        seguir: true,
      });
      expect(p).not.toHaveBeenCalled();
    },
  );

  it("cuenta sin Apple en iOS: no hay hoja", async () => {
    const p = pedir({ ok: true, code: "x" });
    expect(
      await pasoAppleAntesDeBorrar({ apple: false, plataforma: "ios", pedirCodigo: p }),
    ).toEqual({
      seguir: true,
    });
    expect(p).not.toHaveBeenCalled();
  });
});
