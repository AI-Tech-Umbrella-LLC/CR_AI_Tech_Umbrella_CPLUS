/**
 * Flujo · Sobre de `/m` v2 (`lib/flujo-sobre-v2`). Lo que hay que demostrar: que el veredicto
 * distingue pasado / rápido / en orden, que el gráfico pone el límite donde lo pone el mockup y
 * nunca se sale del lienzo, y que lo inusual se dice sin inventar nada.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  diaLargo,
  flujoSobreV2,
  LIENZO_DEL_SOBRE,
  vecesEnPalabras,
} from "../../src/app/(mobile)/m/lib/flujo-sobre-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const dia = (d: number, valor: number) => ({
  fecha: `2026-12-${String(d).padStart(2, "0")}`,
  valor,
});

/** Restaurantes del mockup: sobre de 70.000, 78.500 gastados al día 18; cruza el límite el 15. */
const MOVS = [
  dia(2, 5_000),
  dia(4, 5_500),
  dia(5, 10_500),
  dia(7, 5_000),
  dia(9, 8_000),
  dia(11, 9_500),
  dia(13, 21_000),
  dia(14, 4_500),
  dia(15, 4_000),
  dia(16, 3_000),
  dia(17, 2_500),
];

type Entrada = Parameters<typeof flujoSobreV2>[0];
const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  nombre: "Restaurantes",
  presupuesto: 70_000,
  gastado: 78_500,
  hoy: 18,
  diasDelMes: 31,
  movimientos: MOVS,
  inusual: { fecha: "2026-12-13", valor: 21_000, veces: 3.1, comercio: null },
  comercios: [
    { clave: "a", nombre: "Soda Tapia", total: 24_500, movimientos: 6 },
    { clave: "b", nombre: "Tin Jo", total: 21_000, movimientos: 1 },
    { clave: "c", nombre: "Spoon", total: 14_200, movimientos: 5 },
    { clave: "d", nombre: "Otro", total: 1_000, movimientos: 1 },
  ],
  ...o,
});
const pantalla = (o: Partial<Entrada> = {}) => flujoSobreV2(entrada(o), fmt);

describe("el titular", () => {
  it("el del mockup: pasado por lo que se pasó, y cuántos días faltan", () => {
    const vm = pantalla();
    expect(vm.nombre).toBe("Restaurantes");
    expect(vm.etiqueta).toBe("Gastado · sobre de ₡70.000");
    expect(vm.gastado).toBe(78_500);
    expect(vm.pasado).toBe(true);
    expect(vm.veredicto).toEqual({ texto: "Pasado por ₡8.500 · faltan 13 días", tono: "neg" });
  });

  it("en orden: lo que queda, en verde", () => {
    const vm = pantalla({ gastado: 30_000 });
    expect(vm.pasado).toBe(false);
    expect(vm.veredicto).toEqual({ texto: "Quedan ₡40.000 · faltan 13 días", tono: "pos" });
  });

  it("todavía no se pasó, pero va más rápido que el mes: aviso", () => {
    // Al día 18 de 31 el ritmo ideal de 70.000 es 40.645.
    expect(pantalla({ gastado: 41_000 }).veredicto.tono).toBe("aviso");
    expect(pantalla({ gastado: 40_000 }).veredicto.tono).toBe("pos");
  });

  it("gastar justo el sobre no es pasarse", () => {
    const vm = pantalla({ gastado: 70_000 });
    expect(vm.pasado).toBe(false);
    expect(vm.veredicto.texto).toBe("Quedan ₡0 · faltan 13 días");
  });

  it("los días que faltan: plural, singular y el último día", () => {
    expect(pantalla({ hoy: 30 }).veredicto.texto).toMatch(/· falta 1 día$/);
    expect(pantalla({ hoy: 31 }).veredicto.texto).toMatch(/· último día del mes$/);
  });

  it("sin presupuesto no hay contra qué comparar, y no se juzga", () => {
    const vm = pantalla({ presupuesto: 0 });
    expect(vm.etiqueta).toBe("Gastado · sin presupuesto");
    expect(vm.pasado).toBe(false);
    expect(vm.veredicto).toEqual({ texto: "Sin presupuesto para comparar", tono: "neutro" });
  });
});

