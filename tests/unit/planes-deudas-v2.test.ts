/**
 * Planes · Deudas de `/m` v2 (`lib/planes-deudas-v2`). Lo que hay que demostrar: que con las dos
 * deudas del mockup la pantalla dice lo que el mockup dice (libre en junio de 2028, la tarjeta sale
 * en agosto de 2027; los meses de ventaja son los que da la cuenta: seis, no los cinco que el
 * mockup escribió a mano), que el gráfico cae dentro de su
 * lienzo, y que una deuda que no baja no promete una fecha.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  orderDebts,
  simulateStrategy,
  type DebtInput,
} from "@/modules/control/engine/debt-strategy";

import {
  LIENZO_DE_DEUDAS,
  planesDeudasV2,
  soloLosMinimos,
} from "../../src/app/(mobile)/m/lib/planes-deudas-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmtTasa = (n: number) => String(n).replace(".", ",");
const HOY = "2026-12-18";

type Deuda = DebtInput & { original: number | null; minimo: number };
/** Las dos deudas del mockup: lo que se paga hoy es el mínimo de cada una. */
const TARJETA: Deuda = {
  id: "tarjeta",
  name: "Tarjeta de crédito",
  balance: 640_000,
  apr: 38,
  minPayment: 95_000,
  minimo: 95_000,
  original: 1_200_000,
};
const CARRO: Deuda = {
  id: "carro",
  name: "Préstamo del carro",
  balance: 3_850_000,
  apr: 12.5,
  minPayment: 185_000,
  minimo: 185_000,
  original: 6_000_000,
};

/** Arma la pantalla como la arma el cargador: el plan con rodada, los mínimos cada uno por su lado. */
function armar(deudas: Deuda[] = [TARJETA, CARRO], hoyISO = HOY) {
  const orden = orderDebts(deudas, "avalancha") as Deuda[];
  const plan = simulateStrategy(orden, "avalancha", 0);
  return planesDeudasV2(
    {
      hoyISO,
      metodo: "avalancha",
      deudas: orden.map((d) => ({
        id: d.id,
        nombre: d.name,
        saldo: d.balance,
        original: d.original,
        tasa: d.apr,
        cuota: d.minPayment,
      })),
      plan: { ...plan, salidas: plan.payoffOrder.map((p) => ({ id: p.id, mes: p.monthPaid })) },
      minimos: soloLosMinimos(
        orden.map((d) => simulateStrategy([{ ...d, minPayment: d.minimo }], "avalancha", 0)),
      ),
    },
    fmt,
    fmtTasa,
  );
}

