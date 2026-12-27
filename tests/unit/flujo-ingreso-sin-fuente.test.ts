/** Lo que apareció al recorrer la app con otras cuentas: en dólares, vacía y en computadora. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { flujoIngresosV2 } from "@/app/(mobile)/m/lib/flujo-ingresos-v2";

const fmt = (n: number) => `$${n}`;
const salario = {
  clave: "s",
  nombre: "Salario",
  esperado: 3000,
  real: 0,
  estado: "pendiente" as const,
  recurrente: true,
  recibidoEl: null,
  seEsperaEl: null,
};
const leer = (real: number, sinFuente: number, enCurso = true) =>
  flujoIngresosV2(
    {
      mes: "2026-12",
      enCurso,
      hoy: 27,
      diasDelMes: 31,
      real,
      esperado: 3000,
      fuentes: [salario],
      sinFuente,
      estabilidad: { nivel: "sin_historia", cv: null, meses: 0 },
      meses: [],
    },
    fmt,
  ).veredicto;

describe("ingreso que entró sin fuente asignada", () => {
  it("si alcanza para lo esperado, no dice que falta: pide la fuente", () => {
    expect(leer(3000, 3000)).toEqual({ texto: "Asigná la fuente de $3000", tono: "info" });
  });
  it("si alcanza para una parte, dice solo el resto", () => {
    expect(leer(1000, 1000).texto).toBe("Faltan $2000");
    expect(leer(1000, 1000, false)).toEqual({ texto: "Faltaron $2000", tono: "aviso" });
  });
  it("sin nada suelto, sigue como antes", () => {
    expect(leer(0, 0).texto).toBe("Falta 1 ingreso: $3000");
  });
});

it("Resumen e Ingresos usan el mismo «esperado»", () => {
  const datos = readFileSync("src/app/(mobile)/m/lib/flujo-resumen-datos.ts", "utf8");
  expect(datos).toContain("ingresoEsperado: ingresos.esperado");
  expect(datos).not.toContain("ingresoEsperado: libre.ingresoEsperado");
});