describe("cómo se fue llenando", () => {
  const { x0, x1, base, limite, techo } = LIENZO_DEL_SOBRE;
  const numeros = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const ys = (d: string) => numeros(d).filter((_, i) => i % 2 === 1);

  it("el límite del sobre va donde lo pone el mockup, y el ideal llega a él el último día", () => {
    const g = pantalla().grafico!;
    expect(g.limiteY).toBe(limite);
    expect(g.ideal).toBe(`M${x0} ${base}L${x1} ${limite}`);
  });

  it("lo acumulado arranca abajo a la izquierda y termina en el punto de hoy, sobre el límite", () => {
    const g = pantalla().grafico!;
    expect(g.linea.startsWith(`M${x0} ${base}`)).toBe(true);
    // 78.500 de 70.000: 80 px por sobre → 110 − 89,7 = 20,3 (el mockup dibuja 20).
    expect(g.punto.y).toBeCloseTo(20.3, 1);
    // El día 18 de 31, a 17/30 del ancho.
    expect(g.punto.x).toBeCloseTo(x0 + ((x1 - x0) * 17) / 30, 1);
    expect(g.linea.endsWith(`L${g.punto.x} ${g.punto.y}`)).toBe(true);
    expect(g.area).toBe(`${g.linea}L${g.punto.x} ${base}L${x0} ${base}Z`);
  });

  it("lo acumulado nunca baja", () => {
    const y = ys(pantalla().grafico!.linea);
    for (let i = 1; i < y.length; i++) expect(y[i]!).toBeLessThanOrEqual(y[i - 1]!);
  });

  it("dice con palabras qué día cruzó el límite", () => {
    // Acumulado: 64.500 al día 13, 69.000 al 14 y 73.000 al 15: cruza el 15, como en el mockup.
    expect(pantalla().grafico!.descripcion).toBe(
      "Gasto acumulado del sobre: cruzó su límite el día 15",
    );
    expect(pantalla({ gastado: 30_000, movimientos: [dia(3, 30_000)] }).grafico!.descripcion).toBe(
      "Gasto acumulado del sobre: lleva ₡30.000 de ₡70.000 al día 18",
    );
  });

  it("por mucho que se pase, el trazo no se sale del lienzo; el límite baja para hacerle lugar", () => {
    const g = pantalla({ gastado: 700_000, movimientos: [dia(3, 700_000)] }).grafico!;
    expect(Math.min(...ys(g.linea))).toBeGreaterThanOrEqual(techo);
    expect(g.punto.y).toBe(techo);
    expect(g.limiteY!).toBeGreaterThan(limite);
    expect(g.limiteY!).toBeLessThan(base);
  });

  it("los movimientos fechados después de hoy (o en cero) no se dibujan", () => {
    const g = pantalla({ movimientos: [dia(3, 10_000), dia(25, 500_000), dia(5, 0)] }).grafico!;
    // 10.000 de 70.000 → 110 − 80 × (1/7) = 98,6. El de 500.000 del día 25 todavía no pasó: ni
    // se dibuja ni estira la escala.
    expect(g.punto.y).toBeCloseTo(98.6, 1);
  });

  it("sin presupuesto se dibuja lo gastado, sin límite ni ideal", () => {
    const g = pantalla({ presupuesto: 0 }).grafico!;
    expect(g.limiteY).toBeNull();
    expect(g.ideal).toBeNull();
    expect(g.punto.y).toBe(limite);
    expect(g.descripcion).toBe("Gasto acumulado del sobre: lleva ₡78.500 al día 18");
  });

  it("sin presupuesto y sin movimientos no hay nada que dibujar", () => {
    expect(pantalla({ presupuesto: 0, gastado: 0, movimientos: [] }).grafico).toBeNull();
    // Con presupuesto sí: el sobre vacío también se ve (el ideal y el límite, y lo real en cero).
    const vacio = pantalla({ gastado: 0, movimientos: [] }).grafico!;
    expect(vacio.punto.y).toBe(base);
  });

  it("el eje marca hoy", () => {
    expect(pantalla().grafico!.eje.filter((d) => d.hoy)).toEqual([
      { texto: "18 · hoy", hoy: true },
    ]);
  });
});

