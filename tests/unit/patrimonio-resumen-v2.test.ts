/**
 * Patrimonio · Resumen de `/m` v2 (`lib/patrimonio-resumen-v2`). Lo que hay que demostrar: que el
 * titular dice el cambio del mes como el mockup, que el trazo cae donde el mockup lo dibuja y
 * nunca sale del lienzo, y que la composición reparte la barra según lo que vale cada clase.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  LIENZO_DE_PATRIMONIO,
  patrimonioResumenV2,
} from "../../src/app/(mobile)/m/lib/patrimonio-resumen-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmtPct = (n: number) => n.toFixed(1).replace(".", ",");

/** Doce cierres de 2026, de ₡17 M a los ₡19.145.000 del mockup. */
const NETOS = [17.0, 17.13, 17.26, 17.2, 17.52, 17.71, 17.84, 18.1, 18.23, 18.62, 18.82, 19.145];
const HISTORIA = NETOS.map((m, i) => ({
  mes: `2026-${String(i + 1).padStart(2, "0")}`,
  neto: Math.round(m * 1_000_000),
}));
const CLASES = [
  { etiqueta: "Efectivo y cuentas", valor: 1_240_000 },
  { etiqueta: "Ahorro en metas y fondos", valor: 8_475_000 },
  { etiqueta: "Inversiones", valor: 6_420_000 },
  { etiqueta: "Vehículo", valor: 7_500_000 },
];

