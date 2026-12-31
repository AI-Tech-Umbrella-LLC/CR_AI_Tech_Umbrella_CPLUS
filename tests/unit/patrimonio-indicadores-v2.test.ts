/**
 * Patrimonio · Indicadores de `/m` v2 (`lib/patrimonio-indicadores-v2`). Lo que hay que
 * demostrar: que el dólar dice de cuándo es y cuánto cambió sin afirmar un «ayer» que no fue, que
 * la serie cae en la franja del mockup con el tiempo como eje, y que «Qué significa para vos»
 * sale de lo que la persona debe atado a la tasa básica.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  LIENZO_DE_INDICADORES,
  PUNTOS_DEL_TRAZO,
  patrimonioIndicadoresV2,
  type EntradaDeIndicadores,
} from "../../src/app/(mobile)/m/lib/patrimonio-indicadores-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmt2 = (n: number) =>
  n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = (n: number) =>
  new Date(Date.UTC(2026, 11, 3) - n * 86_400_000).toISOString().slice(0, 10);

/** Las alturas del trazo del mockup, hechas dólar: quince días seguidos hasta hoy. */
const YS = [52, 48, 55, 50, 44, 47, 38, 42, 36, 40, 31, 35, 28, 32, 26];
const VENTA = YS.map((y, i) => ({ fecha: dia(YS.length - 1 - i), valor: 500 + (55 - y) * 0.5 }));

const entrada = (o: Partial<EntradaDeIndicadores> = {}): EntradaDeIndicadores => ({
  hoyISO: "2026-12-03",
  venta: VENTA,
  compra: 507.2,
  tasaBasica: 3.75,
  inflacion: 0.4,
  politicaMonetaria: 3.5,
  deudasATasaBasica: [{ nombre: "Préstamo del carro", saldo: 3_840_000 }],
  ...o,
});
const armar = (o: Partial<EntradaDeIndicadores> = {}) =>
  patrimonioIndicadoresV2(entrada(o), fmt, fmt2);
