/**
 * Flujo · Gastos de `/m` v2 (`lib/flujo-gastos-v2`). Lo que hay que demostrar: que el mapa reparte
 * el lienzo sin pisarse ni salirse, que una caja chica no escribe lo que no cabe, y que los sobres
 * que piden atención salen en el orden que importa.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  flujoGastosV2,
  SOBRES_A_LA_VISTA,
  SOBRES_EN_EL_MAPA,
} from "../../src/app/(mobile)/m/lib/flujo-gastos-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;

/** Los siete sobres del mockup. */
const GASTO = [
  { id: "viv", nombre: "Vivienda", valor: 420_000 },
  { id: "sup", nombre: "Supermercado", valor: 186_000 },
  { id: "tra", nombre: "Transporte", valor: 92_000 },
  { id: "res", nombre: "Restaurantes", valor: 78_500 },
  { id: "ser", nombre: "Servicios", valor: 64_000 },
  { id: "oci", nombre: "Ocio", valor: 48_000 },
  { id: "sal", nombre: "Salud", valor: 31_500 },
];
const SOBRES = [
  { id: "res", nombre: "Restaurantes", presupuesto: 70_000, gastado: 78_500 },
  { id: "tra", nombre: "Transporte", presupuesto: 120_000, gastado: 92_000 },
  { id: "sup", nombre: "Supermercado", presupuesto: 260_000, gastado: 186_000 },
  { id: "oci", nombre: "Ocio", presupuesto: 80_000, gastado: 48_000 },
  { id: "sal", nombre: "Salud", presupuesto: 60_000, gastado: 31_500 },
  { id: "ser", nombre: "Servicios", presupuesto: 95_000, gastado: 64_000 },
  { id: "viv", nombre: "Vivienda", presupuesto: 420_000, gastado: 420_000 },
];

type Entrada = Parameters<typeof flujoGastosV2>[0];
const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  enCurso: true,
  hoy: 18,
  diasDelMes: 31,
  gastado: 920_000,
  presupuesto: 1_105_000,
  ritmo: { texto: "₡38.000 por debajo del ritmo ideal", tono: "pos" },
  gastoPorSobre: GASTO,
  sobres: SOBRES,
  moneda: "CRC",
  ...o,
});
const pantalla = (o: Partial<Entrada> = {}) => flujoGastosV2(entrada(o), fmt);

describe("el titular", () => {
  it("el del mockup: lo gastado, de lo presupuestado, con el veredicto del ritmo", () => {
    const vm = pantalla();
    expect(vm.ojo).toBe("Día 18 de 31");
    expect(vm.etiqueta).toBe("Gastado · de ₡1.105.000 presupuestados");
    expect(vm.gastado).toBe(920_000);
    expect(vm.veredicto).toEqual({ texto: "₡38.000 por debajo del ritmo ideal", tono: "pos" });
  });

  it("sin presupuesto el título no promete un «de»", () => {
    expect(pantalla({ presupuesto: 0 }).etiqueta).toBe("Gastado este mes");
  });

  it("un mes cerrado se juzga contra su presupuesto, no contra el ritmo", () => {
    const debajo = pantalla({ enCurso: false, ritmo: null });
    expect(debajo.ojo).toBe("Mes cerrado");
    expect(debajo.veredicto).toEqual({
      texto: "Cerró ₡185.000 por debajo del presupuesto",
      tono: "pos",
    });
    expect(pantalla({ enCurso: false, ritmo: null, gastado: 1_200_000 }).veredicto).toEqual({
      texto: "Cerró ₡95.000 por encima del presupuesto",
      tono: "neg",
    });
    expect(pantalla({ enCurso: false, ritmo: null, gastado: 1_105_000 }).veredicto.texto).toBe(
      "Cerró justo en el presupuesto",
    );
  });

  it("un mes cerrado sin presupuesto, o sin gastos, lo dice sin juzgar", () => {
    const sin = pantalla({ enCurso: false, ritmo: null, presupuesto: 0 });
    expect(sin.veredicto).toEqual({ texto: "Mes sin presupuesto de gasto", tono: "neutro" });
    const nada = pantalla({ enCurso: false, ritmo: null, presupuesto: 0, gastado: 0 });
    expect(nada.veredicto.texto).toBe("Sin gastos ese mes");
  });
});