type Entrada = Parameters<typeof patrimonioResumenV2>[0];
const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  neto: 19_145_000,
  activos: 23_635_000,
  deudas: 4_490_000,
  cambio: 312_000,
  historia: HISTORIA,
  clases: CLASES,
  ...o,
});
const armar = (o: Partial<Entrada> = {}) => patrimonioResumenV2(entrada(o), fmt, fmtPct);
const puntosDe = (d: string) =>
  [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

describe("patrimonioResumenV2 · el titular", () => {
  it("dice lo que cambió este mes, en plata y en porcentaje del cierre anterior", () => {
    const vm = armar();
    expect(vm.neto).toBe(19_145_000);
    expect(vm.veredicto).toEqual({
      texto: "+₡312.000 este mes · +1,7 %",
      tono: "pos",
      flecha: "sube",
    });
  });

  it("si bajó, va en negativo con el menos tipográfico", () => {
    expect(armar({ cambio: -200_000 }).veredicto).toEqual({
      texto: "−₡200.000 este mes · −1,0 %",
      tono: "neg",
      flecha: "baja",
    });
  });

  it("sin cierre anterior no compara; sin cambio lo dice; sin base no inventa un porcentaje", () => {
    expect(armar({ cambio: null }).veredicto).toEqual({
      texto: "Primer mes con registro",
      tono: "neutro",
      flecha: null,
    });
    expect(armar({ cambio: 0.4 }).veredicto.texto).toBe("Sin cambios este mes");
    // Todo el patrimonio apareció este mes: no había nada contra qué medir un porcentaje.
    expect(armar({ neto: 500_000, cambio: 500_000 }).veredicto.texto).toBe("+₡500.000 este mes");
    expect(armar({ neto: 100_000, cambio: 300_000 }).veredicto.texto).toBe("+₡300.000 este mes");
  });
});

describe("patrimonioResumenV2 · cómo ha crecido", () => {
  const vm = armar();
  const anio = vm.rangos.find((r) => r.id === "1a")!.grafico!;
  const { x0, x1, tope, base } = LIENZO_DE_PATRIMONIO;

  it("tres rangos con los rótulos del mockup, y arranca en un año", () => {
    expect(vm.rangos.map((r) => [r.id, r.etiqueta])).toEqual([
      ["6m", "6 M"],
      ["1a", "1 A"],
      ["todo", "Todo"],
    ]);
    expect(vm.rangoInicial).toBe("1a");
  });

  it("doce cierres caen en las doce columnas del mockup, de borde a borde", () => {
    const xs = puntosDe(anio.linea).map(([x]) => Math.round(x));
    expect(xs).toEqual([6, 34, 62, 90, 117, 145, 173, 201, 229, 256, 284, 312]);
  });

  it("el más bajo queda sobre la base y el más alto bajo el tope, con el aire del mockup", () => {
    const ys = puntosDe(anio.linea).map(([, y]) => y);
    // El mockup dibuja el primer punto en 96 y el último en 30.
    expect(ys[0]).toBe(96.7);
    expect(ys.at(-1)).toBe(30);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(tope);
      expect(y).toBeLessThanOrEqual(base);
    }
    expect(anio.punto).toEqual({ x: x1, y: 30 });
    expect(anio.area).toBe(`${anio.linea}L${x1} ${base}L${x0} ${base}Z`);
  });

  it("el dibujo se dice con palabras, y el eje reparte cinco meses con el último marcado", () => {
    expect(anio.descripcion).toBe(
      "Patrimonio neto de los últimos doce meses: sube de ₡17.000.000 a ₡19.145.000",
    );
    expect(anio.eje).toEqual([
      { texto: "Ene", ultimo: false },
      { texto: "Abr", ultimo: false },
      { texto: "Jul", ultimo: false },
      { texto: "Oct", ultimo: false },
      { texto: "Dic", ultimo: true },
    ]);
  });

  it("seis meses mira los últimos seis; «Todo», el registro entero con el año en el eje", () => {
    const seis = vm.rangos[0]!.grafico!;
    expect(puntosDe(seis.linea)).toHaveLength(6);
    expect(seis.descripcion).toBe(
      "Patrimonio neto de los últimos seis meses: sube de ₡17.840.000 a ₡19.145.000",
    );
    expect(seis.eje.map((e) => e.texto)).toEqual(["Jul", "Set", "Nov", "Dic"]);

    const largo = [
      ...Array.from({ length: 8 }, (_, i) => ({
        mes: `2025-${String(i + 5).padStart(2, "0")}`,
        neto: 15_000_000 + i * 100_000,
      })),
      ...HISTORIA,
    ];
    const todo = armar({ historia: largo }).rangos[2]!.grafico!;
    expect(puntosDe(todo.linea)).toHaveLength(20);
    expect(todo.eje.map((e) => e.texto)).toEqual([
      "May 25",
      "Oct 25",
      "Mar 26",
      "Ago 26",
      "Dic 26",
    ]);
    expect(todo.descripcion).toContain("de todo el registro: sube de ₡15.000.000");
    // Y «1 A» sigue mirando solo los últimos doce.
    expect(puntosDe(armar({ historia: largo }).rangos[1]!.grafico!.linea)).toHaveLength(12);
  });

  it("un año que cruza de diciembre a enero no necesita el año en el eje", () => {
    const cruzando = HISTORIA.map((p, i) => ({
      ...p,
      mes: i < 10 ? `2026-${String(i + 3).padStart(2, "0")}` : `2027-0${i - 9}`,
    }));
    expect(armar({ historia: cruzando }).rangos[1]!.grafico!.eje.map((e) => e.texto)).toEqual([
      "Mar",
      "Jun",
      "Set",
      "Dic",
      "Feb",
    ]);
  });

  it("el rótulo anterior al último se omite si le queda pegado", () => {
    // Once cierres: irían en 0, 3, 6 y 9, pero el 9 queda a un paso del último (10).
    const once = armar({ historia: HISTORIA.slice(1) }).rangos[1]!.grafico!;
    expect(once.eje.map((e) => e.texto)).toEqual(["Feb", "May", "Ago", "Dic"]);
  });

  it("con un solo cierre no hay trazo; con dos, sí", () => {
    expect(armar({ historia: HISTORIA.slice(-1) }).rangos.map((r) => r.grafico)).toEqual([
      null,
      null,
      null,
    ]);
    const dos = armar({ historia: HISTORIA.slice(-2) }).rangos[1]!.grafico!;
    expect(puntosDe(dos.linea).map(([x]) => x)).toEqual([x0, x1]);
    expect(dos.eje).toEqual([
      { texto: "Nov", ultimo: false },
      { texto: "Dic", ultimo: true },
    ]);
  });

  it("si baja lo dice; si no se movió, el trazo va recto y dentro del lienzo", () => {
    const baja = armar({
      historia: [...HISTORIA].reverse().map((p, i) => ({ ...p, mes: HISTORIA[i]!.mes })),
    });
    expect(baja.rangos[1]!.grafico!.descripcion).toContain("baja de ₡19.145.000 a ₡17.000.000");
    const plano = armar({
      historia: HISTORIA.map((p) => ({ ...p, neto: 5_000_000 })),
    }).rangos[1]!.grafico!;
    expect(plano.descripcion).toBe(
      "Patrimonio neto de los últimos doce meses: se mantiene en ₡5.000.000",
    );
    const ys = new Set(puntosDe(plano.linea).map(([, y]) => y));
    expect(ys.size).toBe(1);
    expect([...ys][0]!).toBeGreaterThan(tope);
    expect([...ys][0]!).toBeLessThan(base);
  });
});