const puntosDe = (d: string) =>
  [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
const { x0, x1, tope, base } = LIENZO_DE_INDICADORES;

describe("patrimonioIndicadoresV2 · el dólar de hoy", () => {
  it("dice la fuente, que es de hoy, el valor con dos decimales y lo que cambió contra ayer", () => {
    const vm = armar();
    expect(vm.ojo).toBe("Fuente: BCCR · actualizado hoy");
    expect(vm.venta).toBe("514,50");
    expect(vm.variacion).toBe("+₡3,00 frente a ayer");
  });

  it("si el último dato es de ayer o de antes, lo dice con su fecha", () => {
    expect(armar({ hoyISO: "2026-12-04" }).ojo).toBe("Fuente: BCCR · actualizado ayer");
    expect(armar({ hoyISO: "2026-12-05" }).ojo).toBe("Fuente: BCCR · dato del 3 dic");
    expect(armar({ hoyISO: "2026-12-07" }).ojo).toBe("Fuente: BCCR · dato del 3 dic");
    // Un dato con fecha de mañana (otro huso) no es «de ayer».
    expect(armar({ hoyISO: "2026-12-02" }).ojo).toBe("Fuente: BCCR · actualizado hoy");
  });

  it("«ayer» solo si son días seguidos: tras un fin de semana se compara con el dato anterior", () => {
    const lunes = [
      { fecha: "2026-11-27", valor: 510 },
      { fecha: "2026-11-30", valor: 508.75 },
    ];
    expect(armar({ venta: lunes }).variacion).toBe("−₡1,25 frente al dato anterior");
    const igual = lunes.map((p) => ({ ...p, valor: 510 }));
    expect(armar({ venta: igual }).variacion).toBe("Sin cambios frente al dato anterior");
  });

  it("si no cambió lo dice; con un solo dato no hay con qué comparar; sin datos, tampoco", () => {
    const igual = [
      { fecha: dia(1), valor: 510 },
      { fecha: dia(0), valor: 510.004 },
    ];
    expect(armar({ venta: igual }).variacion).toBe("Sin cambios frente a ayer");
    expect(armar({ venta: [VENTA[0]!] }).variacion).toBe("Primer dato registrado");
    const vacio = armar({ venta: [] });
    expect(vacio.venta).toBeNull();
    expect(vacio.variacion).toBe("Todavía no hay datos del BCCR");
    expect(vacio.ojo).toBe("Fuente: BCCR · sin datos todavía");
  });
});

describe("patrimonioIndicadoresV2 · la serie", () => {
  const vm = armar();

  it("tres rangos con los rótulos del mockup y su título", () => {
    expect(vm.rangos.map((r) => [r.id, r.etiqueta, r.titulo])).toEqual([
      ["30d", "30 D", "Últimos 30 días"],
      ["1a", "1 A", "Último año"],
      ["5a", "5 A", "Últimos 5 años"],
    ]);
  });

  it("quince días seguidos caen de borde a borde, en las alturas del mockup", () => {
    const t = vm.rangos[0]!.trazo!;
    const p = puntosDe(t.linea);
    expect(p.map(([, y]) => y)).toEqual(YS);
    expect(p[0]![0]).toBe(x0);
    expect(p.at(-1)![0]).toBe(x1);
    expect(t.punto).toEqual({ x: x1, y: 26 });
    expect(t.descripcion).toBe("Serie del tipo de cambio de venta: sube de ₡501,50 a ₡514,50");
  });

  it("el máximo toca el tope de la franja y el mínimo la base", () => {
    const ys = puntosDe(vm.rangos[0]!.trazo!.linea).map(([, y]) => y);
    expect(Math.min(...ys)).toBe(tope);
    expect(Math.max(...ys)).toBe(base);
  });

  it("el eje es el tiempo: un hueco sin dato separa los puntos lo que duró", () => {
    const conHueco = [
      { fecha: "2026-11-23", valor: 500 },
      { fecha: "2026-11-24", valor: 501 },
      { fecha: "2026-12-03", valor: 502 },
    ];
    const xs = puntosDe(armar({ venta: conHueco }).rangos[0]!.trazo!.linea).map(([x]) => x);
    expect(xs).toEqual([x0, 36.6, x1]);
  });

  it("cada rango mira sus días hacia atrás desde el último dato", () => {
    const largo = Array.from({ length: 400 }, (_, i) => ({ fecha: dia(399 - i), valor: 500 + i }));
    const r = armar({ venta: largo }).rangos;
    // 31 datos en 30 días (los dos extremos cuentan); un año entero se resume.
    expect(puntosDe(r[0]!.trazo!.linea)).toHaveLength(31);
    expect(r[0]!.trazo!.descripcion).toContain("sube de ₡869,00 a ₡899,00");
    expect(r[1]!.trazo!.descripcion).toContain("a ₡899,00");
    expect(r[2]!.trazo!.descripcion).toContain("de ₡500,00 a ₡899,00");
    // Aunque hoy ya haya pasado una semana sin dato, los 30 días cuentan desde el último.
    const viejo = armar({ venta: largo, hoyISO: "2026-12-10" }).rangos[0]!.trazo!;
    expect(puntosDe(viejo.linea)).toHaveLength(31);
  });

  it("una serie larga se resume sin perder el último dato ni pasarse de puntos", () => {
    expect(PUNTOS_DEL_TRAZO).toBe(60);
    const cincoAnios = Array.from({ length: 1826 }, (_, i) => ({
      fecha: dia(1825 - i),
      valor: 500 + Math.sin(i / 50) * 20,
    }));
    const t = armar({ venta: cincoAnios }).rangos[2]!.trazo!;
    const p = puntosDe(t.linea);
    expect(p.length).toBeLessThanOrEqual(PUNTOS_DEL_TRAZO);
    expect(p.length).toBeGreaterThan(PUNTOS_DEL_TRAZO / 2);
    expect(p.at(-1)![0]).toBe(x1);
    expect(t.punto.x).toBe(x1);
    for (const [x, y] of p) {
      expect(x).toBeGreaterThanOrEqual(x0);
      expect(x).toBeLessThanOrEqual(x1);
      expect(y).toBeGreaterThanOrEqual(tope);
      expect(y).toBeLessThanOrEqual(base);
    }
    // Sesenta justos no se resumen.
    const sesenta = cincoAnios.slice(-60);
    expect(puntosDe(armar({ venta: sesenta }).rangos[2]!.trazo!.linea)).toHaveLength(60);
  });

  it("si baja lo dice; si no se movió, el trazo va recto por el medio de la franja", () => {
    const baja = [
      { fecha: dia(1), valor: 520 },
      { fecha: dia(0), valor: 510 },
    ];
    expect(armar({ venta: baja }).rangos[0]!.trazo!.descripcion).toBe(
      "Serie del tipo de cambio de venta: baja de ₡520,00 a ₡510,00",
    );
    const plano = [
      { fecha: dia(1), valor: 510 },
      { fecha: dia(0), valor: 510 },
    ];
    const t = armar({ venta: plano }).rangos[0]!.trazo!;
    expect(puntosDe(t.linea).map(([, y]) => y)).toEqual([40.5, 40.5]);
    expect(t.descripcion).toBe("Serie del tipo de cambio de venta: se mantiene en ₡510,00");
  });

  it("dos datos con la misma fecha no rompen el trazo", () => {
    const repetido = [
      { fecha: dia(0), valor: 500 },
      { fecha: dia(0), valor: 510 },
    ];
    const t = armar({ venta: repetido }).rangos[0]!.trazo!;
    expect(t.linea).not.toContain("NaN");
    expect(puntosDe(t.linea).map(([x]) => x)).toEqual([x0, x0]);
  });

  it("con menos de dos datos en el rango no hay trazo", () => {
    expect(armar({ venta: [VENTA[0]!] }).rangos.map((r) => r.trazo)).toEqual([null, null, null]);
    // Dos datos separados por más de 30 días: hay año, no hay mes.
    const lejos = [
      { fecha: dia(200), valor: 500 },
      { fecha: dia(0), valor: 510 },
    ];
    const r = armar({ venta: lejos }).rangos;
    expect(r[0]!.trazo).toBeNull();
    expect(r[1]!.trazo).not.toBeNull();
  });
});

describe("patrimonioIndicadoresV2 · las cuatro fichas", () => {
  it("las del mockup, en su orden, con el valor de la app y lo que significan", () => {
    expect(armar().fichas).toEqual([
      { etiqueta: "Dólar · compra", valor: "₡507,20", nota: "Si recibís dólares" },
      { etiqueta: "Tasa básica pasiva", valor: "3,75 %", nota: "Mueve tu préstamo" },
      { etiqueta: "Inflación interanual", valor: "0,40 %", nota: "Lo que pierde tu efectivo" },
      { etiqueta: "Política monetaria", valor: "3,50 %", nota: "Anticipa las tasas" },
    ]);
  });

  it("un indicador que todavía no se ingirió dice que no hay dato, no un cero", () => {
    const vm = armar({ compra: null, tasaBasica: null, inflacion: null, politicaMonetaria: null });
    expect(vm.fichas.map((f) => f.valor)).toEqual(["—", "—", "—", "—"]);
    // Un cero de verdad sí se dice.
    expect(armar({ inflacion: 0 }).fichas[2]!.valor).toBe("0,00 %");
    expect(armar({ compra: 0 }).fichas[0]!.valor).toBe("₡0,00");
  });
});

describe("patrimonioIndicadoresV2 · qué significa para vos", () => {
  it("un punto más de tasa básica sobre lo que se debe atado a ella, por mes", () => {
    // ₡3.840.000 × 1 % ÷ 12 = ₡3.200: el número del mockup.
    expect(armar().paraVos).toBe(
      "Si la tasa básica sube 1 punto, «Préstamo del carro» cuesta unos ₡3.200 más al mes.",
    );
  });

  it("con varias deudas las cuenta y suma el efecto", () => {
    const vm = armar({
      deudasATasaBasica: [
        { nombre: "Carro", saldo: 3_840_000 },
        { nombre: "Casa", saldo: 60_000_000 },
        { nombre: "Ya pagada", saldo: 0 },
      ],
    });
    expect(vm.paraVos).toBe(
      "Si la tasa básica sube 1 punto, tus 2 deudas atadas a ella cuestan unos ₡53.200 más al mes.",
    );
  });

  it("sin deudas atadas (o con saldos que no mueven un colón) lo dice", () => {
    const nada = "No tenés deudas atadas a la tasa básica: si sube, tus cuotas no cambian.";
    expect(armar({ deudasATasaBasica: [] }).paraVos).toBe(nada);
    expect(armar({ deudasATasaBasica: [{ nombre: "Pagada", saldo: 0 }] }).paraVos).toBe(nada);
    expect(armar({ deudasATasaBasica: [{ nombre: "Migaja", saldo: 500 }] }).paraVos).toBe(nada);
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
  const componente = leer("src/app/(mobile)/m/components/v2/patrimonio-indicadores-v2.tsx");
  const serie = leer("src/app/(mobile)/m/components/v2/serie-del-dolar-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/indicadores/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/patrimonio-indicadores-datos.ts");
  const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");

  it("toda clase es del mockup portado (`mk-`); la pantalla es de servidor y sin librería de gráficos", () => {
    for (const fuente of [componente, serie]) {
      expect(fuente).not.toBe("");
      expect(fuente).not.toMatch(/className="(?!mk-)/);
      expect(fuente).not.toMatch(/recharts|components\/charts/);
    }
    expect(componente).not.toContain('"use client"');
    expect(serie).toContain('"use client"');
  });

  it("los textos y los trazos fijos del mockup están, tal cual", () => {
    for (const texto of [
      "Dólar · tipo de cambio de venta",
      "Qué significa para vos",
      'href="/m/deudas"',
      'd="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"',
    ])
      expect(componente).toContain(texto);
    for (const texto of [
      'viewBox="0 0 318 90"',
      'd="M0 10H318M0 45H318M0 80H318"',
      'stroke: "var(--c2)"',
      'useState<RangoDelDolar["id"]>("30d")',
    ])
      expect(serie).toContain(texto);
  });

  it("en una pantalla angosta la etiqueta de una ficha baja de renglón en vez de salirse", () => {
    expect(vivo).toMatch(/\[data-indicadores\] \.mk-k \.mk-l \{\s+white-space: normal;/);
    expect(componente).toContain("data-indicadores");
  });

  it("con la bandera apagada la página es la de siempre; con ella, todos los indicadores están en la v2", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina).not.toContain("hrefAdministrar");
    expect(componente).toContain("<TodosLosIndicadoresV2 grupos={datos.todos} />");
    expect(componente).not.toContain("Todos los indicadores");
  });

  it("los datos son los indicadores que la app ya guarda; ninguna fuente externa ni consulta propia", () => {
    for (const pieza of [
      'getHistory("USDCRC_VENTA", "5Y")',
      'ultimo("USDCRC_COMPRA")',
      'ultimo("TBP")',
      'ultimo("IPC")',
      'ultimo("TPM")',
      "getDebtsOverview(",
      'd.rateIndex === "tbp"',
    ])
      expect(datos).toContain(pieza);
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/fetch\(/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
