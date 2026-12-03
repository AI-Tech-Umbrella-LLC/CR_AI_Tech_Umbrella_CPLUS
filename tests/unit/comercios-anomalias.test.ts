/**
 * Comercios y anomalías del gasto (F3 · PR 5, la mitad sin pantalla): quién se llevó la plata y
 * qué se salió de lo normal. Las dos reglas de anomalía son las del blueprint; lo que se prueba
 * acá es que digan lo que dicen y que no griten por nada.
 */
import { describe, it, expect } from "vitest";

import { agregarComercios, claveDeComercio } from "@/modules/financial-base/engine/comercios";
import {
  ANOMALIA,
  detectarAnomaliasDeGasto,
  mesAnterior,
  type MovimientoDeGasto,
} from "@/modules/financial-base/engine/anomalias-gasto";

const g = (comercio: string | null, valor: number, fecha = "2026-12-05") => ({
  comercio,
  valor,
  fecha,
});

describe("cuándo dos textos son el mismo comercio", () => {
  it("sin tildes, mayúsculas, puntuación ni razón social", () => {
    expect(claveDeComercio("Auto Mercado S.A.")).toBe("auto mercado");
    expect(claveDeComercio("AUTO MERCADO SA")).toBe("auto mercado");
    expect(claveDeComercio("  auto   mercado ")).toBe("auto mercado");
    expect(claveDeComercio("Café Britt, S.R.L.")).toBe(claveDeComercio("CAFE BRITT"));
  });

  it("una letra suelta que no es sigla se queda donde está", () => {
    expect(claveDeComercio("Camino a Casa")).toBe("camino a casa");
  });

  it("un texto vacío no es un comercio", () => {
    expect(claveDeComercio(null)).toBe("");
    expect(claveDeComercio("  ")).toBe("");
    expect(claveDeComercio("---")).toBe("");
  });

  it("la razón social sola no se borra a sí misma", () => {
    expect(claveDeComercio("CR")).toBe("cr");
  });
});

describe("los comercios del periodo", () => {
  it("suma por comercio, ordena por monto y dice qué parte del gasto es cada uno", () => {
    const r = agregarComercios([
      g("Auto Mercado", 40_000, "2026-12-02"),
      g("AUTO MERCADO S.A.", 60_000, "2026-12-09"),
      g("Uber", 5_000),
      g("Uber", 7_000),
      g("Uber", 8_000),
    ]);
    expect(r.total).toBe(120_000);
    expect(r.comercios.map((c) => [c.nombre, c.total, c.movimientos])).toEqual([
      ["AUTO MERCADO S.A.", 100_000, 2],
      ["Uber", 20_000, 3],
    ]);
    expect(r.comercios[0]!.parte).toBeCloseTo(100 / 120, 10);
    expect(r.comercios[0]!.ticketPromedio).toBe(50_000);
    expect(r.comercios[0]!.ultimaFecha).toBe("2026-12-09");
  });

  it("el nombre que se muestra es el más usado; en empate, el más reciente", () => {
    const r = agregarComercios([
      g("walmart", 1, "2026-12-01"),
      g("Walmart", 1, "2026-12-02"),
      g("Walmart", 1, "2026-12-03"),
    ]);
    expect(r.comercios[0]!.nombre).toBe("Walmart");
  });

  it("la cadena absorbe a sus sucursales, y se muestra con el nombre de la cadena", () => {
    const r = agregarComercios([
      g("Subway", 4_000),
      g("SUBWAY LAGUNILLA", 5_000),
      g("Subway Escazú", 6_000),
    ]);
    expect(r.comercios).toHaveLength(1);
    expect(r.comercios[0]).toMatchObject({ nombre: "Subway", total: 15_000, movimientos: 3 });
  });

  it("solo por PREFIJO de palabras: un nombre corto no se traga a otro que lo contiene", () => {
    const r = agregarComercios([
      g("Mas", 1_000),
      g("Mas x Menos", 9_000),
      g("Super", 2_000),
      g("Hipermas Super", 3_000),
      g("Superior Gas", 4_000),
    ]);
    expect(r.comercios.map((c) => c.nombre).sort()).toEqual(
      ["Hipermas Super", "Mas", "Mas x Menos", "Super", "Superior Gas"].sort(),
    );
  });

  it("dos sucursales sin la cadena suelta siguen siendo dos: no se inventa una cadena", () => {
    const r = agregarComercios([g("Subway Lagunilla", 5_000), g("Subway Escazú", 6_000)]);
    expect(r.comercios).toHaveLength(2);
  });

  it("lo que no trae comercio va aparte: no se inventa uno", () => {
    const r = agregarComercios([g("Uber", 10_000), g(null, 30_000), g("  ", 5_000)]);
    expect(r.sinComercio).toEqual({ total: 35_000, movimientos: 2 });
    expect(r.total).toBe(45_000);
    // La parte es del gasto TOTAL: con 78 % sin atribuir, Uber no puede leerse «100 %».
    expect(r.comercios[0]!.parte).toBeCloseTo(10 / 45, 10);
  });

  it("el límite recorta la lista y dice cuánto quedó fuera; nada se pierde", () => {
    const r = agregarComercios(
      [g("A uno", 50), g("B dos", 40), g("C tres", 30), g("D cuatro", 20), g(null, 10)],
      { limite: 2 },
    );
    expect(r.comercios.map((c) => c.nombre)).toEqual(["A uno", "B dos"]);
    expect(r.resto).toEqual({ comercios: 2, total: 50, movimientos: 2 });
    const suma = r.comercios.reduce((s, c) => s + c.total, 0) + r.resto.total + r.sinComercio.total;
    expect(suma).toBe(r.total);
  });

  it("los montos no positivos no cuentan, y sin gastos no hay nada", () => {
    expect(agregarComercios([g("Uber", 0), g("Uber", -5), g("Uber", Number.NaN)])).toEqual({
      comercios: [],
      resto: { comercios: 0, total: 0, movimientos: 0 },
      sinComercio: { total: 0, movimientos: 0 },
      total: 0,
    });
  });
});

