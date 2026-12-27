/**
 * Patrimonio · Inversiones de `/m` v2 (`lib/patrimonio-inversiones-v2`). Lo que hay que demostrar:
 * que el titular dice la ganancia sobre lo aportado como el mockup, que las dos líneas comparten
 * escala y caen donde el mockup las dibuja, que la barra reparte según lo que vale cada clase y
 * que cada posición lleva el color de la suya.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  LIENZO_DE_INVERSIONES,
  MESES_A_LA_VISTA,
  POSICIONES_A_LA_VISTA,
  cierresDeMes,
  patrimonioInversionesV2,
  type EntradaDeInversiones,
} from "../../src/app/(mobile)/m/lib/patrimonio-inversiones-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmtPct = (n: number) => n.toFixed(1).replace(".", ",");

/** Las alturas del trazo del mockup; el valor arranca igual a lo aportado y termina ₡820.000 arriba. */
const YS = [96, 93, 86, 90, 78, 72, 74, 60, 54, 44, 46, 30];
const HISTORIA = YS.map((y, i) => ({
  mes: `2026-${String(i + 1).padStart(2, "0")}`,
  valor: 6_420_000 - ((y - 30) * 820_000) / 22,
  aportado: 3_960_000 + ((5_600_000 - 3_960_000) * i) / 11,
}));
const pos = (
  id: string,
  nombre: string,
  clase: string,
  valor: number,
  aportado: number,
  sinPrecio = false,
) => ({ id, nombre, clase, valor, aportado, sinPrecio });
const POSICIONES = [
  pos("c", "Bono a tasa fija", "Renta fija", 1_050_000, 989_632),
  pos("a", "Fondo indexado global", "Renta variable", 2_950_000, 2_495_770),
  pos("d", "Acciones locales", "Renta variable", 550_000, 405_274),
  pos("b", "Pensión voluntaria", "Largo plazo", 1_870_000, 1_709_324),
];

const entrada = (o: Partial<EntradaDeInversiones> = {}): EntradaDeInversiones => ({
  valor: 6_420_000,
  aportado: 5_600_000,
  historia: HISTORIA,
  posiciones: POSICIONES,
  ...o,
});
const armar = (o: Partial<EntradaDeInversiones> = {}) =>
  patrimonioInversionesV2(entrada(o), fmt, fmtPct);
