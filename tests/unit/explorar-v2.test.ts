import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  diaDeLaEtiqueta,
  etiquetaEn,
  mesDeLaEtiqueta,
  mitadDeLaEtiqueta,
  puntoEnLienzo,
  puntoMasCercano,
  puntosDeBarras,
} from "@/app/(mobile)/m/lib/explorar-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const V2 = "src/app/(mobile)/m/components/v2";
const LIB = "src/app/(mobile)/m/lib";

describe("explorar un gráfico con el dedo: el motor", () => {
  it("un punto del lienzo 318 × 120 queda en % del gráfico", () => {
    const p = puntoEnLienzo("ago", 159, 60, "Ago · ₡18.250.000");
    expect(p).toMatchObject({
      clave: "ago",
      izquierda: 50,
      arriba: 50,
      texto: "Ago · ₡18.250.000",
    });
    expect(puntoEnLienzo("x", 318, 90, "a", { ancho: 318, alto: 90 }).arriba).toBe(100);
    expect(puntoEnLienzo("x", 6, null, "a").arriba).toBeNull();
  });

  it("la etiqueta sigue al dedo pero nunca se sale del gráfico, por largo que sea el texto", () => {
    for (const texto of ["Jul", "Ago · ₡1.870.000", "Mar 28 · ₡900.000 · mín. ₡1.570.000"])
      for (const izquierda of [0, 1.9, 10, 50, 90, 100]) {
        const en = etiquetaEn(izquierda, texto);
        const mitad = mitadDeLaEtiqueta(texto.length);
        if (mitad <= 50) {
          expect(en - mitad).toBeGreaterThanOrEqual(-0.05);
          expect(en + mitad).toBeLessThanOrEqual(100.05);
        } else expect(en).toBe(50);
      }
    // Un texto corto sigue al dedo hasta los topes (22–78 %), no más allá.
    expect(etiquetaEn(50, "Jul")).toBe(50);
    expect(etiquetaEn(5, "Jul")).toBe(22);
    expect(etiquetaEn(95, "Jul")).toBe(78);
  });

  it("las barras: el cursor al centro de cada columna y el punto sobre la barra", () => {
    const p = puntosDeBarras([
      { clave: "a", alto: 50, texto: "a" },
      { clave: "b", alto: 100, texto: "b" },
    ]);
    // Dos columnas de (318 − 12) / 2 = 153: centros en 76,5 y 241,5 de 318.
    expect(p.map((x) => x.izquierda)).toEqual([24.1, 75.9]);
    expect(p.map((x) => x.arriba)).toEqual([50, 0]);
    expect(puntosDeBarras([])).toEqual([]);
    expect(puntosDeBarras([{ clave: "c", alto: 140, texto: "c" }])[0]!.arriba).toBe(0);
  });

  it("elige el punto más cercano al dedo", () => {
    const puntos = [10, 40, 80].map((x) => puntoEnLienzo(String(x), (x * 318) / 100, 0, String(x)));
    expect(puntoMasCercano(puntos, 0)?.clave).toBe("10");
    expect(puntoMasCercano(puntos, 59)?.clave).toBe("40");
    expect(puntoMasCercano(puntos, 61)?.clave).toBe("80");
    expect(puntoMasCercano([], 50)).toBeNull();
  });

  it("fechas como en los mockups", () => {
    expect(mesDeLaEtiqueta("2026-09")).toBe("Set");
    expect(mesDeLaEtiqueta("2025-12", true)).toBe("Dic 25");
    expect(diaDeLaEtiqueta("2026-12-02")).toBe("2 dic");
  });
});

describe("cada gráfico que cuenta algo en el tiempo se explora", () => {
  const casos: [string, string, string][] = [
    ["como-ha-crecido-v2.tsx", "patrimonio", "g.explorar"],
    ["serie-del-dolar-v2.tsx", "dolar", "t.explorar"],
    ["patrimonio-inversiones-v2.tsx", "inversiones", "f.trazo.explorar"],
    ["flujo-sobre-v2.tsx", "sobre", "g.explorar"],
    ["planes-deudas-v2.tsx", "deudas", "g.explorar"],
    ["el-camino-v2.tsx", "libertad", "e?.explorar"],
    ["hoy-progreso-v2.tsx", "progreso", "puntosDeBarras("],
    ["flujo-resumen-v2.tsx", "seis-meses", "puntosDeBarras("],
    ["flujo-ingresos-v2.tsx", "ingresos", "puntosDeBarras("],
  ];
  for (const [archivo, nombre, puntos] of casos)
    it(`${archivo}: «${nombre}»`, () => {
      const fuente = leer(`${V2}/${archivo}`);
      expect(fuente).toContain(`nombre="${nombre}"`);
      expect(fuente).toContain(puntos);
      expect(fuente).toContain("<GraficoExplorableV2");
    });

  it("las barras van envueltas: dentro de `.mk-vb` todo `div` es una columna", () => {
    for (const archivo of ["hoy-progreso-v2.tsx", "flujo-resumen-v2.tsx", "flujo-ingresos-v2.tsx"])
      expect(leer(`${V2}/${archivo}`)).toMatch(
        /<GraficoExplorableV2\s+className="mkv-explorable"[\s\S]*?<div\s+className="mk-vb"/,
      );
    const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");
    expect(vivo).toMatch(/\.m-shell \.mkv-explorable \{\s+position: relative;/);
    expect(vivo).toMatch(/\.m-shell \.mkv-punto-explorado \{[^}]*pointer-events: none;/);
  });

  it("el componente es el `scr` del mockup y no decide ningún texto", () => {
    const c = leer(`${V2}/grafico-explorable-v2.tsx`);
    expect(c).toContain("className={`${className} mk-scr`}");
    for (const gesto of [
      "onPointerDown={explorar}",
      "onPointerMove={explorar}",
      "onPointerLeave={soltar}",
    ])
      expect(c).toContain(gesto);
    expect(c).toContain('<div className="mk-cx"');
    expect(c).toContain('className="mk-tip"');
    expect(c.slice(c.indexOf("export function"))).not.toMatch(/₡|formatMoney|Día /);
  });

  it("los motores arman los puntos con el texto ya dicho", () => {
    for (const motor of [
      "patrimonio-resumen-v2",
      "patrimonio-indicadores-v2",
      "patrimonio-inversiones-v2",
      "flujo-sobre-v2",
      "planes-deudas-v2",
      "patrimonio-libertad-v2",
    ])
      expect(leer(`${LIB}/${motor}.ts`)).toMatch(/explorar[\s\S]*puntoEnLienzo\(/);
  });
});