let n = 0;
const mov = (
  categoriaId: string | null,
  valor: number,
  fecha: string,
  comercio?: string,
): MovimientoDeGasto => ({
  id: `t${++n}`,
  categoriaId,
  valor,
  fecha,
  comercio,
});
const MES = "2026-12";
/** Seis meses de súper: cinco compras parecidas por mes (media 20.000, σ ≈ 1.414). */
const historiaSuper = () =>
  [1, 2, 3, 4, 5, 6].flatMap((k) =>
    [18_000, 19_000, 20_000, 21_000, 22_000].map((v, i) =>
      mov("sup", v, `${mesAnterior(MES, k)}-${10 + i}`),
    ),
  );

describe("los meses", () => {
  it("resta meses cruzando el año", () => {
    expect(mesAnterior("2026-12")).toBe("2026-11");
    expect(mesAnterior("2026-01")).toBe("2025-12");
    expect(mesAnterior("2026-03", 6)).toBe("2025-09");
    expect(mesAnterior("2026-12", 12)).toBe("2025-12");
  });
});

describe("regla A: un movimiento fuera de lo normal en su categoría", () => {
  it("supera media + 2σ → anómalo, con su referencia", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...historiaSuper(), mov("sup", 60_000, "2026-12-04", " PriceSmart ")],
    }).filter((a) => a.tipo === "movimiento");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      categoriaId: "sup",
      valor: 60_000,
      media: 20_000,
      fecha: "2026-12-04",
      comercio: "PriceSmart",
    });
    expect(r[0]!.veces).toBeCloseTo(3, 10);
    // media 20.000, σ = √2.000.000 ≈ 1.414 → media + 2σ ≈ 22.828; manda el margen de 1,3 × = 26.000.
    expect(r[0]!.umbral).toBe(26_000);
  });

  it("dentro de lo normal no dice nada", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...historiaSuper(), mov("sup", 24_000, "2026-12-04")],
    });
    expect(r.filter((a) => a.tipo === "movimiento")).toEqual([]);
  });

  it("con dispersión grande manda la σ: lo que supera 1,3 × pero no 2σ no es anómalo", () => {
    const dispersos = [5_000, 10_000, 20_000, 40_000, 50_000, 55_000].map((v, i) =>
      mov("ocio", v, `2026-${String(6 + i).padStart(2, "0")}-15`),
    );
    // media 30.000, σ ≈ 19.365 → media + 2σ ≈ 68.730 (y 1,3 × la media son 39.000).
    const con = (valor: number) =>
      detectarAnomaliasDeGasto({
        mes: MES,
        movimientos: [...dispersos, mov("ocio", valor, "2026-12-03")],
      }).filter((a) => a.tipo === "movimiento");
    // 60.000 pasa de 1,3 × y de UNA σ, pero no de dos.
    expect(con(60_000)).toEqual([]);
    expect(con(70_000)).toHaveLength(1);
  });

  it("sin dispersión (el alquiler) un centavo de más no es una anomalía; 30 % más, sí", () => {
    const alquiler = [1, 2, 3, 4, 5, 6].map((k) =>
      mov("alq", 350_000, `${mesAnterior(MES, k)}-01`),
    );
    const casi = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...alquiler, mov("alq", 350_001, "2026-12-01")],
    });
    expect(casi.filter((a) => a.tipo === "movimiento")).toEqual([]);
    const sube = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...alquiler, mov("alq", 460_000, "2026-12-01")],
    });
    expect(sube.filter((a) => a.tipo === "movimiento")).toHaveLength(1);
  });

  it(`con menos de ${ANOMALIA.minMovimientos} movimientos de historia no opina`, () => {
    const pocos = [1, 2, 3, 4].map((k) => mov("gym", 25_000, `${mesAnterior(MES, k)}-05`));
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...pocos, mov("gym", 250_000, "2026-12-05")],
    });
    expect(r.filter((a) => a.tipo === "movimiento")).toEqual([]);
  });

  it("la historia es de 6 meses: lo más viejo y lo futuro no cuentan", () => {
    const viejos = [7, 8, 9, 10, 11, 12].map((k) =>
      mov("sup", 20_000, `${mesAnterior(MES, k)}-10`),
    );
    const futuros = [1, 2, 3, 4, 5].map((d) => mov("sup", 20_000, `2027-01-0${d}`));
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...viejos, ...futuros, mov("sup", 90_000, "2026-12-04")],
    });
    expect(r).toEqual([]);
  });

  it("cada categoría se mide contra sí misma, y lo que no tiene categoría no se juzga", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [
        ...historiaSuper(),
        // 60.000 sería anómalo en súper, pero es alquiler y no tiene historia.
        mov("alq", 60_000, "2026-12-01"),
        mov(null, 900_000, "2026-12-02"),
      ],
    });
    expect(r).toEqual([]);
  });
});

