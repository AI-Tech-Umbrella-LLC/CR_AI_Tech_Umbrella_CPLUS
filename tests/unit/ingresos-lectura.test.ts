/**
 * La pantalla de Ingresos — lo que ESCRIBE. El componente no redacta ni calcula un ancho: recibe
 * todo de `engine/ingresos-lectura.ts`, así que la pantalla se prueba acá.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { leerIngresos, type FuenteDeIngreso, type MesDeIngreso } from "@/modules/financial-base";
import {
  FUENTES_CON_COLOR,
  filasDeFuentes,
  leerEstabilidad,
  leerProximoMes,
  segmentosDeOrigen,
  titularDeIngresos,
} from "@/modules/financial-base/engine/ingresos-lectura";

const fmt = (n: number) => `₡${Math.round(n)}`;
const MES = "2026-12";
const f = (clave: string, esperado: number, real: number, recurrente = true): FuenteDeIngreso => ({
  clave,
  nombre: clave[0]!.toUpperCase() + clave.slice(1),
  esperado,
  real,
  recurrente,
});
const leer = (fuentes: FuenteDeIngreso[], historia: MesDeIngreso[] = [], sinFuente = 0) =>
  leerIngresos({ mes: MES, fuentes, historia, sinFuente });

describe("el titular", () => {
  it("falta por entrar: dice cuántos ingresos y cuánta plata", () => {
    const t = titularDeIngresos(
      leer([f("salario", 1_300_000, 1_300_000), f("alquiler", 370_000, 0)]),
      fmt,
    );
    expect(t).toEqual({
      etiqueta: "Recibido este mes · de ₡1670000 esperados",
      monto: 1_300_000,
      frase: "Falta 1 ingreso por entrar: ₡370000.",
      tono: "info",
    });
  });

  it("plural, y lo parcial cuenta por lo que le falta", () => {
    const t = titularDeIngresos(
      leer([f("salario", 1_000_000, 400_000), f("alquiler", 370_000, 0)]),
      fmt,
    );
    expect(t.frase).toBe("Faltan 2 ingresos por entrar: ₡970000.");
  });

  it("entró todo", () => {
    const t = titularDeIngresos(leer([f("salario", 1_300_000, 1_300_000)]), fmt);
    expect(t).toMatchObject({ frase: "Entró todo lo esperado.", tono: "pos" });
  });

  it("entró todo y más", () => {
    const t = titularDeIngresos(
      leer([f("salario", 1_300_000, 1_300_000), f("bono", 0, 200_000, false)]),
      fmt,
    );
    expect(t.frase).toBe("Entró todo lo esperado y ₡200000 más.");
  });

  it("sin nada agendado no promete ni reclama", () => {
    const vacio = titularDeIngresos(leer([]), fmt);
    expect(vacio.etiqueta).toBe("Recibido este mes");
    expect(vacio.tono).toBe("aviso");
    expect(vacio.frase).toMatch(/no tiene ingresos agendados/);
    const extra = titularDeIngresos(leer([f("venta", 0, 90_000, false)]), fmt);
    expect(extra).toMatchObject({ monto: 90_000, tono: "info" });
  });
});

describe("la barra «de dónde viene»", () => {
  it("un tramo por fuente que trajo algo y, al final, lo que falta: suman 100 %", () => {
    const s = segmentosDeOrigen(
      leer([
        f("salario", 1_300_000, 1_300_000),
        f("free", 0, 180_000, false),
        f("alquiler", 370_000, 0),
      ]),
      fmt,
    );
    expect(s.map((x) => [x.nombre, x.puesto, x.porRecibir])).toEqual([
      ["Salario", 0, false],
      ["Free", 1, false],
      ["Por recibir", null, true],
    ]);
    expect(s.reduce((t, x) => t + x.ancho, 0)).toBeCloseTo(100, 0);
    expect(s[0]!.detalle).toBe("₡1300000 · 70 %");
    expect(s[2]!.detalle).toBe("₡370000 · 20 %");
  });

  it("lo parcial aporta a los dos lados: lo que entró y lo que falta", () => {
    const s = segmentosDeOrigen(leer([f("salario", 1_000_000, 400_000)]), fmt);
    expect(s.map((x) => [x.nombre, x.ancho])).toEqual([
      ["Salario", 40],
      ["Por recibir", 60],
    ]);
  });

  it(`de la ${FUENTES_CON_COLOR + 1}.ª fuente en adelante se agrupan en «Otras», con lo sin fuente`, () => {
    const muchas = ["a", "b", "c", "d", "e", "g"].map((k, i) =>
      f(`${k}x`, 0, 600 - i * 100, false),
    );
    const s = segmentosDeOrigen(leer(muchas, [], 50), fmt);
    expect(s).toHaveLength(FUENTES_CON_COLOR + 1);
    expect(s[FUENTES_CON_COLOR]).toMatchObject({
      nombre: "Otras 3",
      puesto: null,
      porRecibir: false,
    });
  });

  it("solo ingreso sin fuente: se llama por su nombre", () => {
    const s = segmentosDeOrigen(leer([], [], 80_000), fmt);
    expect(s.map((x) => x.nombre)).toEqual(["Sin fuente"]);
  });

  it("sin nada recibido ni esperado no hay barra", () => {
    expect(segmentosDeOrigen(leer([]), fmt)).toEqual([]);
  });
});

describe("las filas de fuentes", () => {
  it("de lo pendiente se muestra lo que se espera; del resto, lo que entró", () => {
    const filas = filasDeFuentes(
      leer([
        f("salario", 1_300_000, 1_300_000),
        f("alquiler", 370_000, 0),
        f("comi", 100_000, 40_000),
      ]),
      fmt,
    );
    const por = Object.fromEntries(filas.map((x) => [x.nombre, x]));
    expect(por["Salario"]).toMatchObject({
      monto: "₡1300000",
      etiquetaEstado: "Recibido",
      detalle: "Recurrente",
    });
    expect(por["Alquiler"]).toMatchObject({
      monto: "₡370000",
      etiquetaEstado: "Por recibir",
      detalle: "Recurrente · de ₡370000 esperados",
    });
    expect(por["Comi"]).toMatchObject({ monto: "₡40000", etiquetaEstado: "Parcial" });
  });

  it("lo extraordinario de una fuente recurrente dice contra qué se compara", () => {
    const hist: MesDeIngreso[] = ["2026-10", "2026-11"].map((mes) => ({
      mes,
      total: 100_000,
      porFuente: { comi: 100_000 },
    }));
    const [fila] = filasDeFuentes(leer([f("comi", 100_000, 250_000)], hist), fmt);
    expect(fila).toMatchObject({ extraordinario: true, etiquetaEstado: "Recibido de más" });
    expect(fila!.detalle).toContain("más del doble de su promedio (₡100000)");
  });

  it("lo sin fuente tiene su fila, al final", () => {
    const filas = filasDeFuentes(leer([f("salario", 1, 1)], [], 30_000), fmt);
    expect(filas[filas.length - 1]).toMatchObject({
      nombre: "Sin fuente asignada",
      monto: "₡30000",
      extraordinario: true,
    });
  });
});

describe("la estabilidad y el mes que viene", () => {
  const hist: MesDeIngreso[] = [1_000_000, 1_040_000, 960_000, 1_000_000].map((total, i) => ({
    mes: `2026-${String(8 + i).padStart(2, "0")}`,
    total,
    porFuente: { salario: 900_000 },
  }));
  const i = leer([f("salario", 900_000, 900_000)], hist);
  const serie = hist.map((h) => ({ mes: h.mes, total: h.total }));

  it("dice el nivel y cuánto varía", () => {
    const e = leerEstabilidad(i, serie, { mes: MES, total: i.real }, fmt);
    expect(e).toMatchObject({ etiqueta: "Estable", tono: "pos", frase: "Varía ±3 % en 4 meses." });
  });

  it("una barra por mes cerrado y la última es el mes en curso; la más alta mide 100", () => {
    const e = leerEstabilidad(i, serie, { mes: MES, total: i.real }, fmt);
    expect(e.barras.map((b) => b.etiqueta)).toEqual(["ago", "sep", "oct", "nov", "dic"]);
    expect(e.barras.map((b) => b.enCurso)).toEqual([false, false, false, false, true]);
    expect(Math.max(...e.barras.map((b) => b.alto))).toBe(100);
    expect(e.barras[4]!.alto).toBe(87);
    expect(e.descripcion).toContain("dic (en curso) ₡900000");
  });

  it("sin historia lo dice, y un mes sin ingreso no deja una barra fantasma", () => {
    const sin = leer([f("salario", 900_000, 0)]);
    const e = leerEstabilidad(sin, [], { mes: MES, total: 0 }, fmt);
    expect(e.etiqueta).toBe("Sin historia todavía");
    expect(e.frase).toMatch(/al menos tres meses cerrados/);
    expect(e.barras).toEqual([{ mes: MES, etiqueta: "dic", alto: 0, enCurso: true, valor: "₡0" }]);
  });

  it("la estimación del mes que viene se explica, y sin datos no inventa", () => {
    expect(leerProximoMes(i, fmt)).toBe(
      "₡900000 agendados + ₡100000 de lo variable (promedio de 3 meses).",
    );
    expect(leerProximoMes(leer([f("salario", 900_000, 0)]), fmt)).toBe(
      "₡900000 agendados. No hay ingreso variable reciente que sumar.",
    );
    expect(leerProximoMes(leer([]), fmt)).toBe("Todavía no hay con qué estimar el mes que viene.");
  });
});

describe("en la pantalla", () => {
  const src = (ruta: string) => readFileSync(ruta, "utf8");

  it("solo del mes en curso, por streaming y sin poder tumbar la página", () => {
    const pagina = src("src/app/(dashboard)/ingresos/page.tsx");
    expect(pagina).toContain("const enCurso = isCurrentMonth(view.period, await userToday());");
    expect(pagina).toMatch(
      /\{enCurso \? \(\s*<Suspense fallback=\{null\}>\s*<IngresosLeidosDelMes \/>\s*<\/Suspense>\s*\) : null\}/,
    );
    const comp = src("src/modules/financial-base/components/v2/ingresos-leidos.tsx");
    expect(comp).toContain("await getInteligenciaDeIngreso().catch(() => null)");
    expect(comp).not.toContain('"use client"');
    expect(comp).not.toMatch(/recharts|charts\/lazy/);
  });

  it("lo que falta por recibir se distingue por TRAMA, no solo por color", () => {
    const css = src("src/styles/modules/base.css");
    const regla = css.slice(css.indexOf(".ing-barra > i[data-por-recibir]"));
    expect(regla.slice(0, 260)).toContain("repeating-linear-gradient");
  });

  it("las dos figuras llevan su descripción escrita", () => {
    const comp = src("src/modules/financial-base/components/v2/ingresos-leidos.tsx");
    expect(comp.match(/role="img"/g)).toHaveLength(2);
    expect(comp).toContain("aria-label={estabilidad.descripcion}");
  });

  it("un nombre largo se recorta, no ensancha la página: la sección y sus tarjetas pueden encogerse", () => {
    // Son hijas de una grilla: sin `min-width: 0` su ancho mínimo es el del texto más largo, y un
    // comercio o una fuente de nombre largo ensanchaba toda la página en el teléfono. El caso
    // corriendo está en `tests/a11y`; esto avisa en local si alguien borra la regla.
    const css = src("src/styles/modules/base.css");
    expect(css).toMatch(
      /\[data-ingresos-leidos\],\s*\[data-ingresos-leidos\] > \*,\s*\[data-ingresos-leidos\] > \.cols-2 > \* \{\s*min-width: 0;/,
    );
  });
});