describe("planesDeudasV2 · las dos deudas del mockup", () => {
  const vm = armar();

  it("la cabecera cuenta las deudas y lo que se debe", () => {
    expect(vm.ojo).toBe("2 deudas · ₡4.490.000");
    expect(armar([CARRO]).ojo).toBe("1 deuda · ₡3.850.000");
  });

  it("libre en junio de 2028, antes que pagando solo los mínimos (la cuenta da seis meses)", () => {
    expect(vm.libreEn).toBe("Jun 2028");
    expect(vm.veredicto).toEqual({
      texto: "6 meses antes que pagando solo los mínimos",
      tono: "pos",
    });
  });

  it("cada deuda dice su orden, su tasa, su cuota y cuándo sale; la primera va marcada", () => {
    expect(vm.deudas).toEqual([
      {
        id: "tarjeta",
        nombre: "Tarjeta de crédito",
        saldo: "₡640.000",
        pagado: 47,
        color: "var(--c5)",
        orden: "1.º · 38 % anual",
        primera: true,
        detalle: "₡95.000 al mes · sale en ago 2027",
      },
      {
        id: "carro",
        nombre: "Préstamo del carro",
        saldo: "₡3.850.000",
        pagado: 36,
        color: "var(--c2)",
        orden: "2.º · 12,5 % anual",
        primera: false,
        detalle: "₡185.000 al mes · sale en jun 2028",
      },
    ]);
  });

  it("el gráfico dice con palabras lo que dibuja, y el eje marca dónde termina el plan", () => {
    const g = vm.grafico!;
    expect(g.descripcion).toBe(
      "Saldo total: con tu plan llega a cero en junio de 2028; con los mínimos, en diciembre de 2028",
    );
    expect(g.eje).toEqual([
      { texto: "Dic 26", fin: false },
      { texto: "Ago 27", fin: false },
      { texto: "Jun 28", fin: true },
      { texto: "Dic 28", fin: false },
    ]);
    expect(g.nota).toBe(
      "En agosto de 2027 sale «Tarjeta de crédito» y su pago pasa completo a «Préstamo del carro».",
    );
  });

  it("el trazo arranca en el saldo de hoy, termina en cero y nunca sale del lienzo", () => {
    const g = vm.grafico!;
    const { x0, x1, tope, base } = LIENZO_DE_DEUDAS;
    const puntos = [...g.linea.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
    expect(puntos[0]).toEqual([x0, tope]);
    // El plan termina en el mes 18 de un eje de 24: 6 + 306 × 18 ÷ 24.
    expect(puntos.at(-1)).toEqual([235.5, base]);
    for (const [x, y] of puntos) {
      expect(x).toBeGreaterThanOrEqual(x0);
      expect(x).toBeLessThanOrEqual(x1);
      expect(y).toBeGreaterThanOrEqual(tope);
      expect(y).toBeLessThanOrEqual(base);
    }
    // El saldo solo baja.
    for (let i = 1; i < puntos.length; i++)
      expect(puntos[i]![1]).toBeGreaterThanOrEqual(puntos[i - 1]![1]!);
    expect(g.area).toBe(`${g.linea}L${x0} ${base}Z`);
  });

  it("marca donde sale la primera deuda y donde termina el plan, como el mockup", () => {
    const [primera, fin] = vm.grafico!.puntos;
    // La tarjeta sale en el mes 8: x = 6 + 306 × 8 ÷ 24 = 108, igual que en el mockup.
    expect(primera).toMatchObject({ x: 108, r: 4 });
    expect(fin).toEqual({ x: 235.5, y: 110, r: 5 });
  });

  it("los mínimos se dibujan desde donde se separan del plan, y terminan más tarde", () => {
    const xs = [...vm.grafico!.minimos!.matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
    // Hasta que sale la tarjeta (mes 8) los dos caminos son el mismo.
    expect(xs[0]).toBe(108);
    // Los mínimos terminan en el mes 24, el final del eje.
    expect(xs.at(-1)).toBe(312);
    // Y no vuelven atrás: solo se dibuja lo que viene después de separarse.
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
    // Y arrancan SOBRE el trazo del plan, en el punto donde sale la tarjeta.
    const [primera] = vm.grafico!.puntos;
    expect(vm.grafico!.minimos!.startsWith(`M${primera!.x} ${primera!.y}L`)).toBe(true);
  });
});

describe("planesDeudasV2 · los otros casos", () => {
  it("con una sola deuda no hay a quién pasarle la cuota: ni nota ni punto intermedio", () => {
    const vm = armar([CARRO]);
    expect(vm.veredicto).toEqual({
      texto: "El mismo plazo que pagando los mínimos",
      tono: "info",
    });
    expect(vm.grafico).toMatchObject({ minimos: null, nota: null });
    expect(vm.grafico!.puntos).toHaveLength(1);
    expect(vm.grafico!.eje).toEqual([
      { texto: "Dic 26", fin: false },
      { texto: "Dic 28", fin: true },
    ]);
    expect(vm.grafico!.descripcion).toBe(
      "Saldo total: con tu plan llega a cero en diciembre de 2028",
    );
  });

  it("pagar más que el mínimo adelanta, y se dice en singular si es un mes", () => {
    const masCuota = { ...CARRO, minPayment: 192_000 };
    expect(armar([masCuota]).veredicto.texto).toBe("1 mes antes que pagando solo los mínimos");
  });

  it("de dos años en adelante la ventaja se cuenta en años enteros", () => {
    // El mínimo apenas cubre los intereses del préstamo: solo con él tardaría décadas.
    const lento = { ...CARRO, minPayment: 185_000, minimo: 41_000 };
    expect(armar([lento]).veredicto.texto).toMatch(/^\d+ años antes que pagando solo los mínimos$/);
    const casiDos = { ...CARRO, minPayment: 370_000 };
    expect(armar([casiDos]).veredicto.texto).toMatch(/^1[0-9] meses antes/);
  });

  it("si la cuota no cubre los intereses, no promete una fecha ni dibuja una bajada", () => {
    const impagable = { ...TARJETA, minPayment: 10_000, minimo: 10_000 };
    const vm = armar([impagable]);
    expect(vm).toMatchObject({ libreEn: null, grafico: null });
    expect(vm.veredicto).toEqual({
      texto: "Con lo que hoy se paga, la deuda no baja",
      tono: "aviso",
    });
    expect(vm.deudas[0]!.detalle).toBe("₡10.000 al mes");
  });

  it("si solo el mínimo no alcanza pero la cuota sí, lo dice y no dibuja los mínimos", () => {
    const vm = armar([{ ...TARJETA, minimo: 10_000 }]);
    expect(vm.libreEn).toBe("Ago 2027");
    expect(vm.veredicto).toEqual({
      texto: "Solo con los mínimos no terminaría nunca",
      tono: "pos",
    });
    expect(vm.grafico!.minimos).toBeNull();
    expect(vm.grafico!.descripcion).toBe("Saldo total: con tu plan llega a cero en agosto de 2027");
  });

  it("sin saber cuánto se pidió no hay barra de avance; el avance no sale de 0–100", () => {
    expect(armar([{ ...CARRO, original: null }]).deudas[0]!.pagado).toBeNull();
    expect(armar([{ ...CARRO, original: 0 }]).deudas[0]!.pagado).toBeNull();
    expect(armar([{ ...CARRO, original: 1_000_000 }]).deudas[0]!.pagado).toBe(0);
    expect(armar([{ ...CARRO, original: 3_850_000_000 }]).deudas[0]!.pagado).toBe(100);
  });

  it("los colores siguen la paleta y vuelven a empezar; el eje cruza el año con «set»", () => {
    const seis = Array.from({ length: 6 }, (_, i) => ({ ...TARJETA, id: `d${i}`, apr: 40 - i }));
    expect(armar(seis).deudas.map((d) => d.color)).toEqual([
      "var(--c5)",
      "var(--c2)",
      "var(--c4)",
      "var(--c3)",
      "var(--c6)",
      "var(--c5)",
    ]);
    expect(armar([TARJETA], "2027-01-10").libreEn).toBe("Set 2027");
  });

  it("sin deudas lo dice", () => {
    const vm = planesDeudasV2(
      {
        hoyISO: HOY,
        metodo: "bola_nieve",
        deudas: [],
        plan: { months: 0, feasible: true, balances: [0], salidas: [] },
        minimos: soloLosMinimos([]),
      },
      fmt,
      fmtTasa,
    );
    expect(vm).toMatchObject({ ojo: "Sin deudas", libreEn: null, grafico: null, deudas: [] });
    expect(vm.vacio?.titulo).toBe("Sin deudas");
    expect(armar().vacio).toBeNull();
    expect(vm.comoSeCalcula).toContain("(primero la de saldo más chico)");
  });

  it("el «?» explica cómo sale la fecha, con el orden que se usó", () => {
    expect(armar().comoSeCalcula).toBe(
      "Es el mes en que sale la última deuda si cada mes pagás lo de hoy y, cuando una sale, su " +
        "cuota pasa completa a la siguiente (primero la de tasa más alta). «Solo los mínimos» es " +
        "cada deuda pagando su mínimo, sin pasarle nada a otra. Supone que las tasas no cambian.",
    );
  });
});

describe("planesDeudasV2 · con simulaciones puestas a mano", () => {
  /** Un saldo que baja parejo de `total` a cero en `meses`. */
  const baja = (meses: number, total = 1_000_000) => ({
    months: meses,
    feasible: true,
    balances: Array.from({ length: meses + 1 }, (_, m) => Math.round(total * (1 - m / meses))),
  });
  const directo = (
    plan: ReturnType<typeof baja>,
    minimos: { months: number; feasible: boolean; balances: number[] },
    salidas = [{ id: "a", mes: plan.months }],
  ) =>
    planesDeudasV2(
      {
        hoyISO: HOY,
        metodo: "hibrido",
        deudas: salidas.map((s, i) => ({
          id: s.id,
          nombre: `Deuda ${i + 1}`,
          saldo: 1_000_000 / salidas.length,
          original: null,
          tasa: 20,
          cuota: 50_000,
        })),
        plan: { ...plan, salidas },
        minimos,
      },
      fmt,
      fmtTasa,
    );

  it("los años de ventaja se cuentan enteros, sin redondear hacia arriba", () => {
    // 39 − 10 = 29 meses: dos años, no tres.
    expect(directo(baja(10), baja(39)).veredicto.texto).toBe(
      "2 años antes que pagando solo los mínimos",
    );
    expect(directo(baja(10), baja(33)).veredicto.texto).toBe(
      "23 meses antes que pagando solo los mínimos",
    );
  });

  it("el eje cierra en el semestre que contiene lo más largo de los dos caminos", () => {
    // Plan de 10 meses y mínimos de 13: el eje llega a 18.
    const g = directo(baja(10), baja(13)).grafico!;
    expect(g.puntos.at(-1)).toEqual({ x: 176, y: 110, r: 5 });
    expect(g.eje.at(-1)).toEqual({ texto: "Jun 28", fin: false });
  });

  it("si los mínimos no terminan nunca, el eje se mide con el plan", () => {
    const sinFin = { months: 600, feasible: false, balances: [1_000_000] };
    const g = directo(baja(8), sinFin).grafico!;
    expect(g.eje).toEqual([
      { texto: "Dic 26", fin: false },
      { texto: "Ago 27", fin: true },
      { texto: "Dic 27", fin: false },
    ]);
    expect(g.minimos).toBeNull();
  });

  it("en un plan largo el trazo salta de a varios meses, pero nunca se saltea una salida", () => {
    // 100 meses → eje de 102, un punto cada 4; la primera deuda sale en el mes 7.
    const g = directo(baja(100), baja(100), [
      { id: "a", mes: 7 },
      { id: "b", mes: 100 },
    ]).grafico!;
    const xs = [...g.linea.matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
    expect(xs).toContain(27); // 6 + 306 × 7 ÷ 102
    expect(xs.length).toBeLessThan(40);
    expect(g.puntos[0]).toMatchObject({ x: 27, r: 4 });
    expect(g.nota).toBe("En julio de 2027 sale «Deuda 1» y su pago pasa completo a «Deuda 2».");
  });

  it("si todas salen el mismo mes no hay cuota que pase a otra: sin nota ni punto intermedio", () => {
    const g = directo(baja(12), baja(12), [
      { id: "a", mes: 12 },
      { id: "b", mes: 12 },
    ]).grafico!;
    expect(g.nota).toBeNull();
    expect(g.puntos).toHaveLength(1);
  });

  it("una deuda que sí sale lo dice aunque otra no termine nunca", () => {
    const vm = directo({ months: 600, feasible: false, balances: [1_000_000] }, baja(600), [
      { id: "a", mes: 9 },
    ]);
    expect(vm.libreEn).toBeNull();
    expect(vm.deudas[0]!.detalle).toBe("₡50.000 al mes · sale en set 2027");
  });
});

describe("soloLosMinimos y la simulación", () => {
  it("termina cuando termina la última, y suma los saldos de cada mes", () => {
    const a = { months: 2, feasible: true, balances: [100, 50, 0] };
    const b = { months: 4, feasible: true, balances: [400, 300, 200, 100, 0] };
    expect(soloLosMinimos([a, b])).toEqual({
      months: 4,
      feasible: true,
      balances: [500, 350, 200, 100, 0],
    });
    expect(soloLosMinimos([a, { ...b, feasible: false }]).feasible).toBe(false);
    expect(soloLosMinimos([])).toEqual({ months: 0, feasible: true, balances: [0] });
  });

  it("simulateStrategy entrega el saldo de cada mes: arranca en lo que se debe y termina en cero", () => {
    const sim = simulateStrategy([TARJETA, CARRO], "avalancha", 0);
    expect(sim.balances).toHaveLength(sim.months + 1);
    expect(sim.balances[0]).toBe(4_490_000);
    expect(sim.balances.at(-1)).toBe(0);
    for (let i = 1; i < sim.balances.length; i++)
      expect(sim.balances[i]!).toBeLessThan(sim.balances[i - 1]!);
  });
});

describe("la pantalla y su cableado", () => {
  const existe = (ruta: string) => {
    try {
      return leer(ruta);
    } catch {
      return "";
    }
  };
  const componente = existe("src/app/(mobile)/m/components/v2/planes-deudas-v2.tsx");
  const pagina = existe("src/app/(mobile)/m/(app)/deudas/page.tsx");
  const datos = existe("src/app/(mobile)/m/lib/planes-deudas-datos.ts");

  it("toda clase es del mockup portado (`mk-`), de servidor y sin librería de gráficos", () => {
    expect(componente).not.toBe("");
    expect(componente).not.toMatch(/className="(?!mk-)/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of ["Libre de deudas en", "Cómo baja lo que debés", "Tu plan", "Mínimos"])
      expect(componente).toContain(texto);
    expect(componente).toContain('viewBox="0 0 318 120"');
    expect(componente).toContain('d="M0 14H318M0 62H318M0 110H318"');
  });

  it("con la bandera apagada la página es la de siempre; los pagos y la calculadora siguen a un toque", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(componente).toContain("Pagos y calculadora");
    expect(componente).not.toContain("Administrar deudas");
  });

  it("los datos se componen de lo que ya calcula la app; nada se simula de nuevo", () => {
    for (const servicio of [
      "getDebtsOverview(",
      "recommendMethod(",
      "simulateStrategy(",
      "orderDebts(",
    ])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    // Rutas directas: el barrel de control arrastra componentes con gráficos al teléfono.
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
