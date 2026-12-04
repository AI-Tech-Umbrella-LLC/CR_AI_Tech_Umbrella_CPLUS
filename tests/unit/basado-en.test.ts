/**
 * «Basado en» del Asesor (`lib/ai/basado-en`): cada respuesta dice de qué partes de la app salió,
 * y solo lo que de verdad se leyó.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  AREAS,
  MAXIMO_DE_AREAS,
  areasGuardadas,
  basadoEn,
  claveDeConsulta,
} from "@/lib/ai/basado-en";

describe("basadoEn · carril determinista", () => {
  it("el intent dice de dónde salió el dato", () => {
    expect(basadoEn({ intent: "saldo_sobre" })).toEqual(["Sobres"]);
    expect(basadoEn({ intent: "cuota_deuda" })).toEqual(["Deudas"]);
    expect(basadoEn({ intent: "puedo_gastar" })).toEqual(["Hoy", "Sobres"]);
    expect(basadoEn({ intent: "numero_libertad" })).toEqual(["Libertad"]);
  });

  it("el historial y el detalle dicen qué leyeron por su parámetro", () => {
    expect(basadoEn({ intent: "consulta_historial", params: { metrica: "gasto" } })).toEqual([
      "Gastos",
    ]);
    expect(basadoEn({ intent: "consulta_historial", params: { metrica: "patrimonio" } })).toEqual([
      "Patrimonio",
    ]);
    expect(basadoEn({ intent: "consulta_detalle", params: { dominio: "metas" } })).toEqual([
      "Metas",
    ]);
    // Sin el parámetro no se adivina.
    expect(basadoEn({ intent: "consulta_historial", params: {} })).toEqual([]);
  });

  it("un intent que no lee datos (o desconocido) no lleva etiqueta", () => {
    expect(basadoEn({ intent: "confirmar_alta_estado" })).toEqual([]);
    expect(basadoEn({ intent: "otra_cosa" })).toEqual([]);
    expect(basadoEn({})).toEqual([]);
  });
});

describe("basadoEn · razonamiento", () => {
  it("siempre lee el resumen del mes (Hoy); con un sobre en el foco, también Sobres — el mockup", () => {
    expect(basadoEn({ razono: true })).toEqual(["Hoy"]);
    expect(basadoEn({ razono: true, sobreEnFoco: true })).toEqual(["Hoy", "Sobres"]);
  });

  it("suma lo que leyeron las herramientas que corrieron, en el orden de la barra", () => {
    expect(basadoEn({ razono: true, herramientas: ["comparar_abonar_vs_invertir"] })).toEqual([
      "Hoy",
      "Deudas",
      "Inversiones",
    ]);
    expect(
      basadoEn({
        razono: true,
        herramientas: ["consultar_historial", "historial:ingreso"],
      }),
    ).toEqual(["Hoy", "Ingresos"]);
  });

  it(`nunca más de ${MAXIMO_DE_AREAS} etiquetas, para que la fila no se parta`, () => {
    const muchas = basadoEn({
      razono: true,
      sobreEnFoco: true,
      herramientas: ["simular_pago_deuda", "proyectar_metas", "datos_de_mercado"],
    });
    expect(muchas).toHaveLength(MAXIMO_DE_AREAS);
    expect(muchas).toEqual(["Hoy", "Sobres", "Metas"]);
  });
});

describe("claveDeConsulta y areasGuardadas", () => {
  it("la clave sale del argumento de la herramienta o del intent", () => {
    expect(claveDeConsulta("consultar_historial", { metrica: "ahorro" })).toBe("historial:ahorro");
    expect(claveDeConsulta("consultar_detalle", { dominio: "deudas" })).toBe("detalle:deudas");
    expect(claveDeConsulta("simular_pago_deuda", { metrica: "x" })).toBeNull();
    expect(claveDeConsulta("consultar_historial", null)).toBeNull();
  });

  it("de la base vuelve solo lo conocido, sin repetir, en orden y con el tope", () => {
    expect(areasGuardadas(["Sobres", "Hoy", "Sobres", "<script>", 3])).toEqual(["Hoy", "Sobres"]);
    expect(areasGuardadas(null)).toEqual([]);
    expect(areasGuardadas("Hoy")).toEqual([]);
  });
});

describe("basadoEn · cobertura contra el router y las herramientas", () => {
  const router = readFileSync("src/lib/ai/router.ts", "utf8");
  const fuente = readFileSync("src/lib/ai/basado-en.ts", "utf8");
  const union = router.slice(
    router.indexOf("type Intent ="),
    router.indexOf("const KNOWN_INTENTS"),
  );
  const intents = [...union.matchAll(/^\s+\| "([a-z_]+)"/gm)].map((m) => m[1]!);

  it("cada intent del router que lee datos tiene de dónde decir que salió", () => {
    const sinDatos = new Set(["confirmar_alta_estado"]);
    expect(intents.length).toBeGreaterThan(20);
    for (const i of intents) {
      if (sinDatos.has(i)) continue;
      const directo = basadoEn({ intent: i }).length > 0;
      const porParametro = i === "consulta_historial" || i === "consulta_detalle";
      expect(directo || porParametro, i).toBe(true);
    }
  });

  it("cada herramienta del razonamiento está mapeada", () => {
    const orq = readFileSync("src/lib/ai/orchestrator.ts", "utf8");
    expect(orq).toMatch(
      /registrarUso\(buildToolExecutor\(toolContext\), usadas, hist, consultas\)/,
    );
    const herramientas = [
      ...readFileSync("src/lib/ai/tools.ts", "utf8").matchAll(/^\s+name: "([a-z_]+)",/gm),
    ].map((m) => m[1]!);
    expect(herramientas.length).toBeGreaterThan(8);
    for (const h of herramientas) expect(fuente, h).toContain(`${h}: [`);
    expect(fuente).toContain("consultar_transacciones: [");
  });

  it("las etiquetas son nombres de pantallas de la app", () => {
    expect(AREAS).toContain("Hoy");
    expect(AREAS).toContain("Sobres");
  });
});
