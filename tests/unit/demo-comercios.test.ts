/**
 * La cuenta demo tiene comercios (decisión 64). El sembrador no se puede ejecutar acá —escribe en
 * una base—, así que se lee: qué listas alimentan `COMERCIOS`, que `gasto()` las use, y que esos
 * nombres le sirvan de verdad al agregador de comercios (ninguno se funde con otro por accidente).
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { agregarComercios } from "@/modules/financial-base";

const src = readFileSync("scripts/demo/seed-demo-familia.mjs", "utf8");

/** Las cadenas de `const NOMBRE = [ … ];`. */
function lista(nombre: string): string[] {
  const m = src.match(new RegExp(`const ${nombre} = \\[([\\s\\S]*?)\\];`));
  if (!m) throw new Error(`no se encontró la lista ${nombre}`);
  return [...m[1]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]!);
}

const bloque = src.match(/const COMERCIOS = new Set\(\[([\s\S]*?)\]\);/)?.[1] ?? "";
const esparcidas = [...bloque.matchAll(/\.\.\.([A-Z]+)/g)].map((m) => m[1]!);
const sueltos = [...bloque.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
const COMERCIOS = [...esparcidas.flatMap(lista), ...sueltos];

describe("los comercios de la demo", () => {
  it("salen de las listas del guion, más los que se nombran uno por uno", () => {
    expect(esparcidas).toEqual(["SUPERS", "GAS", "RESTOS", "ROPA", "STREAMING"]);
    expect(COMERCIOS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(COMERCIOS).size).toBe(COMERCIOS.length);
  });

  it("`gasto()` escribe el comercio con el MISMO texto de la descripción, y lo declarado a mano manda", () => {
    const cuerpo = src.slice(src.indexOf("const gasto = ("), src.indexOf("const ingreso = ("));
    expect(cuerpo).toContain("merchant_or_source: COMERCIOS.has(desc) ? desc : null,");
    // Antes de `...extra`: las cuotas traen su banco y no pueden perderlo.
    expect(cuerpo.indexOf("merchant_or_source:")).toBeLessThan(cuerpo.indexOf("...extra"));
  });

  it("lo que es un gasto pero no un comercio se queda sin comercio", () => {
    for (const noEs of [
      "Consulta pediatra",
      "Clínica dental",
      "Peaje Ruta 27",
      "Parqueo San José",
      "Bazar del barrio",
      "Farmacia — cuidado personal",
    ]) {
      expect(COMERCIOS, `«${noEs}» no es un comercio`).not.toContain(noEs);
    }
    // Y los servicios tampoco: su descripción no es el nombre del proveedor.
    expect(COMERCIOS.some((c) => c.includes(" — "))).toBe(false);
  });

  it("los streaming del guion son los de la lista (si se suma uno, se suma acá)", () => {
    const enElGuion = [
      ...src.matchAll(/gasto\(D_\(\d+\), "([^"]+)", \d+, "estilo_streaming"/g),
    ].map((m) => m[1]!);
    expect(enElGuion.length).toBeGreaterThan(0);
    for (const s of enElGuion) expect(lista("STREAMING")).toContain(s);
  });

  it("el agregador los ve como comercios DISTINTOS: ninguno se funde con otro", () => {
    const r = agregarComercios(
      COMERCIOS.map((comercio) => ({ comercio, valor: 1, fecha: "2026-12-01" })),
      { limite: 100 },
    );
    expect(r.comercios).toHaveLength(COMERCIOS.length);
    expect(r.sinComercio.movimientos).toBe(0);
    // Y se muestran con el nombre tal cual está sembrado.
    expect(r.comercios.map((c) => c.nombre).sort()).toEqual([...COMERCIOS].sort());
  });

  it("no consume números del generador: los montos y fechas del guion no se mueven", () => {
    const desde = src.indexOf("const COMERCIOS = new Set([");
    expect(src.slice(desde, src.indexOf("]);", desde))).not.toMatch(/rnd\(|pick\(/);
  });
});