describe("el mapa «En qué se fue»", () => {
  const cajas = (vm = pantalla()) => vm.mapa;
  const sePisan = (a: typeof cajas extends () => (infer T)[] ? T : never, b: typeof a) =>
    a.izquierda < b.izquierda + b.ancho - 0.01 &&
    b.izquierda < a.izquierda + a.ancho - 0.01 &&
    a.arriba < b.arriba + b.alto - 0.01 &&
    b.arriba < a.arriba + a.alto - 0.01;

  it("una caja por sobre, de mayor a menor, con los colores del mockup", () => {
    const m = cajas();
    expect(m.map((c) => c.nombre)).toEqual([
      "Vivienda",
      "Supermercado",
      "Transporte",
      "Restaurantes",
      "Servicios",
      "Ocio",
      "Salud",
    ]);
    expect(m.map((c) => c.color)).toEqual([
      "var(--c1)",
      "var(--c2)",
      "var(--c4)",
      "var(--c5)",
      "var(--c3)",
      "var(--c6)",
      "var(--muted)",
    ]);
    // El ocre y el turquesa son claros: llevan el texto oscuro del mockup (`dk`).
    expect(m.filter((c) => c.oscuro).map((c) => c.nombre)).toEqual(["Servicios", "Ocio"]);
  });

  it("el reparto es el del mockup: la mayor a la izquierda, y filas de una, dos y tres", () => {
    // Las cajas del mockup, en píxeles del lienzo de 318 × 190: [izquierda, arriba, ancho, alto].
    const DEL_MOCKUP: Record<string, [number, number, number, number]> = {
      Vivienda: [0, 0, 143, 190],
      Supermercado: [146, 0, 172, 70],
      Transporte: [146, 73, 92, 62],
      Restaurantes: [241, 73, 77, 62],
      Servicios: [146, 138, 76, 52],
      Ocio: [225, 138, 57, 52],
      Salud: [285, 138, 33, 52],
    };
    for (const c of cajas()) {
      const [x, y, w, h] = DEL_MOCKUP[c.nombre]!;
      const px = [
        (c.izquierda * 318) / 100,
        (c.arriba * 190) / 100,
        (c.ancho * 318) / 100,
        (c.alto * 190) / 100,
      ];
      // El mockup redondeó a mano: se admite una diferencia de 5 px (la caja de Salud
      // mide 33 px en el dibujo y 38 en proporción exacta).
      [x, y, w, h].forEach((esperado, i) =>
        expect(
          Math.abs(px[i]! - esperado),
          `${c.nombre}[${i}]: ${px[i]} vs ${esperado}`,
        ).toBeLessThanOrEqual(5),
      );
    }
  });

  it("lo que cabe escrito es lo del mockup: Ocio va corto y Salud queda sin texto", () => {
    const m = cajas();
    expect(m.map((c) => c.rotulo)).toEqual([
      "completo",
      "completo",
      "completo",
      "completo",
      "completo",
      "corto",
      "nada",
    ]);
    expect(m[5]).toMatchObject({ nombre: "Ocio", monto: "₡48 mil", angosta: true });
    expect(m[1]).toMatchObject({ nombre: "Supermercado", monto: "₡186.000", angosta: false });
  });

  it("un valor en cero no ocupa lugar en el mapa ni empuja a los demás a «Otros»", () => {
    const m = cajas(
      pantalla({ gastoPorSobre: [...GASTO, { id: "z", nombre: "Vacío", valor: 0 }] }),
    );
    expect(m).toHaveLength(7);
    expect(m.some((c) => c.id === "otros")).toBe(false);
  });

  it("las cajas no se pisan ni se salen del lienzo", () => {
    const m = cajas();
    for (const c of m) {
      expect(c.izquierda).toBeGreaterThanOrEqual(0);
      expect(c.arriba).toBeGreaterThanOrEqual(0);
      expect(c.izquierda + c.ancho).toBeLessThanOrEqual(100.01);
      expect(c.arriba + c.alto).toBeLessThanOrEqual(100.01);
    }
    for (let i = 0; i < m.length; i++)
      for (let j = i + 1; j < m.length; j++)
        expect(sePisan(m[i]!, m[j]!), `${m[i]!.nombre} pisa a ${m[j]!.nombre}`).toBe(false);
  });

  it("el área de cada caja sigue a lo gastado: la mayor es la del sobre mayor", () => {
    const m = cajas();
    const area = (c: (typeof m)[number]) => c.ancho * c.alto;
    for (let i = 1; i < m.length; i++)
      expect(area(m[i - 1]!), `${m[i - 1]!.nombre} ≥ ${m[i]!.nombre}`).toBeGreaterThanOrEqual(
        area(m[i]!) * 0.9,
      );
    // Vivienda es el 46 % del gasto: ocupa más o menos esa parte del lienzo (menos la separación).
    expect(area(m[0]!) / 100).toBeGreaterThan(40);
    expect(area(m[0]!) / 100).toBeLessThan(47);
  });

  it("una caja grande escribe nombre y monto; una chica, lo que cabe; y todas se describen", () => {
    const m = cajas();
    expect(m[0]).toMatchObject({ rotulo: "completo", monto: "₡420.000" });
    for (const c of m) {
      expect(c.descripcion).toBe(`${c.nombre}: ${fmt(GASTO.find((g) => g.id === c.id)!.valor)}`);
      if (c.rotulo === "corto") expect(c.monto).toMatch(/ mil$| M$/);
    }
    // Con un sobre minúsculo al lado de uno enorme, el chico no escribe nada.
    const dispar = cajas(
      pantalla({
        gastoPorSobre: [
          { id: "a", nombre: "Alquiler", valor: 2_000_000 },
          { id: "b", nombre: "Café", valor: 4_000 },
        ],
      }),
    );
    expect(dispar[1]).toMatchObject({ rotulo: "nada", descripcion: "Café: ₡4.000" });
  });

  it("las cajas entran una tras otra, como en el mockup", () => {
    expect(cajas().map((c) => c.retraso)).toEqual([0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]);
  });

  it("con más sobres de los que caben, los menores se juntan en «Otros»", () => {
    const nueve = Array.from({ length: 9 }, (_, i) => ({
      id: `s${i}`,
      nombre: `Sobre ${i}`,
      valor: 100_000 - i * 10_000,
    }));
    const m = cajas(pantalla({ gastoPorSobre: nueve }));
    expect(m).toHaveLength(SOBRES_EN_EL_MAPA);
    const otros = m.find((c) => c.id === "otros")!;
    // Los tres menores: 40.000 + 30.000 + 20.000.
    expect(otros.descripcion).toBe("Otros: ₡90.000");
  });

  it("lo que no tiene gasto no se dibuja; sin gasto no hay mapa", () => {
    const m = cajas(
      pantalla({
        gastoPorSobre: [
          { id: "a", nombre: "A", valor: 100 },
          { id: "b", nombre: "B", valor: 0 },
          { id: "c", nombre: "C", valor: -50 },
        ],
      }),
    );
    expect(m.map((c) => c.id)).toEqual(["a"]);
    expect(m[0]).toMatchObject({ izquierda: 0, arriba: 0, ancho: 100, alto: 100 });
    expect(pantalla({ gastoPorSobre: [] }).mapa).toEqual([]);
  });
});