const puntosDe = (d: string) =>
  [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

describe("patrimonioInversionesV2 · el titular", () => {
  it("cuenta las posiciones y dice la ganancia sobre lo aportado, en plata y en porcentaje", () => {
    const vm = armar();
    expect(vm.ojo).toBe("4 posiciones");
    expect(vm.valor).toBe(6_420_000);
    expect(vm.veredicto).toEqual({
      texto: "+₡820.000 sobre lo aportado · +14,6 %",
      tono: "pos",
      flecha: "sube",
    });
    expect(vm.vacio).toBeNull();
  });

  it("si vale menos que lo aportado lo dice hacia abajo; si vale lo mismo, sin flecha", () => {
    expect(armar({ valor: 5_000_000 }).veredicto).toEqual({
      texto: "−₡600.000 bajo lo aportado · −10,7 %",
      tono: "neg",
      flecha: "baja",
    });
    expect(armar({ valor: 5_600_000.4 }).veredicto).toEqual({
      texto: "Igual a lo aportado",
      tono: "neutro",
      flecha: null,
    });
  });

  it("sin costo anotado no hay porcentaje que valga", () => {
    expect(armar({ aportado: 0 }).veredicto.texto).toBe("+₡6.420.000 sobre lo aportado");
  });

  it("una sola posición va en singular; dos, ya en plural", () => {
    expect(armar({ posiciones: [POSICIONES[0]!] }).ojo).toBe("1 posición");
    expect(armar({ posiciones: POSICIONES.slice(0, 2) }).ojo).toBe("2 posiciones");
  });

  it("sin posiciones no hay tarjetas: se invita a registrar la primera", () => {
    const vm = armar({ valor: 0, aportado: 0, historia: [], posiciones: [] });
    expect(vm.ojo).toBe("Sin inversiones");
    expect(vm.valor).toBe(0);
    expect(vm.veredicto).toEqual({
      texto: "Todavía no hay inversiones registradas",
      tono: "neutro",
      flecha: null,
    });
    expect(vm.frenteAAportes).toBeNull();
    expect(vm.enQueEsta).toBeNull();
    expect(vm.vacio).toEqual({
      titulo: "Empezá por la primera",
      nota: "Registrá una inversión y acá vas a ver cuánto vale frente a lo que aportaste.",
    });
  });
});

describe("patrimonioInversionesV2 · valor frente a aportes", () => {
  const f = armar().frenteAAportes!;
  const t = f.trazo!;
  const { x0, x1, tope, base } = LIENZO_DE_INVERSIONES;

  it("doce meses caen en las doce columnas del mockup, de borde a borde", () => {
    const xs = puntosDe(t.valor).map(([x]) => Math.round(x));
    expect(xs).toEqual([6, 34, 62, 90, 117, 145, 173, 201, 229, 256, 284, 312]);
    expect(puntosDe(t.aportado).map(([x]) => x)).toEqual(puntosDe(t.valor).map(([x]) => x));
  });

  it("el valor pasa por las alturas del mockup y termina con su punto", () => {
    expect(puntosDe(t.valor).map(([, y]) => y)).toEqual(YS);
    expect(t.punto).toEqual({ x: x1, y: 30 });
    expect(t.area).toBe(`${t.valor}L${x1} ${base}L${x0} ${base}Z`);
  });

  it("lo aportado comparte la escala: arranca junto al valor y termina 22 px abajo", () => {
    const ys = puntosDe(t.aportado).map(([, y]) => y);
    expect(ys[0]).toBe(96);
    expect(ys.at(-1)).toBe(52);
    // Sube parejo: es una recta, como la del mockup.
    for (let i = 1; i < ys.length; i += 1) expect(ys[i - 1]! - ys[i]!).toBeCloseTo(4, 5);
  });

  it("se dice con palabras, y la nota pone en plata la distancia entre las líneas", () => {
    expect(t.descripcion).toBe("Doce meses: el valor termina por encima de lo aportado");
    expect(f.nota).toBe("La distancia entre las dos líneas es lo que ganaste: ₡820.000.");
  });

  it("mira solo los últimos doce meses, aunque haya más", () => {
    expect(MESES_A_LA_VISTA).toBe(12);
    const largo = [{ mes: "2025-12", valor: 1, aportado: 1 }, ...HISTORIA];
    const corto = armar({ historia: largo }).frenteAAportes!.trazo!;
    expect(puntosDe(corto.valor)).toHaveLength(12);
    // El punto viejo (₡1) habría aplastado la escala: no entra.
    expect(puntosDe(corto.valor).map(([, y]) => y)).toEqual(YS);
  });

  it("con menos meses lo dice con su número, y el trazo sigue de borde a borde", () => {
    const tres = armar({ historia: HISTORIA.slice(-3) }).frenteAAportes!.trazo!;
    expect(tres.descripcion).toBe("Tres meses: el valor termina por encima de lo aportado");
    expect(puntosDe(tres.valor).map(([x]) => x)).toEqual([x0, 159, x1]);
    const dos = armar({ historia: HISTORIA.slice(-2) }).frenteAAportes!.trazo!;
    expect(dos.descripcion).toMatch(/^Dos meses: /);
  });

  it("con un solo mes no hay trazo: lo dice, y no hay líneas que explicar", () => {
    const f1 = armar({ historia: HISTORIA.slice(-1) }).frenteAAportes!;
    expect(f1.trazo).toBeNull();
    expect(f1.nota).toBe(
      "Todavía no hay historia para dibujar: las dos líneas aparecen con el segundo mes de registro.",
    );
    expect(armar({ historia: [] }).frenteAAportes!.trazo).toBeNull();
  });

  it("si termina abajo o igual, lo dicen el dibujo y la nota", () => {
    const abajo = HISTORIA.map((p, i) =>
      i === HISTORIA.length - 1 ? { ...p, valor: 5_000_000 } : p,
    );
    const neg = armar({ valor: 5_000_000, historia: abajo }).frenteAAportes!;
    expect(neg.trazo!.descripcion).toBe("Doce meses: el valor termina por debajo de lo aportado");
    expect(neg.nota).toBe("La distancia entre las dos líneas es lo que vas perdiendo: ₡600.000.");

    const igual = HISTORIA.map((p) => ({ ...p, valor: p.aportado }));
    const cero = armar({ valor: 5_600_000, historia: igual }).frenteAAportes!;
    expect(cero.trazo!.descripcion).toBe("Doce meses: el valor termina igual que lo aportado");
    expect(cero.nota).toBe("Las dos líneas terminan juntas: vale lo mismo que aportaste.");
    expect(cero.trazo!.aportado).toBe(cero.trazo!.valor);
    // Unos céntimos de diferencia no son ni ganancia ni pérdida.
    const casi = HISTORIA.map((p) => ({ ...p, valor: p.aportado + 0.3 }));
    expect(armar({ valor: 5_600_000.3, historia: casi }).frenteAAportes!.trazo!.descripcion).toBe(
      "Doce meses: el valor termina igual que lo aportado",
    );
  });

  it("si nada varió, las líneas van rectas y dentro del lienzo", () => {
    const plano = HISTORIA.map((p) => ({ ...p, valor: 2_000_000, aportado: 2_000_000 }));
    const recto = armar({ valor: 2_000_000, aportado: 2_000_000, historia: plano });
    const ys = puntosDe(recto.frenteAAportes!.trazo!.valor).map(([, y]) => y);
    expect(new Set(ys).size).toBe(1);
    expect(ys[0]).toBeGreaterThan(tope);
    expect(ys[0]).toBeLessThan(base);
  });

  it("si lo aportado va siempre por encima del valor, tampoco se sale: la escala es de las dos", () => {
    const perdiendo = HISTORIA.map((p) => ({ ...p, valor: p.aportado * 0.4 }));
    const tr = armar({ valor: 2_240_000, historia: perdiendo }).frenteAAportes!.trazo!;
    const ys = puntosDe(tr.aportado).map(([, y]) => y);
    // El aporte más alto es el máximo de las dos series: cae donde el mockup pone el máximo.
    expect(Math.min(...ys)).toBe(30);
    for (const y of ys) expect(y).toBeGreaterThanOrEqual(tope);
  });

  it("ningún punto sale del lienzo, tampoco con pérdidas grandes", () => {
    const loco = HISTORIA.map((p, i) => ({ ...p, valor: i % 2 ? 900_000_000 : 1_000 }));
    const tr = armar({ historia: loco }).frenteAAportes!.trazo!;
    for (const [x, y] of [...puntosDe(tr.valor), ...puntosDe(tr.aportado)]) {
      expect(x).toBeGreaterThanOrEqual(x0);
      expect(x).toBeLessThanOrEqual(x1);
      expect(y).toBeGreaterThanOrEqual(tope);
      expect(y).toBeLessThanOrEqual(base);
    }
  });
});

describe("patrimonioInversionesV2 · en qué está", () => {
  const q = armar().enQueEsta!;

  it("la barra va de la clase mayor a la menor, con los colores y los anchos del mockup", () => {
    expect(q.tramos).toEqual([
      { etiqueta: "Renta variable", ancho: 54.5, color: "var(--c1)" },
      { etiqueta: "Largo plazo", ancho: 29.1, color: "var(--c2)" },
      { etiqueta: "Renta fija", ancho: 16.4, color: "var(--c3)" },
    ]);
    expect(q.descripcion).toBe("Renta variable 55 %, Largo plazo 29 %, Renta fija 16 %");
    expect(q.tramos.reduce((s, t) => s + t.ancho, 0)).toBeCloseTo(100, 5);
  });

  it("las posiciones van de la mayor a la menor, cada una con el color de su clase", () => {
    expect(q.posiciones).toEqual([
      {
        id: "a",
        nombre: "Fondo indexado global",
        detalle: "Renta variable · 46 %",
        color: "var(--c1)",
        monto: "₡2.950.000",
        rendimiento: { texto: "+18,2 %", tono: "pos" },
      },
      {
        id: "b",
        nombre: "Pensión voluntaria",
        detalle: "Largo plazo · 29 %",
        color: "var(--c2)",
        monto: "₡1.870.000",
        rendimiento: { texto: "+9,4 %", tono: "pos" },
      },
      {
        id: "c",
        nombre: "Bono a tasa fija",
        detalle: "Renta fija · 16 %",
        color: "var(--c3)",
        monto: "₡1.050.000",
        rendimiento: { texto: "+6,1 %", tono: "pos" },
      },
      {
        id: "d",
        nombre: "Acciones locales",
        detalle: "Renta variable · 9 %",
        color: "var(--c1)",
        monto: "₡550.000",
        rendimiento: { texto: "+35,7 %", tono: "pos" },
      },
    ]);
  });

  it("con más de tres ofrece verlas todas; con tres o menos, no hace falta", () => {
    expect(POSICIONES_A_LA_VISTA).toBe(3);
    expect(q.verTodas).toBe("Ver las 4");
    expect(armar({ posiciones: POSICIONES.slice(0, 3) }).enQueEsta!.verTodas).toBeNull();
  });

  it("el rendimiento dice si pierde, si no se movió, si no hay precio o si no hay costo", () => {
    const vm = armar({
      posiciones: [
        pos("p", "Pierde", "A", 900, 1_000),
        pos("q", "Quieta", "A", 1_000.4, 1_000),
        pos("s", "Sin precio", "A", 500, 500, true),
        pos("r", "Regalada", "A", 300, 0),
      ],
    });
    expect(vm.enQueEsta!.posiciones.map((p) => [p.id, p.rendimiento])).toEqual([
      ["q", { texto: "0,0 %", tono: "neutro" }],
      ["p", { texto: "−10,0 %", tono: "neg" }],
      ["s", { texto: "Sin precio hoy", tono: "neutro" }],
      ["r", null],
    ]);
  });

  it("con más clases que colores, las menores van juntas en el último", () => {
    const seis = ["A", "B", "C", "D", "E", "F"].map((c, i) =>
      pos(c, `Posición ${c}`, c, 600 - i * 100, 100),
    );
    const vm = armar({ posiciones: seis }).enQueEsta!;
    expect(vm.tramos.map((t) => [t.etiqueta, t.color])).toEqual([
      ["A", "var(--c1)"],
      ["B", "var(--c2)"],
      ["C", "var(--c3)"],
      ["D", "var(--c4)"],
      ["Otras clases", "var(--c6)"],
    ]);
    // E (200) y F (100) de 2.100: 14,3 %.
    expect(vm.tramos.at(-1)!.ancho).toBe(14.3);
    expect(vm.posiciones.map((p) => p.color).slice(-2)).toEqual(["var(--c6)", "var(--c6)"]);
    expect(vm.descripcion).toContain("Otras clases 14 %");

    // Con cinco justas, cada una tiene su color.
    const cinco = armar({ posiciones: seis.slice(0, 5) }).enQueEsta!;
    expect(cinco.tramos.map((t) => t.etiqueta)).toEqual(["A", "B", "C", "D", "E"]);
    expect(cinco.tramos.at(-1)!.color).toBe("var(--c6)");
  });

  it("una clase en cero no ocupa lugar en la barra; si todo vale cero no hay barra", () => {
    const vm = armar({
      posiciones: [pos("a", "Vale", "A", 1_000, 800), pos("z", "Nada", "Z", 0, 100)],
    }).enQueEsta!;
    expect(vm.tramos).toEqual([{ etiqueta: "A", ancho: 100, color: "var(--c1)" }]);
    expect(vm.posiciones[1]).toMatchObject({ detalle: "Z · 0 %", color: "var(--c2)" });

    const nada = armar({ posiciones: [pos("z", "Nada", "Z", 0, 100)] }).enQueEsta!;
    expect(nada.tramos).toEqual([]);
    expect(nada.descripcion).toBe("");
    expect(nada.posiciones[0]!.detalle).toBe("Z · 0 %");
  });
});

describe("cierresDeMes · de las fotos diarias a un punto por mes", () => {
  const hoy = { mes: "2026-12", valor: 900, aportado: 700 };
  const foto = (fecha: string, valor: number, aportado: number) => ({ fecha, valor, aportado });

  it("de cada mes queda la última foto, en orden, y el mes en curso va con las cifras de hoy", () => {
    expect(
      cierresDeMes(
        [
          foto("2026-11-30", 800, 650),
          foto("2026-10-15", 500, 450),
          foto("2026-10-31", 600, 500),
          foto("2026-11-02", 700, 600),
          foto("2026-12-03", 1, 1),
        ],
        hoy,
      ),
    ).toEqual([
      { mes: "2026-10", valor: 600, aportado: 500 },
      { mes: "2026-11", valor: 800, aportado: 650 },
      hoy,
    ]);
  });

  it("las fotos de una misma fecha (una por persona del hogar) se suman", () => {
    expect(cierresDeMes([foto("2026-11-30", 800, 650), foto("2026-11-30", 200, 150)], hoy)).toEqual(
      [{ mes: "2026-11", valor: 1_000, aportado: 800 }, hoy],
    );
  });

  it("sin fotos queda solo hoy; una foto con fecha futura no entra", () => {
    expect(cierresDeMes([], hoy)).toEqual([hoy]);
    expect(cierresDeMes([foto("2027-01-01", 5, 5)], hoy)).toEqual([hoy]);
  });
});

describe("la pantalla y su cableado", () => {
  const leer = (ruta: string) => {
    try {
      return readFileSync(ruta, "utf8");
    } catch {
      return "";
    }
  };
  const componente = leer("src/app/(mobile)/m/components/v2/patrimonio-inversiones-v2.tsx");
  const renglon = leer("src/app/(mobile)/m/components/v2/posicion-v2.tsx");
  const hoja = leer("src/app/(mobile)/m/components/v2/ver-las-posiciones-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/inversiones/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/patrimonio-inversiones-datos.ts");

  it("toda clase es del mockup portado (`mk-`); la pantalla es de servidor y sin librería de gráficos", () => {
    for (const fuente of [componente, renglon, hoja]) {
      expect(fuente).not.toBe("");
      expect(fuente).not.toMatch(/className="(?!mk-)/);
      expect(fuente).not.toMatch(/recharts|components\/charts/);
    }
    expect(componente).not.toContain('"use client"');
    expect(renglon).not.toContain('"use client"');
    expect(hoja).toContain('"use client"');
  });

  it("los textos y los trazos fijos del mockup están, tal cual", () => {
    for (const texto of [
      "Valor de tus inversiones",
      "Valor frente a aportes",
      "Aportado",
      "En qué está",
      'd="M0 20H318M0 65H318M0 110H318"',
      'padding: "14px 16px 6px"',
    ])
      expect(componente).toContain(texto);
    // Lo aportado va punteado en el dibujo fijo; el valor, en el que se revela.
    expect(componente.indexOf('className="mk-ld"')).toBeLessThan(
      componente.indexOf('className="mk-rv"'),
    );
    expect(componente.indexOf('className="mk-rv"')).toBeLessThan(
      componente.indexOf('className="mk-ln"'),
    );
  });

  it("la tarjeta muestra las primeras; la hoja, todas, con el mismo renglón", () => {
    expect(componente).toContain("q.posiciones.slice(0, POSICIONES_A_LA_VISTA)");
    expect(hoja).toContain("posiciones.map(");
    expect(hoja).not.toContain(".slice(");
    for (const fuente of [componente, hoja]) expect(fuente).toContain("<PosicionRenglonV2");
  });

  it("con la bandera apagada la página es la de siempre; lo demás queda a un toque", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina).toContain("hrefAdministrar={`${RUTA}?administrar=1`}");
    expect(componente).toContain("Administrar inversiones");
  });

  it("los datos se componen de lo que ya calcula la app; el aporte del mes se registra antes de leer", () => {
    for (const servicio of [
      "getPortfolioReport()",
      'getSnapshotHistory("1Y")',
      "totalPortfolioValue",
      "totalCostBasis",
      "holdingsWithPerformance",
      "categoryFromAssetType(",
    ])
      expect(datos).toContain(servicio);
    expect(datos.indexOf("ensureMonthlyContributions()")).toBeGreaterThan(-1);
    expect(datos.indexOf("ensureMonthlyContributions()")).toBeLessThan(
      datos.indexOf("getPortfolioReport()"),
    );
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});

describe("patrimonioInversionesV2 · la hora del precio", () => {
  it("la posición con precio viejo lleva su hora y conserva el rendimiento; las demás, nada", () => {
    const vm = armar({
      posiciones: [
        { ...pos("a", "ETF sintético", "Renta variable", 1_100, 1_000), precioConHora: "Precio del 26 dic, 14:05" },
        pos("b", "Otra", "Renta variable", 500, 500),
      ],
    });
    const [a, b] = vm.enQueEsta!.posiciones;
    expect(a).toMatchObject({
      rendimiento: { texto: "+10,0 %", tono: "pos" },
      precioConHora: "Precio del 26 dic, 14:05",
    });
    expect(b).not.toHaveProperty("precioConHora");
  });
});
