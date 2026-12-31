/**
 * Patrimonio · Libertad de `/m` v2 (`lib/patrimonio-libertad-v2`). Lo que hay que demostrar: que
 * el avance y el año de llegada salen de lo que ya calcula la app, que el camino va de hoy al
 * objetivo sin salirse del lienzo, y que cada aporte dice cuánto antes se llega.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  ANIOS_A_LA_VISTA,
  ANIOS_DE_HISTORIA,
  LIENZO_DE_LIBERTAD,
  patrimonioLibertadV2,
  type EntradaDeLibertad,
} from "../../src/app/(mobile)/m/lib/patrimonio-libertad-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmtCorto = (n: number) =>
  n >= 1e6 ? `₡${Math.round(n / 1e6)} M` : `₡${Math.round(n / 1e3)} mil`;
const fmtDecimal = (n: number) => n.toFixed(1).replace(".", ",");

/** Los números del mockup: ₡285 M de objetivo, ₡14.895.000 hoy y tres aportes para probar. */
const entrada = (o: Partial<EntradaDeLibertad> = {}): EntradaDeLibertad => ({
  hoyISO: "2026-01-15",
  objetivo: 285_000_000,
  capital: 14_895_000,
  progreso: 14_895_000 / 285_000_000,
  gastoMensual: 950_000,
  tasaDelObjetivo: 4,
  rendimiento: 6,
  escenarios: [
    { aporte: 210_000, anios: 31 },
    { aporte: 300_000, anios: 27 },
    { aporte: 400_000, anios: 24 },
  ],
  ...o,
});
const armar = (o: Partial<EntradaDeLibertad> = {}) =>
  patrimonioLibertadV2(entrada(o), fmt, fmtCorto, fmtDecimal);
