/**
 * Día de pago (`@/lib/dia-de-pago/registro`): guardar varios aportes con una acción que guarda de a
 * uno. Lo que hay que demostrar: que reintentar nunca repite un aporte, tampoco el que se guardó sin
 * que llegara la respuesta.
 */
import { describe, expect, it, vi } from "vitest";

import { registrarAportes, renglonesNuevos } from "@/lib/dia-de-pago/registro";
import type { AporteARegistrar, AporteHecho } from "@/lib/dia-de-pago/reparto";

const aporte = (id: string, monto: number, previos: string[] = []): AporteARegistrar => ({
  id,
  nombre: id,
  monto,
  moneda: "CRC",
  previos,
});

/** Un servidor de mentira: guarda aportes y puede fallar antes o después de guardar. */
function servidor(previos: Record<string, AporteHecho[]> = {}) {
  const guardados = new Map(Object.entries(previos).map(([k, v]) => [k, [...v]]));
  let serie = 0;
  const falla: Record<string, "rechaza" | "corta_antes" | "corta_despues"> = {};
  const aportar = vi.fn(async (a: AporteARegistrar) => {
    const modo = falla[a.id];
    delete falla[a.id];
    if (modo === "rechaza") return { ok: false, message: "No pudimos registrar el aporte." };
    if (modo === "corta_antes") throw new TypeError("Failed to fetch");
    guardados.set(a.id, [
      ...(guardados.get(a.id) ?? []),
      { id: `n${++serie}`, monto: a.monto, moneda: a.moneda },
    ]);
    if (modo === "corta_despues") throw new TypeError("Failed to fetch");
    return { ok: true };
  });
  const leerAportes = vi.fn(async () => new Map(guardados));
  const montos = (id: string) => (guardados.get(id) ?? []).map((a) => a.monto);
  return { aportar, leerAportes, falla, montos };
}
const estados = (r: { estado: string }[]) => r.map((x) => x.estado);

describe("registrar los aportes", () => {
  it("si todo sale bien guarda cada uno una vez, en orden, sin leer de más", async () => {
    const s = servidor();
    const cambios: string[][] = [];
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10), aporte("b", 20)]), {
      ...s,
      alCambiar: (x) => cambios.push(estados(x)),
    });
    expect(estados(r)).toEqual(["guardado", "guardado"]);
    expect(cambios).toEqual([
      ["guardado", "pendiente"],
      ["guardado", "guardado"],
    ]);
    expect(s.leerAportes).not.toHaveBeenCalled();
  });

  it("si uno falla, los demás se guardan y se dice cuál no", async () => {
    const s = servidor();
    s.falla.a = "rechaza";
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10), aporte("b", 20)]), s);
    expect(estados(r)).toEqual(["fallo", "guardado"]);
    expect(r[0]!.mensaje).toBe("No pudimos registrar el aporte.");

    const otra = await registrarAportes(r, s);
    expect(estados(otra)).toEqual(["guardado", "guardado"]);
    expect(otra[0]!.mensaje).toBeUndefined();
    expect(s.montos("a")).toEqual([10]);
    expect(s.montos("b")).toEqual([20]);
  });

  it("se guardó pero se cortó la respuesta: para, y al reintentar no lo repite", async () => {
    const s = servidor();
    s.falla.a = "corta_despues";
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10), aporte("b", 20)]), s);
    expect(estados(r)).toEqual(["sin_respuesta", "pendiente"]);

    const otra = await registrarAportes(r, s);
    expect(estados(otra)).toEqual(["guardado", "guardado"]);
    expect(s.montos("a")).toEqual([10]);
    expect(s.montos("b")).toEqual([20]);
  });

  it("se cortó antes de guardar: al reintentar sí lo manda, aunque ya hubiera uno igual del mes", async () => {
    const previo = { id: "viejo", monto: 10, moneda: "CRC" };
    const s = servidor({ a: [previo] });
    s.falla.a = "corta_antes";
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10, ["viejo"])]), s);
    expect(estados(r)).toEqual(["sin_respuesta"]);

    const otra = await registrarAportes(r, s);
    expect(estados(otra)).toEqual(["guardado"]);
    expect(s.montos("a")).toEqual([10, 10]);
  });

  it("si no puede comprobar qué se guardó, no manda nada", async () => {
    const s = servidor();
    s.falla.a = "corta_despues";
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10), aporte("b", 20)]), s);
    s.leerAportes.mockRejectedValueOnce(new Error("sin conexión"));
    const otra = await registrarAportes(r, s);
    expect(estados(otra)).toEqual(["sin_respuesta", "pendiente"]);
    expect(otra[0]!.mensaje).toMatch(/^No pudimos comprobarlo/);
    expect(s.aportar).toHaveBeenCalledTimes(1);
  });

  it("espera antes de comprobar uno sin respuesta: el servidor puede estar terminando", async () => {
    const s = servidor();
    s.falla.a = "corta_antes";
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10)]), s);
    const orden: string[] = [];
    // El primer envío termina de guardarse mientras se espera.
    const esperar = async () => {
      orden.push("espera");
      await s.aportar(aporte("a", 10));
    };
    const otra = await registrarAportes(r, { ...s, esperar });
    expect(orden).toEqual(["espera"]);
    expect(estados(otra)).toEqual(["guardado"]);
    expect(s.montos("a")).toEqual([10]);
  });

  it("todo guardado: volver a llamar no hace nada", async () => {
    const s = servidor();
    const r = await registrarAportes(renglonesNuevos([aporte("a", 10)]), s);
    await registrarAportes(r, s);
    expect(s.aportar).toHaveBeenCalledTimes(1);
    expect(s.leerAportes).not.toHaveBeenCalled();
  });
});
