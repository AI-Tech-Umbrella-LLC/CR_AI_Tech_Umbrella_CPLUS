/**
 * El treemap de gasto de Flujo · Gastos, sin navegador: el árbol (qué se suma y dónde cae), la
 * geometría (que las áreas digan la verdad), la disposición (qué se ve en cada nivel) y el
 * contraste de lo que se pinta.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  encoger,
  repartirEnCajas,
  rotuloDeCaja,
  ROTULO,
  type Caja,
} from "@/components/charts/core";
import {
  arbolDeGasto,
  describirArbolDeGasto,
  GRUPO_SIN_GRUPO,
  parteLegible,
  tablaDelArbolDeGasto,
} from "@/modules/financial-base/engine/arbol-gasto";
import {
  COLOR_NEUTRO_TREEMAP,
  colorDePuesto,
  disponerTreemap,
  PALETA_TREEMAP,
  TM,
} from "@/modules/financial-base/components/v2/treemap-disposicion";
import type { CategoryNode } from "@/modules/financial-base/services/categories-service";

const fmt = (n: number) => `₡${Math.round(n)}`;

const grupo = (id: string, name: string, hijos: [string, string][]): CategoryNode =>
  ({
    id,
    name,
    color: "var(--c-expense)",
    children: hijos.map(([cid, cname]) => ({ id: cid, name: cname })),
  }) as unknown as CategoryNode;

const TREE = [
  grupo("viv", "Vivienda", [
    ["alq", "Alquiler"],
    ["luz", "Electricidad"],
    ["otv", "Otros"],
  ]),
  grupo("ali", "Alimentación", [
    ["sup", "Supermercado"],
    ["res", "Restaurantes"],
    ["ota", "Otros"],
  ]),
  grupo("tra", "Transporte", [["gas", "Gasolina"]]),
];
const v = (label: string, value: number) => ({ label, value });
const GASTO = {
  alq: v("Alquiler", 350_000),
  luz: v("Electricidad", 50_000),
  otv: v("Otros", 10_000),
  sup: v("Supermercado", 240_000),
  res: v("Restaurantes", 100_000),
  ota: v("Otros", 20_000),
  gas: v("Gasolina", 80_000),
};
const TOTAL = 850_000;

describe("el árbol de gasto", () => {
  it("agrupa cada categoría en su grupo y ordena por monto en los dos niveles", () => {
    const a = arbolDeGasto(GASTO, TREE);
    expect(a.grupos.map((g) => g.nombre)).toEqual(["Vivienda", "Alimentación", "Transporte"]);
    expect(a.grupos[0]!.hojas.map((h) => h.nombre)).toEqual(["Alquiler", "Electricidad", "Otros"]);
    expect(a.grupos.map((g) => g.valor)).toEqual([410_000, 360_000, 80_000]);
  });

  it("el total es la suma de las categorías: no hay una segunda cuenta del gasto", () => {
    const a = arbolDeGasto(GASTO, TREE);
    expect(a.total).toBe(TOTAL);
    expect(a.grupos.reduce((s, g) => s + g.valor, 0)).toBe(TOTAL);
    expect(a.grupos.reduce((s, g) => s + g.parte, 0)).toBeCloseTo(1, 10);
    for (const g of a.grupos) {
      expect(g.hojas.reduce((s, h) => s + h.parte, 0)).toBeCloseTo(g.parte, 10);
    }
  });

  it("lo que no tiene grupo no se pierde: va a «Sin grupo»", () => {
    const a = arbolDeGasto(
      { ...GASTO, sin_categoria: v("Sin categoría", 12_000), borrada: v("Mascotas", 8_000) },
      TREE,
    );
    const sin = a.grupos.find((g) => g.id === GRUPO_SIN_GRUPO)!;
    expect(sin.nombre).toBe("Sin grupo");
    expect(sin.valor).toBe(20_000);
    expect(a.total).toBe(TOTAL + 20_000);
  });

  it("un gasto imputado al grupo mismo cuenta en ese grupo", () => {
    const a = arbolDeGasto({ ...GASTO, tra: v("Transporte", 5_000) }, TREE);
    expect(a.grupos.find((g) => g.id === "tra")!.valor).toBe(85_000);
  });

  it("un área no puede ser negativa ni cero: se aparta y se dice cuánto", () => {
    const a = arbolDeGasto({ ...GASTO, dev: v("Devolución", -30_000), cero: v("Nada", 0) }, TREE);
    expect(a.total).toBe(TOTAL);
    expect(a.fueraDelArbol).toBe(-30_000);
    expect(a.grupos.flatMap((g) => g.hojas).some((h) => h.valor <= 0)).toBe(false);
  });

  it("sin gastos no hay grupos", () => {
    expect(arbolDeGasto({}, TREE)).toEqual({ grupos: [], total: 0, fueraDelArbol: 0 });
  });
});

describe("la parte, escrita", () => {
  it("un sobre chico no se lee «0 %» si gastó algo", () => {
    expect(parteLegible(0.42)).toBe("42 %");
    expect(parteLegible(0.064)).toBe("6,4 %");
    expect(parteLegible(0.004)).toBe("0,4 %");
    expect(parteLegible(0.0004)).toBe("< 0,1 %");
    expect(parteLegible(0)).toBe("0 %");
  });
});

describe("la descripción y la tabla", () => {
  const a = arbolDeGasto(GASTO, TREE);

  it("la descripción nombra el total, cuántos grupos y el mayor", () => {
    expect(describirArbolDeGasto(a, fmt)).toBe(
      "Gasto por grupo y sobre: ₡850000 en 3 grupos. El mayor es Vivienda, con ₡410000 (48 %).",
    );
  });

  it("adentro de un grupo, la descripción habla de ese grupo", () => {
    expect(describirArbolDeGasto(a, fmt, a.grupos[1]!)).toBe(
      "Alimentación: ₡360000 en 3 sobres, 42 % del gasto. El mayor es Supermercado, con ₡240000.",
    );
  });

  it("sin gastos lo dice", () => {
    expect(describirArbolDeGasto(arbolDeGasto({}, TREE), fmt)).toMatch(/sin gastos/);
  });

  it("la tabla trae una fila por sobre, con TODO lo que el gráfico dibuja", () => {
    const t = tablaDelArbolDeGasto(a, fmt);
    expect(t.encabezados).toEqual(["Sobre", "Grupo", "Gasto", "Parte del total"]);
    expect(t.filas).toHaveLength(7);
    expect(t.filas[0]).toEqual(["Alquiler", "Vivienda", "₡350000", "41 %"]);
  });

  it("la primera celda es única: dos «Otros» dicen de qué grupo son", () => {
    const primeras = tablaDelArbolDeGasto(a, fmt).filas.map((f) => f[0]);
    expect(new Set(primeras).size).toBe(primeras.length);
    expect(primeras).toContain("Otros (Vivienda)");
    expect(primeras).toContain("Otros (Alimentación)");
  });

  it("adentro de un grupo, la tabla es la de ese grupo y su «Otros» ya no necesita apellido", () => {
    const t = tablaDelArbolDeGasto(a, fmt, a.grupos[1]!);
    expect(t.titulo).toBe("Gasto de Alimentación, por sobre");
    expect(t.filas.map((f) => f[0])).toEqual(["Supermercado", "Restaurantes", "Otros"]);
  });
});

const area = (c: Caja) => c.w * c.h;
const sePisan = (a: Caja, b: Caja) =>
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.h - 1e-6 &&
  b.y < a.y + a.h - 1e-6;
const dentro = (c: Caja, de: Caja) =>
  c.x >= de.x - 1e-6 &&
  c.y >= de.y - 1e-6 &&
  c.x + c.w <= de.x + de.w + 1e-6 &&
  c.y + c.h <= de.y + de.h + 1e-6;

describe("la geometría: repartir un rectángulo", () => {
  const CAJA: Caja = { x: 10, y: 20, w: 600, h: 300 };
  const VALORES = [350, 240, 185, 120, 96, 85, 60, 48, 31, 25, 14, 0.8];
  const items = VALORES.map((valor, i) => ({ dato: i, valor }));

  it("el área de cada caja es su parte del total", () => {
    const total = VALORES.reduce((s, x) => s + x, 0);
    for (const c of repartirEnCajas(items, CAJA)) {
      expect(area(c.caja) / area(CAJA)).toBeCloseTo(c.valor / total, 9);
    }
  });

  it("las cajas no se pisan, no se salen y cubren todo", () => {
    const cajas = repartirEnCajas(items, CAJA).map((c) => c.caja);
    expect(cajas).toHaveLength(VALORES.length);
    for (const c of cajas) expect(dentro(c, CAJA)).toBe(true);
    for (let i = 0; i < cajas.length; i++)
      for (let j = i + 1; j < cajas.length; j++)
        expect(sePisan(cajas[i]!, cajas[j]!), `${i} y ${j} se pisan`).toBe(false);
    expect(cajas.reduce((s, c) => s + area(c), 0)).toBeCloseTo(area(CAJA), 6);
  });

  it("salen de mayor a menor, y lo que no es positivo no se coloca", () => {
    const r = repartirEnCajas(
      [
        { dato: "chico", valor: 1 },
        { dato: "negativo", valor: -5 },
        { dato: "grande", valor: 9 },
        { dato: "cero", valor: 0 },
        { dato: "raro", valor: Number.NaN },
      ],
      CAJA,
    );
    expect(r.map((c) => c.dato)).toEqual(["grande", "chico"]);
  });

  it("las cajas grandes salen razonablemente cuadradas, no en tiras", () => {
    // Es para lo que existe el algoritmo: con un reparto «por tiras», la primera de estas cajas
    // mediría 167 × 300 y la última 0,4 × 300.
    const r = repartirEnCajas(items, CAJA).slice(0, 6);
    for (const { caja } of r) {
      const proporcion = Math.max(caja.w / caja.h, caja.h / caja.w);
      expect(proporcion, `${caja.w.toFixed(0)} × ${caja.h.toFixed(0)}`).toBeLessThan(3);
    }
  });

  it("un solo valor ocupa la caja entera; sin sitio o sin valores no hay cajas", () => {
    expect(repartirEnCajas([{ dato: 1, valor: 7 }], CAJA)[0]!.caja).toEqual(CAJA);
    expect(repartirEnCajas(items, { ...CAJA, w: 0 })).toEqual([]);
    expect(repartirEnCajas([], CAJA)).toEqual([]);
  });

  it("encoger nunca deja una caja en negativo", () => {
    expect(encoger({ x: 0, y: 0, w: 10, h: 10 }, 2)).toEqual({ x: 2, y: 2, w: 6, h: 6 });
    const chica = encoger({ x: 0, y: 0, w: 3, h: 1 }, 2);
    expect(chica.w).toBeGreaterThanOrEqual(0);
    expect(chica.h).toBeGreaterThanOrEqual(0);
  });
});

describe("qué texto cabe en una caja", () => {
  it("un nombre que quedaría en tres letras no se escribe", () => {
    expect(rotuloDeCaja({ x: 0, y: 0, w: ROTULO.anchoMinimo - 1, h: 200 })).toBe("nada");
    expect(rotuloDeCaja({ x: 0, y: 0, w: 200, h: ROTULO.altoNombre - 1 })).toBe("nada");
  });
  it("una caja baja lleva solo el nombre; una con sitio, nombre y monto", () => {
    expect(rotuloDeCaja({ x: 0, y: 0, w: 120, h: 34 })).toBe("nombre");
    expect(rotuloDeCaja({ x: 0, y: 0, w: 120, h: 60 })).toBe("completo");
  });
});

describe("la disposición del treemap", () => {
  const a = arbolDeGasto(GASTO, TREE);
  const LIENZO: Caja = { x: 0, y: 0, w: 900, h: 300 };

  it("en el total: una banda por grupo y todas las tejas a la vista, cada una dentro de su banda", () => {
    const d = disponerTreemap(a, { ancho: 900, alto: 300, activoId: null });
    expect(d.bandas.map((b) => b.id)).toEqual(["viv", "ali", "tra"]);
    expect(d.bandas.every((b) => b.visible)).toBe(true);
    expect(d.tejas).toHaveLength(7);
    expect(d.tejas.every((t) => t.visible)).toBe(true);
    for (const t of d.tejas) {
      const banda = d.bandas.find((b) => b.id === t.grupoId)!;
      expect(dentro(t.caja, banda.caja), `${t.nombre} se sale de ${banda.nombre}`).toBe(true);
    }
  });

  it("nada se sale del lienzo ni se pisa, y entre grupos hay aire", () => {
    const d = disponerTreemap(a, { ancho: 900, alto: 300, activoId: null });
    for (const b of d.bandas) expect(dentro(b.caja, LIENZO)).toBe(true);
    for (let i = 0; i < d.bandas.length; i++)
      for (let j = i + 1; j < d.bandas.length; j++)
        expect(sePisan(d.bandas[i]!.caja, d.bandas[j]!.caja)).toBe(false);
    for (let i = 0; i < d.tejas.length; i++)
      for (let j = i + 1; j < d.tejas.length; j++)
        expect(sePisan(d.tejas[i]!.caja, d.tejas[j]!.caja)).toBe(false);
    // Las dos bandas más grandes son vecinas: entre ellas queda el aire declarado.
    const [x, y] = [d.bandas[0]!.caja, d.bandas[1]!.caja];
    expect(y.x - (x.x + x.w)).toBeCloseTo(TM.entreGrupos, 6);
  });

  it("el rótulo del grupo no tapa sus sobres: las tejas empiezan debajo de la franja", () => {
    const d = disponerTreemap(a, { ancho: 900, alto: 300, activoId: null });
    for (const b of d.bandas.filter((x) => x.conRotulo)) {
      const arriba = Math.min(...d.tejas.filter((t) => t.grupoId === b.id).map((t) => t.caja.y));
      expect(arriba - b.caja.y).toBeGreaterThanOrEqual(TM.rotuloGrupo);
    }
  });

  it("un grupo sin sitio no lleva rótulo, y el monto solo entra si hay ancho", () => {
    const d = disponerTreemap(a, { ancho: 240, alto: 120, activoId: null });
    const chica = d.bandas.find((b) => b.id === "tra")!;
    expect(chica.conRotulo).toBe(false);
    for (const b of d.bandas)
      if (b.conMonto) expect(b.caja.w).toBeGreaterThanOrEqual(TM.grupoConMonto);
  });

  it("al entrar a un grupo: sus sobres ocupan el lienzo entero y lo demás se oculta", () => {
    const d = disponerTreemap(a, { ancho: 900, alto: 300, activoId: "ali" });
    expect(d.bandas.every((b) => !b.visible)).toBe(true);
    const visibles = d.tejas.filter((t) => t.visible);
    expect(visibles.map((t) => t.nombre).sort()).toEqual(["Otros", "Restaurantes", "Supermercado"]);
    for (const t of visibles) expect(dentro(t.caja, LIENZO)).toBe(true);
    const cubierto = visibles.reduce((s, t) => s + area(t.caja), 0);
    // Todo el lienzo salvo el aire entre tejas.
    expect(cubierto / area(LIENZO)).toBeGreaterThan(0.97);
  });

  it("las tejas son LAS MISMAS en los dos niveles: mismo id, otra caja (eso es el acercamiento)", () => {
    const total = disponerTreemap(a, { ancho: 900, alto: 300, activoId: null });
    const dentroDe = disponerTreemap(a, { ancho: 900, alto: 300, activoId: "ali" });
    expect(dentroDe.tejas.map((t) => t.id).sort()).toEqual(total.tejas.map((t) => t.id).sort());
    expect(new Set(total.tejas.map((t) => t.id)).size).toBe(total.tejas.length);
    const antes = total.tejas.find((t) => t.id === "ali/sup")!.caja;
    const despues = dentroDe.tejas.find((t) => t.id === "ali/sup")!.caja;
    expect(area(despues)).toBeGreaterThan(area(antes) * 2);
    // Las que no son del grupo se quedan donde estaban: se desvanecen, no saltan.
    expect(dentroDe.tejas.find((t) => t.id === "viv/alq")!.caja).toEqual(
      total.tejas.find((t) => t.id === "viv/alq")!.caja,
    );
  });

  it("un grupo activo que ya no existe vuelve al total", () => {
    const d = disponerTreemap(a, { ancho: 900, alto: 300, activoId: "no-existe" });
    expect(d.bandas.every((b) => b.visible)).toBe(true);
  });

  it("sin ancho medido no hay nada que pintar", () => {
    expect(disponerTreemap(a, { ancho: 0, alto: 300, activoId: null })).toEqual({
      bandas: [],
      tejas: [],
    });
  });

  it("color por puesto: la paleta para los seis mayores y neutro del séptimo en adelante", () => {
    expect(PALETA_TREEMAP).toHaveLength(6);
    expect(new Set(PALETA_TREEMAP).size).toBe(6);
    expect(colorDePuesto(0)).toBe("var(--chart-1)");
    expect(colorDePuesto(5)).toBe("var(--chart-6)");
    expect(colorDePuesto(6)).toBe(COLOR_NEUTRO_TREEMAP);
    const d = disponerTreemap(a, { ancho: 900, alto: 300, activoId: null });
    expect(d.bandas.map((b) => b.color)).toEqual([
      "var(--chart-1)",
      "var(--chart-2)",
      "var(--chart-3)",
    ]);
    for (const t of d.tejas) expect(t.color).toBe(d.bandas.find((b) => b.id === t.grupoId)!.color);
  });
});

/**
 * El contraste de lo que se pinta. Los valores se copian de `tokens.css` (resolver `var()` y
 * `color-mix` como el navegador pediría un parser entero); el primer caso compara la copia contra
 * el fichero, así que si alguien cambia un token esto se entera.
 */
