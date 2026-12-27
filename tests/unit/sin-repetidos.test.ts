/**
 * Un movimiento no queda dos veces salvo que la persona lo diga. Lo que llega por el banco ya se
 * concilia al entrar; esto cubre lo que se escribe a mano, lo que se importa y lo que se manda dos veces.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  pareceRepetido,
  separarYaRegistrados,
  type Movimiento,
  type MovimientoYaRegistrado,
} from "@/lib/ingestion/reconcile";
import { sinRepetir } from "@/lib/alta-sin-repetir";

const mov = (o: Partial<Movimiento> = {}): Movimiento => ({
  id: "",
  kind: "gasto",
  amount: 5_000,
  currency: "CRC",
  occurredOn: "2026-12-26",
  merchant: null,
  ...o,
});
const ya = (o: Partial<MovimientoYaRegistrado> = {}): MovimientoYaRegistrado => ({
  ...mov({ id: "t1" }),
  categoryId: null,
  delBanco: false,
  ...o,
});

describe("pareceRepetido", () => {
  it("anotar a mano, sin comercio, lo que ya registró Apple Pay: pregunta, aunque el sobre sea otro", () => {
    const nuevo = { ...mov(), categoryId: "comida" };
    expect(
      pareceRepetido(nuevo, ya({ merchant: "SUBWAY", delBanco: true, categoryId: "salidas" })),
    ).toBe(true);
  });

  it("el banco puede fecharlo un día después", () => {
    const delBanco = ya({ occurredOn: "2026-12-27", delBanco: true });
    expect(pareceRepetido(mov(), delBanco)).toBe(true);
    expect(pareceRepetido(mov(), { ...delBanco, occurredOn: "2026-12-28" })).toBe(false);
  });

  it("el pasaje de ayer y el de hoy, a mano, son dos: no pregunta", () => {
    expect(pareceRepetido(mov(), ya({ occurredOn: "2026-12-25" }))).toBe(false);
  });

  it("dos gastos iguales el mismo día en sobres distintos son dos: no pregunta", () => {
    expect(pareceRepetido({ ...mov(), categoryId: "a" }, ya({ categoryId: "b" }))).toBe(false);
    expect(pareceRepetido({ ...mov(), categoryId: "a" }, ya({ categoryId: "a" }))).toBe(true);
  });

  it("otro monto, otra moneda, otro tipo u otro comercio no es el mismo", () => {
    expect(pareceRepetido(mov({ amount: 5_001 }), ya())).toBe(false);
    expect(pareceRepetido(mov({ currency: "USD" }), ya())).toBe(false);
    expect(pareceRepetido(mov({ kind: "ingreso" }), ya())).toBe(false);
    expect(pareceRepetido(mov({ merchant: "SUBWAY" }), ya({ merchant: "KFC" }))).toBe(false);
  });
});

describe("separarYaRegistrados · importar un archivo", () => {
  const cafe = mov({ merchant: "CAFE BRITT" });

  it("subir dos veces el mismo archivo no repite nada", () => {
    const filas = [cafe, cafe, mov({ merchant: "KFC", amount: 7_000 })];
    const registradas = filas.map((f, i) => ya({ ...f, id: `t${i}` }));
    expect(separarYaRegistrados(filas, registradas)).toEqual({ nuevas: [], repetidas: filas });
  });

  it("dos cafés iguales en el archivo son dos, y si uno ya estaba entra el otro", () => {
    expect(separarYaRegistrados([cafe, cafe], []).nuevas).toHaveLength(2);
    expect(separarYaRegistrados([cafe, cafe], [ya({ merchant: "Café Britt" })])).toEqual({
      nuevas: [cafe],
      repetidas: [cafe],
    });
  });
});

describe("sinRepetir · la respuesta de la persona es volver a guardar", () => {
  const servidor = () =>
    vi.fn(async (c: Record<string, unknown>) =>
      c.allowDuplicate ? { ok: true } : { ok: false, repetido: true as const, message: "¿?" },
    );

  it("la segunda vez, con lo mismo, va con permiso; la tercera vuelve a preguntar", async () => {
    const accion = servidor();
    const carga = { monto: 1, prueba: "a" };
    expect((await sinRepetir(accion, carga)).ok).toBe(false);
    expect((await sinRepetir(accion, carga)).ok).toBe(true);
    expect((await sinRepetir(accion, carga)).ok).toBe(false);
  });

  it("si cambia algo, se revisa de nuevo", async () => {
    const accion = servidor();
    await sinRepetir(accion, { monto: 1, prueba: "b" });
    expect((await sinRepetir(accion, { monto: 2, prueba: "b" })).ok).toBe(false);
  });

  it("un error cualquiera no da permiso", async () => {
    const accion = vi.fn(async (_c: Record<string, unknown>) => ({ ok: false, message: "red" }));
    await sinRepetir(accion, { prueba: "c" });
    await sinRepetir(accion, { prueba: "c" });
    expect(accion.mock.calls[1]![0]).toEqual({ prueba: "c" });
  });

  it("funciona pasando dos veces, con la acción de adentro rearmando la carga (FormShell)", async () => {
    const accion = servidor();
    const adentro = (v: { monto: number }) => sinRepetir(accion, { id: "x", monto: v.monto });
    expect((await sinRepetir(adentro, { monto: 9 })).ok).toBe(false);
    expect((await sinRepetir(adentro, { monto: 9 })).ok).toBe(true);
  });
});

/** Sin `sinRepetir`, un formulario mostraría la pregunta y no habría forma de contestarla. */
it("ningún formulario llama directo a una acción que pregunta por repetidos", () => {
  const ACCIONES = [
    "addTransactionAction",
    "reportPaymentAction",
    "addGoalContributionAction",
    "receivePartialIncomeAction",
    "runTemplateAction",
    "payPolicyPremiumAction",
    "contributeToHoldingAction",
    "sellHoldingAction",
    "addDividendAction",
    "addRentalIncomeAction",
  ].join("|");
  const archivos = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) =>
    f.endsWith(".tsx"),
  );
  const directos = archivos.flatMap((f) =>
    readFileSync(join("src", f), "utf8")
      .split("\n")
      .filter(
        (l) =>
          new RegExp(`(${ACCIONES})\\(`).test(l) &&
          !/^\s*(\*|\/\/|\{\/\*|\/\*\*)/.test(l) &&
          !l.includes("sinRepetir("),
      )
      .map((l) => `${f}: ${l.trim()}`),
  );
  expect(directos).toEqual([]);
});
