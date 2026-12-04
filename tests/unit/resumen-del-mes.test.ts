/**
 * Flujo · Resumen del mes — lo que la pantalla escribe y dibuja (`engine/resumen-del-mes`) y de
 * dónde saca los números (`services/resumen-del-mes-service`): no lee nada propio, compone lo que
 * ya calculan «libre para gastar», «Ingresos, leídos» y el histórico real.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  libre: {} as Record<string, unknown>,
  ingresos: {} as Record<string, unknown>,
  historia: [] as Record<string, unknown>[],
  mesesPedidos: 0,
}));
vi.mock("@/lib/time/user-time", () => ({
  userCurrentPeriod: async () => ({
    month: 1,
    year: 2027,
    from: "2027-01-01",
    to: "2027-01-31",
    label: "Enero 2027",
  }),
}));
vi.mock("@/modules/financial-base/services/free-to-spend-service", () => ({
  getLibreParaGastar: async () => h.libre,
}));
vi.mock("@/modules/financial-base/services/ingresos-inteligencia-service", () => ({
  getInteligenciaDeIngreso: async () => h.ingresos,
}));
vi.mock("@/modules/financial-base/services/transaction-service", () => ({
  getRealHistory: async (_p: unknown, n: number) => {
    h.mesesPedidos = n;
    return h.historia;
  },
}));

import {
  COMPROMISOS_A_LA_VISTA,
  leerResumenDelMes,
  type EntradaResumenDelMes,
} from "@/modules/financial-base/engine/resumen-del-mes";
import {
  getResumenDelMes,
  MESES_DEL_RESUMEN,
} from "@/modules/financial-base/services/resumen-del-mes-service";

const fmt = (n: number) => `₡${Math.round(n)}`;
const entrada = (over: Partial<EntradaResumenDelMes> = {}): EntradaResumenDelMes => ({
  mes: "2026-12",
  ingresoReal: 1_480_000,
  ingresoEsperado: 1_850_000,
  gastoAHoy: 920_000,
  presupuestoGasto: 1_105_000,
  hoy: 18,
  diasDelMes: 31,
  historia: [
    { mes: "2026-10", entra: 1_800_000, sale: 1_400_000 },
    { mes: "2026-11", entra: 1_800_000, sale: 2_000_000 },
  ],
  compromisos: [
    { id: "a", nombre: "Préstamo", pendiente: 185_000 },
    { id: "b", nombre: "Internet", pendiente: 42_000 },
  ],
  ...over,
});

describe("el balance a hoy", () => {
  it("entró más de lo que salió", () => {
    const r = leerResumenDelMes(entrada(), fmt);
    expect(r.balance).toBe(560_000);
    expect(r.tono).toBe("pos");
    expect(r.frase).toBe("Entró más de lo que salió: ₡1480000 contra ₡920000.");
  });
  it("salió más de lo que entró: la cifra va con su signo y la frase lo dice", () => {
    const r = leerResumenDelMes(entrada({ gastoAHoy: 1_690_000 }), fmt);
    expect(r.balance).toBe(-210_000);
    expect(r.tono).toBe("neg");
    expect(r.frase).toBe("Salió más de lo que entró: ₡1690000 contra ₡1480000.");
  });
  it("sin movimientos no festeja ni alarma", () => {
    const r = leerResumenDelMes(entrada({ ingresoReal: 0, gastoAHoy: 0 }), fmt);
    expect(r).toMatchObject({
      balance: 0,
      tono: "neutro",
      frase: "Todavía no hay movimientos este mes.",
    });
  });
  it("empate", () => {
    const r = leerResumenDelMes(entrada({ ingresoReal: 500, gastoAHoy: 500 }), fmt);
    expect(r).toMatchObject({ tono: "neutro", frase: "Entró lo mismo que salió." });
  });
});

describe("los avances", () => {
  it("ingresos y gastos contra lo esperado, con su porcentaje", () => {
    const r = leerResumenDelMes(entrada(), fmt);
    expect(r.ingresos).toEqual({
      real: 1_480_000,
      de: 1_850_000,
      barra: 80,
      porcentaje: "80 %",
      excedido: false,
    });
    expect(r.gastos).toMatchObject({ barra: 83, porcentaje: "83 %", excedido: false });
  });
  it("la marca de hoy cae donde va el mes", () => {
    expect(leerResumenDelMes(entrada(), fmt).gastos.marcaHoy).toBe(58); // 18 de 31
    expect(leerResumenDelMes(entrada({ hoy: 31 }), fmt).gastos.marcaHoy).toBe(100);
    expect(leerResumenDelMes(entrada({ diasDelMes: 0 }), fmt).gastos.marcaHoy).toBe(0);
  });
  it("pasarse del presupuesto: la barra se topa en 100 y el exceso se DICE", () => {
    const r = leerResumenDelMes(entrada({ gastoAHoy: 1_326_000 }), fmt);
    expect(r.gastos).toMatchObject({ barra: 100, porcentaje: "120 %", excedido: true });
  });
  it("sin esperado no hay porcentaje ni barra inventada", () => {
    const r = leerResumenDelMes(entrada({ ingresoEsperado: 0, presupuestoGasto: 0 }), fmt);
    expect(r.ingresos).toMatchObject({ barra: 0, porcentaje: null, excedido: false });
    expect(r.gastos).toMatchObject({ barra: 0, porcentaje: null, excedido: false });
  });
});

describe("los últimos meses", () => {
  it("los cerrados y, al final, el mes en curso; el mayor valor de la serie mide 100", () => {
    const r = leerResumenDelMes(entrada(), fmt);
    expect(r.meses.map((m) => [m.etiqueta, m.enCurso])).toEqual([
      ["oct", false],
      ["nov", false],
      ["dic", true],
    ]);
    // El mayor es lo que SALIÓ en noviembre (2.000.000): las dos series comparten escala.
    expect(r.meses[1]).toMatchObject({ entra: 90, sale: 100 });
    expect(r.meses[2]).toMatchObject({ entra: 74, sale: 46 });
  });
  it("la descripción dice cada mes con sus dos números", () => {
    const r = leerResumenDelMes(entrada(), fmt);
    expect(r.descripcionMeses).toContain("nov: entró ₡1800000, salió ₡2000000");
    expect(r.descripcionMeses).toContain("dic (en curso): entró ₡1480000, salió ₡920000");
  });
  it("un mes con algo nunca queda en una barra invisible, y uno en cero no deja fantasma", () => {
    const r = leerResumenDelMes(
      entrada({ historia: [{ mes: "2026-11", entra: 5_000_000, sale: 0 }], ingresoReal: 1_000 }),
      fmt,
    );
    expect(r.meses[0]).toMatchObject({ entra: 100, sale: 0 });
    expect(r.meses[1]!.entra).toBe(3);
  });
});

describe("los compromisos que faltan", () => {
  it("de mayor a menor, solo los que tienen algo pendiente, con el total", () => {
    const r = leerResumenDelMes(
      entrada({
        compromisos: [
          { id: "b", nombre: "Internet", pendiente: 42_000 },
          { id: "z", nombre: "Ya pagado", pendiente: 0 },
          { id: "a", nombre: "Préstamo", pendiente: 185_000 },
        ],
      }),
      fmt,
    );
    expect(r.compromisos.map((c) => c.nombre)).toEqual(["Préstamo", "Internet"]);
    expect(r.totalCompromisos).toEqual({ cuantos: 2, monto: "₡227000" });
  });
  it(`muestra ${COMPROMISOS_A_LA_VISTA} y el total cuenta todos`, () => {
    const muchos = [50, 40, 30, 20, 10].map((v, i) => ({
      id: `c${i}`,
      nombre: `C${i}`,
      pendiente: v,
    }));
    const r = leerResumenDelMes(entrada({ compromisos: muchos }), fmt);
    expect(r.compromisos).toHaveLength(COMPROMISOS_A_LA_VISTA);
    expect(r.totalCompromisos).toEqual({ cuantos: 5, monto: "₡150" });
  });
});

describe("getResumenDelMes", () => {
  beforeEach(() => {
    h.libre = {
      moneda: "CRC",
      ingresoEsperado: 1_850_000,
      gastoAHoy: 920_000,
      hoy: 18,
      diasDelMes: 31,
      ritmo: [
        { dia: 1, ideal: 10, real: 5 },
        { dia: 31, ideal: 1_105_000, real: null },
      ],
      compromisos: [{ id: "a", nombre: "Préstamo", monto: 185_000, pagado: 0, pendiente: 185_000 }],
    };
    h.ingresos = { real: 1_480_000 };
    // Seis puntos: cinco cerrados y el mes en curso al final (que se descarta).
    h.historia = [1, 2, 3, 4, 5, 6].map((i) => ({
      label: `m${i}`,
      realIncome: i * 100,
      realExpense: i * 10,
    }));
  });

  it("compone los tres servicios sin recalcular nada", async () => {
    const r = await getResumenDelMes();
    expect(r).toMatchObject({
      moneda: "CRC",
      mes: "2027-01",
      ingresoReal: 1_480_000,
      ingresoEsperado: 1_850_000,
      gastoAHoy: 920_000,
      presupuestoGasto: 1_105_000,
      hoy: 18,
      diasDelMes: 31,
      compromisos: [{ id: "a", nombre: "Préstamo", pendiente: 185_000 }],
    });
  });

  it("pide el mes en curso más los cerrados, y fecha cada mes cruzando el año", async () => {
    const r = await getResumenDelMes();
    expect(h.mesesPedidos).toBe(MESES_DEL_RESUMEN + 1);
    expect(r.historia.map((m) => m.mes)).toEqual([
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    // El último punto del histórico (el mes en curso) no entra como cerrado.
    expect(r.historia[4]).toEqual({ mes: "2026-12", entra: 500, sale: 50 });
  });

  it("sin presupuesto, el tope de gasto es cero (no un undefined)", async () => {
    h.libre = { ...h.libre, ritmo: [] };
    expect((await getResumenDelMes()).presupuestoGasto).toBe(0);
  });
});

describe("en la pantalla", () => {
  const src = (ruta: string) => readFileSync(ruta, "utf8");

  it("solo del mes en curso, por streaming y sin poder tumbar la página", () => {
    const pagina = src("src/app/(dashboard)/mi-base-financiera/page.tsx");
    expect(pagina).toMatch(
      /\{enCurso \? \(\s*<Suspense fallback=\{null\}>\s*<ResumenDelMesActual \/>\s*<\/Suspense>\s*\) : null\}/,
    );
    const comp = src("src/modules/financial-base/components/v2/resumen-del-mes.tsx");
    expect(comp).toContain("await getResumenDelMes().catch(() => null)");
    expect(comp).not.toContain('"use client"');
    expect(comp).not.toMatch(/recharts|charts\/lazy/);
  });

  it("cada bloque lleva a la pantalla que lo explica", () => {
    const comp = src("src/modules/financial-base/components/v2/resumen-del-mes.tsx");
    expect(comp).toContain('href="/ingresos"');
    expect(comp).toContain('href="/gastos"');
  });

  it("el mes en curso se distingue por TRAMA y el exceso de gasto se escribe", () => {
    const css = src("src/styles/modules/base.css");
    expect(
      css.slice(css.indexOf(".rdm-mes[data-en-curso]"), css.indexOf(".rdm-mes-etq")),
    ).toContain("repeating-linear-gradient");
    expect(src("src/modules/financial-base/components/v2/resumen-del-mes.tsx")).toContain(
      "Ya pasaste el presupuesto del mes.",
    );
  });

  it("un nombre largo se recorta, no ensancha la página: la sección y sus tarjetas pueden encogerse", () => {
    // Son hijas de una grilla: sin `min-width: 0` su ancho mínimo es el del texto más largo, y un
    // comercio o una fuente de nombre largo ensanchaba toda la página en el teléfono. El caso
    // corriendo está en `tests/a11y`; esto avisa en local si alguien borra la regla.
    const css = src("src/styles/modules/base.css");
    expect(css).toMatch(
      /\[data-resumen-del-mes\],\s*\[data-resumen-del-mes\] > \*,\s*\[data-resumen-del-mes\] > \.cols-2 > \* \{\s*min-width: 0;/,
    );
  });
});