const puntosDe = (d: string) =>
  [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
const { x0, x1, objetivo: yObjetivo, base } = LIENZO_DE_LIBERTAD;

describe("patrimonioLibertadV2 · el titular", () => {
  const vm = armar();

  it("dice el capital objetivo y el avance del motor, con un decimal", () => {
    expect(vm.ojo).toBe("Capital objetivo ₡285 M");
    expect(vm.avance).toBe("5,2");
    expect(vm.vacio).toBeNull();
  });

  it("el avance nunca pasa de 100 ni baja de 0", () => {
    expect(armar({ progreso: 1.7 }).avance).toBe("100,0");
    expect(armar({ progreso: -0.2 }).avance).toBe("0,0");
  });

  it("con el aporte actual dice el año en que se llega", () => {
    expect(vm.escenarios[0]).toMatchObject({
      pildora: "₡210 mil",
      llegas: { texto: "Llegás en 2057", tono: "info" },
      chip: { texto: "Con tu aporte actual", tono: "neu" },
    });
  });

  it("el año cuenta desde hoy: en diciembre, los mismos años caen un año después", () => {
    expect(armar({ hoyISO: "2026-12-03" }).escenarios[0]!.llegas.texto).toBe("Llegás en 2057");
    // Y el camino también arranca donde va el año: su primer final de año cae un año después de hoy.
    const enDiciembre = armar({ hoyISO: "2026-12-03" });
    expect(puntosDe(enDiciembre.escenarios[0]!.proyeccion!)[1]![0]).toBe(21);
    const medio = { escenarios: [{ aporte: 210_000, anios: 30.4 }] };
    expect(armar({ hoyISO: "2026-01-15", ...medio }).escenarios[0]!.llegas.texto).toBe(
      "Llegás en 2056",
    );
    expect(armar({ hoyISO: "2026-12-03", ...medio }).escenarios[0]!.llegas.texto).toBe(
      "Llegás en 2057",
    );
  });

  it("el «?» explica con los números de la persona de dónde sale el objetivo", () => {
    expect(vm.queSignifica).toBe(
      "Es cuánto de tu capital objetivo ya tenés trabajando: ₡14.895.000 de ₡285.000.000. El objetivo es el capital que, rindiendo 4 % al año, paga ₡950.000 al mes sin gastarse.",
    );
  });
});

describe("patrimonioLibertadV2 · cada aporte", () => {
  const vm = armar();

  it("tres píldoras; las de más aporte dicen cuántos años antes se llega", () => {
    expect(vm.escenarios.map((s) => [s.pildora, s.llegas.texto, s.chip])).toEqual([
      ["₡210 mil", "Llegás en 2057", { texto: "Con tu aporte actual", tono: "neu" }],
      ["₡300 mil", "Llegás en 2053", { texto: "4 años antes", tono: "pos" }],
      ["₡400 mil", "Llegás en 2050", { texto: "7 años antes", tono: "pos" }],
    ]);
  });

  it("un año antes va en singular; si cae en el mismo año, se dice", () => {
    // A mitad de año: 31 años caen en 2057; 30,9 también; 30, en 2056.
    const vm = armar({
      hoyISO: "2026-07-01",
      escenarios: [
        { aporte: 210_000, anios: 31 },
        { aporte: 220_000, anios: 30.9 },
        { aporte: 230_000, anios: 30 },
      ],
    });
    expect(vm.escenarios.map((s) => s.chip)).toEqual([
      { texto: "Con tu aporte actual", tono: "neu" },
      { texto: "El mismo año", tono: "neu" },
      { texto: "1 año antes", tono: "pos" },
    ]);
    // Lo que cuenta es el año en que cae cada llegada, no la resta: 2057 y 2056, aunque los
    // separen menos de doce meses.
    const porPoco = armar({
      hoyISO: "2026-07-01",
      escenarios: [
        { aporte: 210_000, anios: 31 },
        { aporte: 230_000, anios: 30.1 },
      ],
    });
    expect(porPoco.escenarios[1]!.chip).toEqual({ texto: "1 año antes", tono: "pos" });
  });

  it("un aporte que no es más que el actual no se ofrece", () => {
    const vm = armar({
      escenarios: [
        { aporte: 0, anios: 40 },
        { aporte: 0, anios: 40 },
        { aporte: 0, anios: 40 },
      ],
    });
    expect(vm.escenarios).toHaveLength(1);
    expect(vm.escenarios[0]!.pildora).toBe("₡0 mil");
  });

  it("si con el aporte actual no se llega, lo dice; y si con más sí, también", () => {
    const vm = armar({
      capital: 0,
      progreso: 0,
      escenarios: [
        { aporte: 0, anios: null },
        { aporte: 100_000, anios: 55 },
      ],
    });
    expect(vm.escenarios[0]).toMatchObject({
      llegas: { texto: "Con este aporte no se llega", tono: "warn" },
      chip: { texto: "Con tu aporte actual", tono: "neu" },
      proyeccion: null,
      llegada: null,
    });
    expect(vm.escenarios[1]).toMatchObject({
      llegas: { texto: "Llegás en 2081", tono: "info" },
      chip: { texto: "Con este aporte sí se llega", tono: "pos" },
    });
    const ninguno = armar({
      escenarios: [
        { aporte: 1, anios: null },
        { aporte: 2, anios: null },
      ],
    });
    expect(ninguno.escenarios[1]!.chip).toEqual({ texto: "Tampoco alcanza", tono: "neu" });
  });

  it("más allá de ochenta años no se promete un año", () => {
    expect(ANIOS_A_LA_VISTA).toBe(80);
    const vm = armar({
      escenarios: [
        { aporte: 1_000, anios: 80.1 },
        { aporte: 2_000, anios: 80 },
      ],
    });
    expect(vm.escenarios[0]).toMatchObject({
      llegas: { texto: "Faltan más de 80 años", tono: "warn" },
      proyeccion: null,
      llegada: null,
    });
    expect(vm.escenarios[1]!.llegas.texto).toBe("Llegás en 2106");
    expect(vm.escenarios[1]!.chip).toEqual({ texto: "Con este aporte sí se llega", tono: "pos" });
  });

  it("si el capital ya alcanzó el objetivo, lo dice y no hay camino que proyectar", () => {
    const vm = armar({
      capital: 300_000_000,
      progreso: 1,
      escenarios: [
        { aporte: 210_000, anios: 0 },
        { aporte: 315_000, anios: 0 },
      ],
    });
    expect(vm.avance).toBe("100,0");
    for (const s of vm.escenarios) {
      expect(s.llegas).toEqual({ texto: "Ya llegaste", tono: "pos" });
      expect(s.chip).toEqual({ texto: "Con tu aporte actual", tono: "neu" });
      expect(s.proyeccion).toBeNull();
      expect(s.llegada).toBeNull();
    }
    expect(vm.camino!.hoy.y).toBe(yObjetivo);
    expect(vm.camino!.descripcion).toBe("El capital ya alcanzó el objetivo");
    // Justo en el objetivo también es haber llegado.
    const justo = armar({ capital: 285_000_000, progreso: 1 });
    expect(justo.escenarios[0]!.llegas.texto).toBe("Ya llegaste");
  });
});

describe("patrimonioLibertadV2 · el camino", () => {
  const vm = armar();
  const c = vm.camino!;

  it("el eje va de este año a un poco después de la llegada, en tres tramos iguales", () => {
    // 31 años con su holgura son 36: los mismos 8,5 px por año del mockup.
    expect(c.eje).toEqual(["2026", "2038", "2050", "2062"]);
    expect(armar({ escenarios: [{ aporte: 1, anios: 3 }] }).camino!.eje).toEqual([
      "2026",
      "2028",
      "2030",
      "2032",
    ]);
  });

  it("hoy cae donde va el año, a la altura de lo que ya hay; el objetivo, en su línea", () => {
    expect(c.hoy).toEqual({ x: x0, y: 105.5 });
    expect(c.objetivo).toBe("Objetivo ₡285 M");
    // En diciembre ya pasaron once de los doce meses (y el eje, que llega a 2065, es más apretado).
    const diciembre = armar({ hoyISO: "2026-12-03" }).camino!;
    expect(diciembre.eje).toEqual(["2026", "2039", "2052", "2065"]);
    expect(diciembre.hoy.x).toBe(13.2);
  });

  it("la proyección sale de hoy, pasa por el final de cada año y termina en el objetivo el año de llegada", () => {
    const p = puntosDe(vm.escenarios[0]!.proyeccion!);
    expect(p).toHaveLength(32);
    expect(p[0]).toEqual([c.hoy.x, c.hoy.y]);
    expect(p.at(-1)).toEqual([269.5, yObjetivo]);
    expect(vm.escenarios[0]!.llegada).toBe(269.5);
    // Un año después: ₡14.895.000 al 6 % anual compuesto por mes, más doce aportes de ₡210.000.
    expect(p[1]).toEqual([14.5, 104.4]);
    // Siempre hacia la derecha y hacia arriba, y sin salirse del lienzo.
    for (let i = 1; i < p.length; i += 1) {
      expect(p[i]![0]).toBeGreaterThan(p[i - 1]![0]);
      expect(p[i]![1]).toBeLessThanOrEqual(p[i - 1]![1]);
      expect(p[i]![0]).toBeLessThanOrEqual(x1);
      expect(p[i]![1]).toBeGreaterThanOrEqual(yObjetivo);
      expect(p[i]![1]).toBeLessThanOrEqual(base);
    }
  });

  it("con más aporte el camino es más corto, sobre el mismo eje", () => {
    const [a, b2, c2] = vm.escenarios;
    expect(b2!.llegada).toBe(235.5);
    expect(c2!.llegada).toBe(210);
    expect(puntosDe(b2!.proyeccion!)).toHaveLength(28);
    // Y sube más rápido: al año ya va más arriba.
    expect(puntosDe(c2!.proyeccion!)[1]![1]).toBeLessThan(puntosDe(a!.proyeccion!)[1]![1]);
  });

  it("los años con decimal terminan entre dos marcas del eje", () => {
    const vm = armar({ escenarios: [{ aporte: 210_000, anios: 30.4 }] });
    const p = puntosDe(vm.escenarios[0]!.proyeccion!);
    // Treinta finales de año y la llegada.
    expect(p).toHaveLength(32);
    expect(p.at(-1)![0]).toBe(264.4);
  });

  it("sin rendimiento el capital crece solo con los aportes, en línea recta", () => {
    const vm = armar({ rendimiento: 0, escenarios: [{ aporte: 1_000_000, anios: 22.6 }] });
    const p = puntosDe(vm.escenarios[0]!.proyeccion!);
    // Cada año suma ₡12 M de ₡285 M: 3,6 px.
    expect(p[0]![1] - p[1]![1]).toBeCloseTo(3.6, 1);
    expect(p[1]![1] - p[2]![1]).toBeCloseTo(3.6, 1);
  });

  it("el dibujo se dice con palabras", () => {
    expect(c.descripcion).toBe("Capital proyectado hasta alcanzar el objetivo: llegás en 2057");
    expect(armar({ escenarios: [{ aporte: 0, anios: null }] }).camino!.descripcion).toBe(
      "El capital de hoy frente al objetivo; con este aporte no hay proyección",
    );
  });

  it("si con el aporte actual no se llega, el eje alcanza para el escenario que sí llega", () => {
    const vm = armar({
      escenarios: [
        { aporte: 0, anios: null },
        { aporte: 100_000, anios: 55 },
      ],
    });
    expect(vm.camino!.eje).toEqual(["2026", "2048", "2070", "2092"]);
    expect(vm.escenarios[1]!.llegada!).toBeLessThanOrEqual(x1);
    // Y si ninguno llega, el eje mínimo.
    expect(armar({ escenarios: [{ aporte: 0, anios: null }] }).camino!.eje).toEqual([
      "2026",
      "2028",
      "2030",
      "2032",
    ]);
  });
});

describe("patrimonioLibertadV2 · el dato real", () => {
  /** Como el mockup: dos cierres de años anteriores y hoy en enero de 2026. */
  const historia = [
    { periodo: "2024-01-01", capital: 8_000_000 },
    { periodo: "2025-01-01", capital: 11_000_000 },
  ];
  const conHistoria = armar({ historia });
  const c = conHistoria.camino!;

  it("sin cierres guardados no hay dato real y el eje arranca este año", () => {
    expect(armar().camino!.real).toBeNull();
    expect(armar({ historia: [] }).camino!.eje[0]).toBe("2026");
  });

  it("el eje arranca el año del primer cierre y el dato real entra en la holgura, como el mockup", () => {
    // 31 años desde hoy con su holgura son 36; 2024 + 36 = 2060 y la llegada (2057) cabe.
    expect(c.eje).toEqual(["2024", "2036", "2048", "2060"]);
    expect(conHistoria.escenarios[0]!.llegada).toBeCloseTo(6 + 33 * 8.5, 1);
  });

  it("si con la historia la llegada no cabe, el eje se alarga lo justo", () => {
    const vm = armar({
      escenarios: [{ aporte: 1, anios: 3 }],
      historia: [{ periodo: "2018-01-01", capital: 1_000_000 }],
    });
    // Desde hoy serían 6 años; con ocho de historia hacen falta 11 → 12,65 → 15.
    expect(vm.camino!.eje).toEqual(["2018", "2023", "2028", "2033"]);
    expect(vm.escenarios[0]!.llegada!).toBeLessThanOrEqual(x1);
  });

  it("el dato real va del primer cierre al punto de hoy, por cada cierre, a su altura", () => {
    const p = puntosDe(c.real!);
    expect(p).toHaveLength(3);
    expect(p[0]![0]).toBe(x0);
    expect(p[2]).toEqual([c.hoy.x, c.hoy.y]);
    // Los puntos del mockup: 2024 en 6, 2025 en 14,5 (8,5 px por año) y hoy en 23.
    expect(p[1]![0]).toBeCloseTo(14.5, 1);
    expect(p[2]![0]).toBe(23);
    expect(p[0]![1]).toBeGreaterThan(p[1]![1]);
    expect(p[1]![1]).toBeGreaterThan(p[2]![1]);
    for (const [, y] of p) expect(y).toBeLessThanOrEqual(base);
  });

  it("la proyección sigue saliendo de hoy, ahora más a la derecha", () => {
    const p = puntosDe(conHistoria.escenarios[0]!.proyeccion!);
    expect(p[0]).toEqual([c.hoy.x, c.hoy.y]);
    expect(c.hoy.x).toBeGreaterThan(x0);
    expect(conHistoria.escenarios[0]!.llegada!).toBeLessThanOrEqual(x1);
  });

  it("el cierre del mes en curso no se dibuja: ese punto es el de hoy", () => {
    const p = puntosDe(
      armar({ historia: [...historia, { periodo: "2026-01-01", capital: 1 }] }).camino!.real!,
    );
    expect(p).toHaveLength(3);
  });

  it(`no se dibujan más de ${ANIOS_DE_HISTORIA} años hacia atrás`, () => {
    const vm = armar({ historia: [{ periodo: "2010-06-01", capital: 1_000_000 }, ...historia] });
    expect(vm.camino!.eje[0]).toBe("2024");
    expect(puntosDe(vm.camino!.real!)).toHaveLength(3);
  });

  it("un cierre por encima del objetivo no se sale del lienzo", () => {
    const p = puntosDe(
      armar({ historia: [{ periodo: "2025-06-01", capital: 999_000_000 }] }).camino!.real!,
    );
    expect(p[0]![1]).toBe(yObjetivo);
  });

  it("el dibujo dice desde cuándo es dato real", () => {
    expect(c.descripcion).toBe(
      "Dato real desde 2024. Capital proyectado hasta alcanzar el objetivo: llegás en 2057",
    );
  });
});

describe("patrimonioLibertadV2 · con qué se calcula", () => {
  it("dice el rendimiento supuesto, el gasto y cuántas veces el gasto anual es el objetivo", () => {
    expect(armar().supuestos).toEqual({
      rendimiento: "6 % anual",
      gasto: "₡950.000",
      nota: "Objetivo: 25 veces tu gasto anual. Hoy tenés ₡14.895.000.",
    });
  });

  it("con los supuestos de la app: 12,5 veces, y el rendimiento con decimal si lo tiene", () => {
    const vm = armar({ objetivo: 142_500_000, tasaDelObjetivo: 8, rendimiento: 5.5 });
    expect(vm.supuestos!.nota).toBe("Objetivo: 12,5 veces tu gasto anual. Hoy tenés ₡14.895.000.");
    expect(vm.supuestos!.rendimiento).toBe("5,5 % anual");
    expect(vm.queSignifica).toContain("rindiendo 8 % al año");
  });

  it("sin gasto con qué comparar, la nota solo dice lo que hay", () => {
    expect(armar({ gastoMensual: 0 }).supuestos!.nota).toBe("Hoy tenés ₡14.895.000.");
  });

  it("un capital negativo se trata como cero", () => {
    const vm = armar({ capital: -5 });
    expect(vm.supuestos!.nota).toContain("Hoy tenés ₡0.");
    expect(vm.camino!.hoy.y).toBe(base);
  });
});

describe("patrimonioLibertadV2 · sin objetivo", () => {
  it("no hay avance, camino ni supuestos: se dice qué falta", () => {
    const vm = armar({ objetivo: 0, escenarios: [] });
    expect(vm).toEqual({
      ojo: "Sin objetivo todavía",
      avance: null,
      queSignifica:
        "Es cuánto de tu capital objetivo ya tenés trabajando. Todavía no hay con qué calcular el objetivo.",
      escenarios: [],
      camino: null,
      supuestos: null,
      vacio: {
        titulo: "Falta saber cuánto gastás",
        nota: "Con tus gastos del mes, o con el estilo de vida que querés, sale el capital que necesitás y en qué año llegás.",
      },
    });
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
  const marco = leer("src/app/(mobile)/m/components/v2/patrimonio-libertad-v2.tsx");
  const camino = leer("src/app/(mobile)/m/components/v2/el-camino-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/libertad/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/patrimonio-libertad-datos.ts");
  const servicio = leer("src/modules/wealth/services/patrimonio-service.ts");

  it("toda clase es del mockup portado (`mk-`); el marco es de servidor y sin librería de gráficos", () => {
    for (const fuente of [marco, camino]) {
      expect(fuente).not.toBe("");
      expect(fuente).not.toMatch(/className="(?!mk-)/);
      expect(fuente).not.toMatch(/className=\{[^}]*"(?!mk-)[a-z]/);
      expect(fuente).not.toMatch(/recharts|components\/charts/);
    }
    expect(marco).not.toContain('"use client"');
    expect(camino).toContain('"use client"');
  });

  it("los textos y los trazos fijos del mockup están, tal cual", () => {
    for (const texto of [
      "Avance hacia tu libertad financiera",
      "Qué significa",
      "El camino",
      "Dato real",
      "Proyección",
      "Con qué se calcula",
      "Supuesto",
      "Aporte mensual a ahorro e inversión",
      "Rendimiento real",
      "Gasto mensual al retirarte",
      'd="M0 110H318"',
      'd="M0 24H318"',
      'strokeDasharray: "6 5"',
      'strokeDasharray: "1 6"',
      "strokeWidth: 2.4",
    ])
      expect(camino).toContain(texto);
  });

  it("elegir un aporte no vuelve al servidor: los tres caminos ya vienen armados", () => {
    expect(camino).toContain("useState(0)");
    expect(camino).toContain("aria-pressed={i === elegido}");
    expect(camino).not.toMatch(/fetch\(|useRouter|Action\(/);
  });

  it("con la bandera apagada la página es la de siempre; con ella, la escalera está en la v2", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina).not.toContain("hrefAdministrar");
    expect(marco).toContain("<EscaleraV2 datos={datos.escalera} />");
    expect(marco).not.toContain("Hitos y estilo de vida");
  });

  it("los datos se componen de lo que ya calcula la app; los años son los de la proyección del asesor", () => {
    for (const pieza of [
      "getPatrimonioReport()",
      "yearsToFreedom(",
      "aporte_mensual: resultado.monthlyInvested",
      "numeroDeLibertad",
      "numeroDeIndependencia",
      "investableWealth",
      "TASA_RETIRO",
      "rendimiento_supuesto_pct",
    ])
      expect(datos).toContain(pieza);
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
    // El aporte real sale del servicio, que ahora lo entrega junto al ingreso.
    expect(servicio).toMatch(/monthlyInvested: number;/);
    expect(servicio).toMatch(/netMonthlyIncome: agg\.netMonthlyIncome,\s+monthlyInvested,/);
  });
});
