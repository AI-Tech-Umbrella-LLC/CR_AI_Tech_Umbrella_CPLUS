/**
 * Comercios y anomalías — lo que la pantalla ESCRIBE. El componente no arma un porcentaje ni
 * redacta una oración: los recibe de `engine/gasto-analitica-lectura.ts`.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { agregarComercios } from "@/modules/financial-base";
import {
  leerAnomalias,
  leerComercios,
} from "@/modules/financial-base/engine/gasto-analitica-lectura";
import { parteLegible } from "@/modules/financial-base/engine/parte-legible";

const fmt = (n: number) => `₡${Math.round(n)}`;
const g = (comercio: string | null, valor: number) => ({ comercio, valor, fecha: "2026-12-05" });

describe("la parte, escrita", () => {
  it("algo chico no se lee «0 %» si gastó algo", () => {
    expect(parteLegible(0.42)).toBe("42 %");
    expect(parteLegible(0.064)).toBe("6,4 %");
    expect(parteLegible(0.004)).toBe("0,4 %");
    expect(parteLegible(0.0004)).toBe("< 0,1 %");
    expect(parteLegible(0)).toBe("0 %");
  });
});

describe("las filas de comercios", () => {
  const c = agregarComercios(
    [
      g("Automercado", 60_000),
      g("Automercado", 40_000),
      g("Uber", 20_000),
      g("Pops", 300),
      g(null, 79_700),
    ],
    { limite: 2 },
  );
  const l = leerComercios(c, fmt);

  it("cada fila lleva su monto escrito, su parte del gasto y su detalle", () => {
    expect(l.filas[0]).toEqual({
      clave: "automercado",
      nombre: "Automercado",
      monto: "₡100000",
      detalle: "2 movimientos · ₡50000 cada uno",
      parte: "50 %",
      barra: 100,
    });
    expect(l.filas[1]).toMatchObject({ nombre: "Uber", detalle: "1 movimiento", barra: 20 });
  });

  it("la barra es relativa al mayor de la lista, y nunca queda invisible", () => {
    const chico = leerComercios(agregarComercios([g("Grande", 1_000_000), g("Chico", 100)]), fmt);
    expect(chico.filas[1]!.barra).toBe(2);
    expect(chico.filas[1]!.parte).toBe("< 0,1 %");
  });

  it("dice cuánto quedó fuera de la lista y cuánto no tiene comercio", () => {
    expect(l.resto).toBe("1 comercio más: ₡300");
    expect(l.sinComercio).toBe("Sin comercio anotado: ₡79700 (40 %)");
  });

  it("sin resto ni gasto sin comercio no escribe nada de eso", () => {
    const todo = leerComercios(agregarComercios([g("Uber", 10)]), fmt);
    expect(todo.resto).toBeNull();
    expect(todo.sinComercio).toBeNull();
  });

  it("sin comercios no hay filas (y tampoco una división por cero)", () => {
    expect(leerComercios(agregarComercios([]), fmt)).toEqual({
      filas: [],
      resto: null,
      sinComercio: null,
    });
  });
});

describe("las filas de anomalías", () => {
  const mov = {
    tipo: "movimiento" as const,
    id: "t1",
    categoriaId: "cat/1",
    categoriaNombre: "Ropa",
    valor: 180_000,
    media: 62_000,
    umbral: 95_000,
    veces: 2.9032,
    fecha: "2026-12-04",
    comercio: "Zara" as string | null,
  };
  const cat = {
    tipo: "categoria" as const,
    categoriaId: "c2",
    categoriaNombre: "Restaurantes",
    valor: 246_000,
    promedio: 150_000,
    umbral: 195_000,
    veces: 1.64,
  };

  it("un movimiento: quién, cuándo, cuántas veces lo habitual y contra qué", () => {
    const { filas } = leerAnomalias([mov], fmt);
    expect(filas[0]).toEqual({
      clave: "mov:t1",
      titulo: "Zara",
      monto: "₡180000",
      detalle: "4 dic · 2,9 × lo habitual en Ropa (₡62000 por movimiento)",
      href: "/transacciones?cat=cat%2F1",
    });
  });

  it("un movimiento sin comercio se titula con su categoría", () => {
    expect(leerAnomalias([{ ...mov, comercio: null }], fmt).filas[0]!.titulo).toBe("Ropa");
  });

  it("una categoría: cuántas veces su promedio de 3 meses", () => {
    expect(leerAnomalias([cat], fmt).filas[0]).toEqual({
      clave: "cat:c2",
      titulo: "Restaurantes",
      monto: "₡246000",
      detalle: "Este mes va 1,6 × su promedio de 3 meses (₡150000)",
      href: "/transacciones?cat=c2",
    });
  });

  it("de 10 veces en adelante el múltiplo va entero", () => {
    expect(leerAnomalias([{ ...cat, veces: 12.83 }], fmt).filas[0]!.detalle).toContain("13 ×");
  });

  it("muestra las primeras y dice cuántas quedaron fuera", () => {
    const cinco = [1, 2, 3, 4, 5].map((i) => ({ ...cat, categoriaId: `c${i}` }));
    const r = leerAnomalias(cinco, fmt);
    expect(r.filas).toHaveLength(4);
    expect(r.mas).toBe(1);
    expect(leerAnomalias(cinco, fmt, { limite: 10 }).mas).toBe(0);
    expect(new Set(r.filas.map((f) => f.clave)).size).toBe(4);
  });

  it("cada anomalía lleva a su evidencia: los movimientos de esa categoría", () => {
    for (const f of leerAnomalias([mov, cat], fmt).filas)
      expect(f.href).toMatch(/^\/transacciones\?cat=/);
    // Y la pantalla de movimientos de verdad lee ese parámetro.
    const navegador = readFileSync(
      "src/modules/financial-base/components/v2/transactions-browser.tsx",
      "utf8",
    );
    expect(navegador).toContain('searchParams.get("cat")');
  });
});

describe("en la pantalla", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");

  it("solo del mes en curso, por streaming y sin poder tumbar el tab", () => {
    const pagina = leer("src/app/(dashboard)/gastos/page.tsx");
    expect(pagina).toMatch(
      /\{enCurso \? \(\s*<Suspense fallback=\{null\}>\s*<ComerciosYAnomaliasDelMes \/>\s*<\/Suspense>\s*\) : null\}/,
    );
    const comp = leer("src/modules/financial-base/components/v2/comercios-y-anomalias.tsx");
    expect(comp).toContain("await getAnaliticaDeGasto().catch(() => null)");
    expect(comp).not.toContain('"use client"');
  });

  it("la barra es decoración: el dato va escrito en la fila", () => {
    const comp = leer("src/modules/financial-base/components/v2/comercios-y-anomalias.tsx");
    expect(comp).toMatch(/className="gan-barra" aria-hidden="true"/);
    expect(comp).toContain("{f.monto}");
    expect(comp).toContain("{f.parte} del gasto");
  });

  it("un nombre largo se recorta, no ensancha la página: la sección y sus tarjetas pueden encogerse", () => {
    // Son hijas de una grilla: sin `min-width: 0` su ancho mínimo es el del texto más largo, y un
    // comercio o una fuente de nombre largo ensanchaba toda la página en el teléfono. El caso
    // corriendo está en `tests/a11y`; esto avisa en local si alguien borra la regla.
    const css = leer("src/styles/modules/base.css");
    expect(css).toMatch(
      /\[data-gasto-analitica\],\s*\[data-gasto-analitica\] > \* \{\s*min-width: 0;/,
    );
  });
});