describe("patrimonioResumenV2 · de qué está hecho", () => {
  const c = armar().composicion!;

  it("de la clase mayor a la menor, con los colores y los anchos del mockup", () => {
    expect(c.activos).toBe("Activos ₡23.635.000");
    expect(c.tramos).toEqual([
      {
        etiqueta: "Ahorro en metas y fondos",
        monto: "₡8.475.000",
        ancho: 35.9,
        color: "var(--c1)",
        href: null,
      },
      { etiqueta: "Vehículo", monto: "₡7.500.000", ancho: 31.7, color: "var(--c4)", href: null },
      {
        etiqueta: "Inversiones",
        monto: "₡6.420.000",
        ancho: 27.2,
        color: "var(--c2)",
        href: "/m/inversiones",
      },
      {
        etiqueta: "Efectivo y cuentas",
        monto: "₡1.240.000",
        ancho: 5.2,
        color: "var(--c3)",
        href: null,
      },
    ]);
    expect(c.descripcion).toBe(
      "Ahorro en metas y fondos 36 %, Vehículo 32 %, Inversiones 27 %, Efectivo y cuentas 5 %",
    );
  });

  it("las deudas van aparte, en negativo; sin deudas no hay renglón", () => {
    expect(c.deudas).toBe("−₡4.490.000");
    expect(armar({ deudas: 0 }).composicion!.deudas).toBeNull();
  });

  it("una clase en cero no ocupa lugar; los colores vuelven a empezar", () => {
    const vm = armar({
      clases: [
        ...CLASES,
        { etiqueta: "Arte", valor: 0 },
        { etiqueta: "Negocio", valor: 900_000 },
        { etiqueta: "Otros", valor: 100_000 },
      ],
    });
    expect(vm.composicion!.tramos.map((t) => [t.etiqueta, t.color])).toEqual([
      ["Ahorro en metas y fondos", "var(--c1)"],
      ["Vehículo", "var(--c4)"],
      ["Inversiones", "var(--c2)"],
      ["Efectivo y cuentas", "var(--c3)"],
      ["Negocio", "var(--c6)"],
      ["Otros", "var(--c1)"],
    ]);
  });

  it("sin activos ni deudas no hay tarjeta; solo con deudas, sí", () => {
    expect(armar({ clases: [], deudas: 0 }).composicion).toBeNull();
    expect(armar({ clases: [], activos: 0 }).composicion).toMatchObject({
      tramos: [],
      deudas: "−₡4.490.000",
    });
  });
});

describe("la pantalla y su cableado", () => {
  const existe = (ruta: string) => {
    try {
      return readFileSync(ruta, "utf8");
    } catch {
      return "";
    }
  };
  const componente = existe("src/app/(mobile)/m/components/v2/patrimonio-resumen-v2.tsx");
  const crecido = existe("src/app/(mobile)/m/components/v2/como-ha-crecido-v2.tsx");
  const pagina = existe("src/app/(mobile)/m/(app)/patrimonio/page.tsx");
  const datos = existe("src/app/(mobile)/m/lib/patrimonio-resumen-datos.ts");

  it("toda clase es del mockup portado (`mk-`); la pantalla es de servidor y sin librería de gráficos", () => {
    for (const fuente of [componente, crecido]) {
      expect(fuente).not.toBe("");
      expect(fuente).not.toMatch(/className="(?!mk-)/);
      expect(fuente).not.toMatch(/recharts|components\/charts/);
    }
    expect(componente).not.toContain('"use client"');
    expect(crecido).toContain('"use client"');
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of ["Lo que tenés menos lo que debés", "Patrimonio neto", "De qué está hecho"])
      expect(componente).toContain(texto);
    expect(crecido).toContain("Cómo ha crecido");
    expect(crecido).toContain('d="M0 20H318M0 65H318M0 110H318"');
  });

  it("con la bandera apagada la página es la de siempre; y el cierre del mes se sigue anotando", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(componente).toContain("Administrar patrimonio");
    expect(datos).toContain("ensureCurrentNetWorthSnapshot(");
    expect(datos.indexOf("ensureCurrentNetWorthSnapshot(")).toBeLessThan(
      datos.indexOf("getNetWorthHistory("),
    );
  });

  it("los datos se componen de lo que ya calcula la app; nada se decide de nuevo", () => {
    for (const servicio of ["getRichLifeSummary()", "wealthVelocity", "assetsByClass"])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});

describe("«Cómo ha crecido» se explora cierre por cierre", () => {
  it("cada cierre del rango con su mes y su neto, sobre el trazo", () => {
    for (const r of armar().rangos) {
      if (!r.grafico) continue;
      const ultimo = r.grafico.explorar.at(-1)!;
      expect(ultimo.texto).toMatch(/^\w{3}( \d\d)? · ₡[\d.]+$/);
      expect(ultimo.izquierda).toBeCloseTo((r.grafico.punto.x / 318) * 100, 1);
      expect(ultimo.arriba).toBeCloseTo((r.grafico.punto.y / 120) * 100, 1);
    }
  });
});