describe("los sobres que piden atención", () => {
  it("los tres del mockup: el pasado primero, después los más usados", () => {
    const vm = pantalla();
    expect(SOBRES_A_LA_VISTA).toBe(3);
    expect(vm.sobres).toEqual([
      { id: "res", nombre: "Restaurantes", detalle: "Pasado por ₡8.500", pasado: true, barra: 100 },
      { id: "viv", nombre: "Vivienda", detalle: "₡420.000 de ₡420.000", pasado: false, barra: 100 },
      { id: "tra", nombre: "Transporte", detalle: "₡92.000 de ₡120.000", pasado: false, barra: 77 },
    ]);
    expect(vm.cuantosSobres).toBe(7);
    expect(vm.marcaHoy).toBe(58);
  });

  it("entre dos pasados va primero el que se pasó por más PLATA, no por más proporción", () => {
    const vm = pantalla({
      sobres: [
        // Se pasó al doble, pero son ₡100.
        { id: "a", nombre: "A", presupuesto: 100, gastado: 200 },
        // Se pasó un 5 %, y son ₡500.
        { id: "b", nombre: "B", presupuesto: 10_000, gastado: 10_500 },
        { id: "c", nombre: "C", presupuesto: 1_000, gastado: 990 },
      ],
    });
    expect(vm.sobres.map((s) => s.id)).toEqual(["b", "a", "c"]);
  });

  it("gastar justo el presupuesto no es pasarse", () => {
    const vm = pantalla({ sobres: [{ id: "a", nombre: "A", presupuesto: 100, gastado: 100 }] });
    expect(vm.sobres[0]).toMatchObject({ pasado: false, detalle: "₡100 de ₡100", barra: 100 });
  });

  it("un sobre sin presupuesto no puede «pedir atención»: no hay contra qué medirlo", () => {
    const vm = pantalla({
      sobres: [
        { id: "a", nombre: "A", presupuesto: 0, gastado: 5_000 },
        { id: "b", nombre: "B", presupuesto: 100, gastado: 10 },
      ],
    });
    expect(vm.sobres.map((s) => s.id)).toEqual(["b"]);
    expect(vm.cuantosSobres).toBe(1);
  });

  it("en un mes cerrado las barras no llevan la marca de hoy", () => {
    expect(pantalla({ enCurso: false, ritmo: null }).marcaHoy).toBeNull();
  });
});

describe("la pantalla es el mockup, y solo con el shell v2", () => {
  const componente = leer("src/app/(mobile)/m/components/v2/flujo-gastos-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/gastos/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-gastos-datos.ts");

  it("toda clase es del mockup portado (`mk-`), y es de servidor sin librería de gráficos", () => {
    expect(componente).not.toMatch(/className="(?!mk-)/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of [
      "En qué se fue",
      "Tocá un sobre para abrirlo",
      "Sobres que piden atención",
    ])
      expect(componente).toContain(texto);
  });

  it("con la bandera apagada la página es la de siempre; y administrar los sobres sigue a un toque", () => {
    expect(pagina).toMatch(/if \(view && mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina.indexOf("await loadBaseView()")).toBeLessThan(
      pagina.indexOf("getFlujoGastosV2("),
    );
    expect(pagina).toContain("<GastosManager");
    expect(componente).toContain("Administrar sobres");
  });

  it("los datos se componen de lo que ya calcula la web; nada se suma de nuevo", () => {
    for (const servicio of ["arbolDeGasto(", "getExpenseJarsAsOf(", "getLibreParaGastar()"])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    // Rutas directas: un barrel con gráficos le sumaría peso al teléfono.
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