describe("contraste del treemap", () => {
  const TEMAS = {
    claro: {
      surface: "#ffffff",
      text: "#1e1c16",
      neutro: "#625e57",
      chart: ["#378451", "#36679b", "#be862d", "#8163b0", "#bc4845", "#0f9aa8"],
    },
    oscuro: {
      surface: "#1e1c16",
      text: "#f4f2ec",
      neutro: "#a6a199",
      chart: ["#3f9560", "#689ce0", "#c4862c", "#9a7bc7", "#ce605d", "#28a2b0"],
    },
  } as const;

  type RGB = [number, number, number];
  const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
  const canal = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = ([r, g, b]: RGB) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
  const contraste = (a: RGB, b: RGB) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };
  const mezclar = (c: RGB, p: number, otro: RGB): RGB =>
    c.map((x, i) => Math.round(x * (p / 100) + otro[i]! * (1 - p / 100))) as RGB;

  const css = readFileSync("src/styles/modules/base.css", "utf8");
  /** El tinte declarado en la regla PROPIA de `selector` (no en una lista compartida). */
  const tinte = (selector: string): number => {
    const escapado = selector.replace(/[.:]/g, "\\$&");
    const m = css.match(
      new RegExp(
        `(?<!,)\\n${escapado} \\{[^}]*color-mix\\(in srgb, var\\(--tmg-color\\) (\\d+)%, var\\(--surface\\)\\)`,
      ),
    );
    if (!m) throw new Error(`no se encontró el tinte de ${selector}`);
    return Number(m[1]);
  };
  const TINTE = {
    banda: tinte(".tmg-banda"),
    teja: tinte(".tmg-teja"),
    tejaSenalada: tinte(".tmg-teja:hover"),
  };
  const opacidadMonto = Number(
    css.slice(css.indexOf("\n.tmg-teja-monto {")).match(/opacity: ([\d.]+);/)![1],
  );

  it("la copia de los tokens coincide con tokens.css", () => {
    const tokens = readFileSync("src/styles/tokens.css", "utf8");
    const corte = tokens.indexOf('\n[data-theme="dark"] {');
    expect(corte, "no se encontró el bloque del tema oscuro").toBeGreaterThan(0);
    const [claro, oscuro] = [tokens.slice(0, corte), tokens.slice(corte)];
    for (const [tema, fuente] of [
      ["claro", claro],
      ["oscuro", oscuro],
    ] as const) {
      const t = TEMAS[tema];
      expect(fuente).toContain(`--surface: ${t.surface};`);
      expect(fuente).toContain(`--text: ${t.text};`);
      expect(fuente).toContain(`--text-muted: ${t.neutro};`);
      t.chart.forEach((c, i) => expect(fuente).toContain(`--chart-${i + 1}: ${c};`));
    }
    expect(tokens).toContain("--muted-2: var(--text-muted);");
  });

  it("los tintes son los que el diseño declara: suaves, y la banda más marcada que la teja", () => {
    expect(TINTE.teja).toBeLessThan(TINTE.tejaSenalada);
    expect(TINTE.tejaSenalada).toBeLessThan(TINTE.banda);
    expect(TINTE.banda).toBeLessThanOrEqual(45);
  });

  for (const tema of ["claro", "oscuro"] as const) {
    const t = TEMAS[tema];
    const colores = [...t.chart, t.neutro];

    it(`${tema}: el texto se lee (≥ 4,5:1) sobre la banda, la teja y la teja señalada, con cualquier color`, () => {
      for (const c of colores) {
        for (const [donde, p] of Object.entries(TINTE)) {
          const fondo = mezclar(rgb(c), p, rgb(t.surface));
          const r = contraste(rgb(t.text), fondo);
          expect(r, `${tema} · ${c} · ${donde}: ${r.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it(`${tema}: el monto, que va atenuado, también llega a 4,5:1`, () => {
      for (const c of colores) {
        for (const p of [TINTE.teja, TINTE.tejaSenalada]) {
          const fondo = mezclar(rgb(c), p, rgb(t.surface));
          const tinta = mezclar(rgb(t.text), opacidadMonto * 100, fondo);
          const r = contraste(tinta, fondo);
          expect(r, `${tema} · ${c} · ${p} %: ${r.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it(`${tema}: el contorno de cada rectángulo llega a 3:1 contra la tarjeta (WCAG 1.4.11)`, () => {
      for (const c of colores) {
        const r = contraste(rgb(c), rgb(t.surface));
        expect(r, `${tema} · ${c}: ${r.toFixed(2)}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("el contorno lleva el color pleno del grupo, no un tinte", () => {
    expect(css).toMatch(/\.tmg-banda,\n\.tmg-teja \{\n\s+border: 1px solid var\(--tmg-color\);/);
  });
});

describe("el treemap en la pantalla", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");

  it("sale del MISMO total por categoría que la dona y los KPI: `expenseByKey`", () => {
    const src = leer("src/modules/financial-base/components/v2/sections.tsx");
    expect(src).toContain("arbolDeGasto(real.expenseByKey, view.tree)");
    expect(src).toContain("donutData(real.expenseByKey)");
  });

  it("el dibujo va oculto al lector y sin nada focalizable: la lectura es la tabla del marco", () => {
    const src = leer("src/modules/financial-base/components/v2/treemap-gasto.tsx");
    const lienzo = src.slice(src.indexOf('className="tmg-lienzo"'));
    expect(lienzo).toContain('aria-hidden="true"');
    expect(lienzo).not.toMatch(/<button|tabIndex|<a /);
    // El control de teclado existe, y está FUERA del dibujo.
    expect(src.indexOf('className="tmg-grupo"')).toBeLessThan(
      src.indexOf('className="tmg-lienzo"'),
    );
    expect(src).toContain("aria-pressed");
  });

  it("no trae una librería de gráficos nueva: el treemap se dibuja con el DOM", () => {
    const pkg = JSON.parse(leer("package.json")) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies)).not.toContain("echarts");
    expect(leer("src/modules/financial-base/components/v2/treemap-gasto.tsx")).not.toMatch(
      /from "echarts|from "recharts/,
    );
  });

  it("sin movimiento si la persona lo pidió", () => {
    const css = leer("src/styles/modules/base.css");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\n\s+\.tmg-banda,\n\s+\.tmg-teja \{\n\s+transition: none;/,
    );
  });
});