describe("regla B: una categoría por encima de 1,3 × su promedio de 3 meses", () => {
  const tresMeses = (cat: string, valores: [number, number, number]) =>
    valores.flatMap((v, i) => (v > 0 ? [mov(cat, v, `${mesAnterior(MES, i + 1)}-12`)] : []));

  it("supera 1,3 × → anómala, con promedio y veces", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [
        ...tresMeses("res", [90_000, 100_000, 110_000]),
        mov("res", 70_000, "2026-12-03"),
        mov("res", 80_000, "2026-12-10"),
      ],
    }).filter((a) => a.tipo === "categoria");
    expect(r).toEqual([
      {
        tipo: "categoria",
        categoriaId: "res",
        valor: 150_000,
        promedio: 100_000,
        umbral: 130_000,
        veces: 1.5,
      },
    ]);
  });

  it("justo en 1,3 × no: tiene que superarlo", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [
        ...tresMeses("res", [100_000, 100_000, 100_000]),
        mov("res", 130_000, "2026-12-03"),
      ],
    });
    expect(r.filter((a) => a.tipo === "categoria")).toEqual([]);
  });

  it("el promedio es de TRES meses: un mes sin gasto cuenta como cero", () => {
    // 120.000 + 0 + 120.000 → promedio 80.000, umbral 104.000.
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [
        ...tresMeses("ropa", [120_000, 0, 120_000]),
        mov("ropa", 110_000, "2026-12-03"),
      ],
    }).filter((a) => a.tipo === "categoria");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ promedio: 80_000, umbral: 104_000 });
  });

  it("contra un solo mes con gasto no hay «lo normal»: no opina", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...tresMeses("viaje", [0, 50_000, 0]), mov("viaje", 900_000, "2026-12-03")],
    });
    expect(r.filter((a) => a.tipo === "categoria")).toEqual([]);
  });

  it("solo miran los 3 meses anteriores: el cuarto hacia atrás no entra en el promedio", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [
        ...tresMeses("res", [100_000, 100_000, 100_000]),
        mov("res", 900_000, `${mesAnterior(MES, 4)}-12`),
        mov("res", 140_000, "2026-12-03"),
      ],
    }).filter((a) => a.tipo === "categoria");
    expect(r[0]).toMatchObject({ promedio: 100_000 });
  });
});

describe("lo que sale", () => {
  it("el piso de materialidad calla lo que no mueve la aguja", () => {
    const base = [
      ...[1, 2, 3].map((k) => mov("caf", 2_000, `${mesAnterior(MES, k)}-12`)),
      mov("caf", 3_000, "2026-12-03"),
    ];
    expect(detectarAnomaliasDeGasto({ mes: MES, movimientos: base })).toHaveLength(1);
    expect(detectarAnomaliasDeGasto({ mes: MES, movimientos: base, pisoRelevante: 5_000 })).toEqual(
      [],
    );
  });

  it("ordena por cuánto se pasó en plata, no por cuántas veces", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [
        ...[1, 2, 3].map((k) => mov("caf", 2_000, `${mesAnterior(MES, k)}-12`)),
        mov("caf", 8_000, "2026-12-03"), // 4 ×, pero ₡6.000 de más
        ...[1, 2, 3].map((k) => mov("res", 100_000, `${mesAnterior(MES, k)}-12`)),
        mov("res", 150_000, "2026-12-03"), // 1,5 ×, ₡50.000 de más
      ],
    });
    expect(r.map((a) => a.categoriaId)).toEqual(["res", "caf"]);
  });

  it("un mismo exceso puede salir por las dos reglas: son dos hechos distintos", () => {
    const r = detectarAnomaliasDeGasto({
      mes: MES,
      movimientos: [...historiaSuper(), mov("sup", 400_000, "2026-12-04")],
    });
    expect(r.map((a) => a.tipo).sort()).toEqual(["categoria", "movimiento"]);
  });

  it("sin movimientos no hay anomalías", () => {
    expect(detectarAnomaliasDeGasto({ mes: MES, movimientos: [] })).toEqual([]);
  });
});