describe("lo inusual", () => {
  it("dice el día, el importe y cuánto más que lo habitual", () => {
    // El 13 de diciembre de 2026 cae domingo (el mockup, que es un dibujo, dice sábado).
    expect(pantalla().inusual).toBe(
      "Domingo 13: un gasto de ₡21.000, el triple de lo habitual en este sobre.",
    );
  });

  it("si el movimiento tiene comercio, lo nombra", () => {
    const vm = pantalla({
      inusual: { fecha: "2026-12-13", valor: 21_000, veces: 4.2, comercio: "Tin Jo" },
    });
    expect(vm.inusual).toBe("Domingo 13: ₡21.000 en Tin Jo, 4 veces lo habitual en este sobre.");
  });

  it("sin nada fuera de lo normal no se dice nada", () => {
    expect(pantalla({ inusual: null }).inusual).toBeNull();
  });

  it("las veces, en palabras", () => {
    expect(vecesEnPalabras(1.6)).toBe("el doble de");
    expect(vecesEnPalabras(2.4)).toBe("el doble de");
    expect(vecesEnPalabras(3.2)).toBe("el triple de");
    expect(vecesEnPalabras(5.4)).toBe("5 veces");
    expect(diaLargo("2026-12-13")).toBe("Domingo 13");
  });
});

describe("dónde más", () => {
  it("los tres comercios mayores, con sus visitas, y el total de movimientos", () => {
    const vm = pantalla();
    expect(vm.comercios).toEqual([
      { clave: "a", nombre: "Soda Tapia", detalle: "6 visitas", monto: "₡24.500" },
      { clave: "b", nombre: "Tin Jo", detalle: "1 visita", monto: "₡21.000" },
      { clave: "c", nombre: "Spoon", detalle: "5 visitas", monto: "₡14.200" },
    ]);
    expect(vm.movimientos).toBe("11 movimientos");
    expect(pantalla({ movimientos: [dia(3, 100)] }).movimientos).toBe("1 movimiento");
  });
});

describe("la pantalla es el mockup, y solo con el shell v2", () => {
  const componente = leer("src/app/(mobile)/m/components/v2/flujo-sobre-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/gastos/sobre/[id]/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-sobre-datos.ts");
  const gastos = leer("src/app/(mobile)/m/components/v2/flujo-gastos-v2.tsx");

  it("toda clase es del mockup portado (`mk-`), y es de servidor sin librería de gráficos", () => {
    expect(componente).not.toMatch(/className="(?!mk-)/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of ["Flujo · Gastos", "Cómo se fue llenando", "Dónde más", "Inusual"])
      expect(componente).toContain(texto);
  });

  it("con la bandera apagada la ruta no existe: vuelve a Gastos", () => {
    expect(pagina).toMatch(/if \(!mShellV2Enabled\(\)\) redirect\(GASTOS\);/);
    expect(pagina).toMatch(/if \(!vm\) notFound\(\);/);
  });

  it("tocar un sobre en Gastos abre su detalle; «Otros» y lo sin categoría van a la lista", () => {
    expect(gastos).toContain("`${rutaDeSobre}/${encodeURIComponent(id)}`");
    expect(gastos).toMatch(/id === "otros" \|\| id === "sin_categoria"\s*\? hrefSobres/);
  });

  it("los datos se componen de lo que ya calcula la app; lo inusual usa la regla de siempre", () => {
    for (const servicio of [
      "getExpenseJarsAsOf(",
      "gastosDeLaVentana()",
      "anomaliasDeLaVentana(",
      "agregarComercios(",
    ])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});

describe("«Cómo se fue llenando» se explora día por día", () => {
  it("un punto por día del 1 a hoy, con lo acumulado y el sobre", () => {
    const g = pantalla().grafico!;
    expect(g.explorar).toHaveLength(18);
    expect(g.explorar[0]!.texto).toBe("Día 1 · ₡0 de ₡70.000");
    expect(g.explorar[12]!.texto).toBe("Día 13 · ₡64.500 de ₡70.000");
    expect(g.explorar[17]!.texto).toBe("Día 18 · ₡78.500 de ₡70.000");
    // El último cae donde termina el trazo de lo real.
    expect(g.explorar[17]!.izquierda).toBeCloseTo((g.punto.x / 318) * 100, 1);
    expect(g.explorar[17]!.arriba).toBeCloseTo((g.punto.y / 120) * 100, 1);
  });
});
