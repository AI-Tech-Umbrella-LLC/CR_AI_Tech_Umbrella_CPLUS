/**
 * Hoy · Panel de `/m` v2 — lo que la pantalla del mockup `Main.dc.html` escribe y dibuja
 * (`lib/hoy-panel-v2`). El titular ya se prueba en `hoy-movil.test.ts`; acá va lo que le faltaba
 * al mockup: el ojo de la cabecera, las tres cifras, los días del eje y la proyección.
 */
import { describe, it, expect } from "vitest";

import { calcularLibreParaGastar } from "@/modules/financial-base/engine/free-to-spend";

import { trazosDelRitmo } from "../../src/app/(mobile)/m/lib/hoy-movil";
import {
  arranqueDeHoyV2,
  cifraCorta,
  ETIQUETA_DEL_RITMO,
  cuentaSinDatos,
  ejeDelRitmo,
  exploracionDelRitmo,
  hoyPanelV2,
  ojoDeHoy,
  veredictoEnPildora,
} from "../../src/app/(mobile)/m/lib/hoy-panel-v2";

const fmt = (n: number) => `₡${Math.round(n)}`;
const libre = (over: Partial<Parameters<typeof calcularLibreParaGastar>[0]> = {}) =>
  calcularLibreParaGastar({
    moneda: "CRC",
    diasDelMes: 31,
    hoy: 18,
    ingresoEsperado: 1_850_000,
    presupuestoGasto: 2_075_000,
    compromisos: [
      { id: "a", nombre: "Internet", monto: 42_000 },
      { id: "b", nombre: "Préstamo", monto: 185_000 },
      { id: "c", nombre: "Metas", monto: 150_000 },
      { id: "d", nombre: "Seguro", monto: 48_000 },
    ],
    gastos: Array.from({ length: 18 }, (_, i) => ({ dia: i + 1, valor: 920_000 / 18 })),
    ...over,
  });

describe("el ojo de la cabecera", () => {
  it("«Vie 18 dic»: día de la semana, día y mes, sin depender de la zona del servidor", () => {
    expect(ojoDeHoy("2026-12-18")).toBe("Vie 18 dic");
    expect(ojoDeHoy("2026-12-20")).toBe("Dom 20 dic");
    expect(ojoDeHoy("2027-01-01")).toBe("Vie 1 ene");
    expect(ojoDeHoy("2026-09-09")).toBe("Mié 9 set");
  });
});

describe("las cifras cortas, como las escribe el mockup", () => {
  it("millones con hasta dos decimales, miles sin decimales, lo chico entero", () => {
    expect(cifraCorta(1_850_000, "CRC")).toBe("₡1,85 M");
    expect(cifraCorta(2_000_000, "CRC")).toBe("₡2 M");
    expect(cifraCorta(1_500_000, "CRC")).toBe("₡1,5 M");
    expect(cifraCorta(920_000, "CRC")).toBe("₡920 mil");
    expect(cifraCorta(425_000, "CRC")).toBe("₡425 mil");
    expect(cifraCorta(10_000, "CRC")).toBe("₡10 mil");
    expect(cifraCorta(8_500, "CRC")).toBe("₡8.500");
    expect(cifraCorta(0, "CRC")).toBe("₡0");
  });

  it("desde mil millones los miles van con punto, como todo importe de la app", () => {
    expect(cifraCorta(1_887_650_000, "CRC")).toBe("₡1.887,65 M");
    expect(cifraCorta(12_000_000_000, "CRC")).toBe("₡12.000 M");
  });

  it("lo que redondearía a «1.000 mil» ya se escribe en millones", () => {
    expect(cifraCorta(999_499, "CRC")).toBe("₡999 mil");
    expect(cifraCorta(999_500, "CRC")).toBe("₡1 M");
    expect(cifraCorta(1_004_000, "CRC")).toBe("₡1 M");
    expect(cifraCorta(1_010_000, "CRC")).toBe("₡1,01 M");
  });

  it("con otra moneda y con negativos", () => {
    expect(cifraCorta(1_234_567, "USD")).toBe("$1,23 M");
    expect(cifraCorta(-920_000, "CRC")).toBe("−₡920 mil");
  });
});

describe("los días al pie del gráfico", () => {
  const eje = (hoy: number, dias = 31) => ejeDelRitmo(hoy, dias).map((d) => d.texto);

  it("como el mockup: 1 · 10 · 18 · hoy · 25 · 31", () => {
    expect(eje(18)).toEqual(["1", "10", "18 · hoy", "25", "31"]);
    expect(ejeDelRitmo(18, 31).filter((d) => d.hoy)).toHaveLength(1);
  });

  it("hoy reemplaza al número que tiene a dos días o menos, para no encimarlos", () => {
    expect(eje(11)).toEqual(["1", "11 · hoy", "25", "31"]);
    expect(eje(25)).toEqual(["1", "10", "25 · hoy", "31"]);
    expect(eje(1)).toEqual(["1 · hoy", "10", "25", "31"]);
    expect(eje(31)).toEqual(["1", "10", "25", "31 · hoy"]);
    expect(eje(29)).toEqual(["1", "10", "25", "29 · hoy"]);
  });

  it("en febrero el último es 28", () => {
    expect(eje(14, 28)).toEqual(["1", "10", "14 · hoy", "25", "28"]);
  });
});

describe("la proyección del ritmo", () => {
  it("va de hoy al cierre, al ritmo de hoy, y solo se calcula si se pide", () => {
    const l = libre();
    expect(trazosDelRitmo(l.ritmo, l.hoy)!.proyeccion).toBeUndefined();
    const t = trazosDelRitmo(l.ritmo, l.hoy, { conProyeccion: true })!;
    // Arranca donde está el punto de hoy y termina en el borde derecho del lienzo (318 − 6).
    expect(t.proyeccion).toMatch(new RegExp(`^M${t.hoy.x} ${t.hoy.y}L312 [\\d.]+$`));
  });

  it("si la proyección pasa el presupuesto, entra en la escala: no se sale del dibujo", () => {
    const l = libre({ presupuestoGasto: 900_000 });
    const t = trazosDelRitmo(l.ritmo, l.hoy, { conProyeccion: true })!;
    const yFinal = Number(/L312 ([\d.]+)$/.exec(t.proyeccion!)![1]);
    expect(yFinal).toBeGreaterThanOrEqual(14); // el tope del lienzo
  });

  it("el último día del mes no hay nada que proyectar", () => {
    const l = libre({ hoy: 31, gastos: [{ dia: 31, valor: 500_000 }] });
    expect(trazosDelRitmo(l.ritmo, l.hoy, { conProyeccion: true })!.proyeccion).toBeNull();
  });
});

describe("explorar el gráfico con el dedo", () => {
  it("un punto por cada día que ya pasó; los que no llegaron no se exploran", () => {
    const dias = exploracionDelRitmo(libre().ritmo, fmt);
    expect(dias.map((d) => d.dia)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(exploracionDelRitmo(libre({ hoy: 1 }).ritmo, fmt).map((d) => d.dia)).toEqual([1]);
    expect(exploracionDelRitmo(libre({ hoy: 31 }).ritmo, fmt)).toHaveLength(31);
  });

  it("cada día dice lo gastado hasta ahí y lo que marcaba el ritmo ideal", () => {
    const l = libre();
    const dias = exploracionDelRitmo(l.ritmo, fmt);
    const diez = l.ritmo[9]!;
    expect(dias[9]!.texto).toBe(`Día 10 · ${fmt(diez.real as number)} · ideal ${fmt(diez.ideal)}`);
    expect(dias[0]!.texto).toMatch(/^Día 1 · ₡\d+ · ideal ₡\d+$/);
    // Lo gastado es el acumulado: crece (o se queda) de un día al siguiente.
    const gastado = dias.map((d) => Number(/· ₡(\d+) ·/.exec(d.texto)![1]));
    expect(gastado.every((g, i) => i === 0 || g >= gastado[i - 1]!)).toBe(true);
  });

  it("el cursor cae donde el gráfico dibuja ese día: el 1 en el margen, el último día en el otro", () => {
    const todos = exploracionDelRitmo(libre({ hoy: 31 }).ritmo, fmt);
    // Lienzo de 318 con 6 de margen: 6/318 y 312/318.
    expect(todos[0]!.izquierda).toBe(1.9);
    expect(todos[30]!.izquierda).toBe(98.1);
    expect(todos[15]!.izquierda).toBe(50);
    // Y coincide con el punto de «hoy» del trazo.
    const l = libre();
    const hoy = exploracionDelRitmo(l.ritmo, fmt).at(-1)!;
    const trazo = trazosDelRitmo(l.ritmo, l.hoy)!;
    expect(hoy.izquierda).toBeCloseTo((trazo.hoy.x / 318) * 100, 1);
  });

  it("la etiqueta sigue al cursor, pero entre el 40 y el 60 % para no salirse del gráfico", () => {
    expect(ETIQUETA_DEL_RITMO).toEqual({ desde: 40, hasta: 60 });
    const todos = exploracionDelRitmo(libre({ hoy: 31 }).ritmo, fmt);
    expect(todos[0]!.etiqueta).toBe(40);
    expect(todos[30]!.etiqueta).toBe(60);
    expect(todos[15]!.etiqueta).toBe(50);
    expect(todos.every((d) => d.etiqueta >= 40 && d.etiqueta <= 60)).toBe(true);
  });

  it("la pantalla la entrega con el ritmo, y sin ritmo no hay qué explorar", () => {
    expect(hoyPanelV2(libre(), fmt, "2026-12-18").ritmo?.exploracion).toHaveLength(18);
    expect(hoyPanelV2(libre({ presupuestoGasto: 0 }), fmt, "2026-12-18").ritmo).toBeNull();
    expect(exploracionDelRitmo([], fmt)).toEqual([]);
    expect(exploracionDelRitmo([{ dia: 1, ideal: 10, real: 5 }], fmt)).toEqual([]);
  });
});

describe("la pantalla completa", () => {
  it("las tres cifras del mockup, en su orden y con sus rótulos", () => {
    const vm = hoyPanelV2(libre(), fmt, "2026-12-18");
    expect(vm.cifras).toEqual([
      { etiqueta: "Ingreso", valor: "₡1,85 M", detalle: "esperado" },
      { etiqueta: "Gastado", valor: "₡920 mil", detalle: "a hoy" },
      { etiqueta: "Compromisos", valor: "₡425 mil", detalle: "4 pendientes" },
    ]);
    expect(vm.ojo).toBe("Vie 18 dic");
    expect(vm.etiqueta).toBe("Libre para gastar");
    expect(vm.monto).toBe(505_000);
  });

  it("compromisos: singular, y «al día» cuando no queda ninguno", () => {
    const uno = libre({ compromisos: [{ id: "a", nombre: "Internet", monto: 42_000 }] });
    expect(hoyPanelV2(uno, fmt, "2026-12-18").cifras[2].detalle).toBe("1 pendiente");
    const ninguno = libre({ compromisos: [] });
    expect(hoyPanelV2(ninguno, fmt, "2026-12-18").cifras[2]).toMatchObject({
      valor: "₡0",
      detalle: "al día",
    });
  });

  it("con ritmo trae eje y proyección; sin presupuesto no dibuja nada", () => {
    const vm = hoyPanelV2(libre(), fmt, "2026-12-18");
    expect(vm.ritmo!.eje.map((d) => d.texto)).toEqual(["1", "10", "18 · hoy", "25", "31"]);
    expect(vm.ritmo!.proyeccion).toMatch(/^M/);
    const sin = hoyPanelV2(libre({ presupuestoGasto: 0, compromisos: [] }), fmt, "2026-12-18");
    expect(sin.ritmo).toBeNull();
  });
});

describe("a quién se le muestra el panel", () => {
  const base = { ingresoEsperado: 0, gastoAHoy: 0, veredicto: "sin_presupuesto" as const };

  it("una cuenta sin ingreso, sin gasto y sin presupuesto todavía no tiene nada que leer", () => {
    expect(cuentaSinDatos(base)).toBe(true);
  });

  it("con cualquiera de las tres cosas ya hay panel", () => {
    expect(cuentaSinDatos({ ...base, ingresoEsperado: 1 })).toBe(false);
    expect(cuentaSinDatos({ ...base, gastoAHoy: 1 })).toBe(false);
    expect(cuentaSinDatos({ ...base, veredicto: "al_ritmo" })).toBe(false);
  });
});

describe("el veredicto, como etiqueta de píldora", () => {
  it("con importe: el del mockup, sin «Vas» ni punto final", () => {
    expect(veredictoEnPildora("Vas ₡38.000 por debajo del ritmo ideal.")).toBe(
      "₡38.000 por debajo del ritmo ideal",
    );
    expect(veredictoEnPildora("Vas $1.200 por encima del ritmo ideal.")).toBe(
      "$1.200 por encima del ritmo ideal",
    );
  });

  it("sin importe conserva el verbo: solo pierde el punto", () => {
    expect(veredictoEnPildora("Vas al ritmo del mes.")).toBe("Vas al ritmo del mes");
    expect(veredictoEnPildora("Mes recién iniciado: todavía no hay ritmo que medir.")).toBe(
      "Mes recién iniciado: todavía no hay ritmo que medir",
    );
  });

  it("el panel la entrega así, y la descripción del gráfico conserva la oración entera", () => {
    const abajo = libre({
      gastos: Array.from({ length: 18 }, (_, i) => ({ dia: i + 1, valor: 20_000 })),
    });
    const vm = hoyPanelV2(abajo, fmt, "2026-12-18");
    expect(vm.frase).toMatch(/^₡\d+ por debajo del ritmo ideal$/);
    expect(vm.ritmo!.descripcion).toMatch(/Vas ₡\d+ por debajo del ritmo ideal\.$/);
  });
});

describe("Hoy para una cuenta sin datos: los cuatro asistentes en el armazón v2", () => {
  const asistente = (
    id: string,
    title: string,
    status: "sin_empezar" | "en_curso" | "listo",
    done = 0,
    total = 4,
  ) => ({
    id,
    title,
    purpose: `Para qué sirve ${title}`,
    mobileHref: `/m/configurar/${id}`,
    done,
    total,
    status,
  });

  it("cuenta nueva: los cuatro sin empezar y el botón lleva a Presupuesto", () => {
    const a = arranqueDeHoyV2([
      asistente("presupuesto", "Presupuesto", "sin_empezar"),
      asistente("control", "Control", "sin_empezar"),
      asistente("defensa", "Defensa", "sin_empezar"),
      asistente("crecimiento", "Crecimiento", "sin_empezar"),
    ]);
    expect(a.pasos.map((p) => p.estado)).toEqual([
      "Sin empezar",
      "Sin empezar",
      "Sin empezar",
      "Sin empezar",
    ]);
    expect(a.siguiente?.href).toBe("/m/configurar/presupuesto");
    expect(a.boton).toBe("Empezar con Presupuesto");
  });

  it("a medio camino: «2 de 5», y el botón sigue con el primero sin terminar", () => {
    const a = arranqueDeHoyV2([
      asistente("presupuesto", "Presupuesto", "listo", 4, 4),
      asistente("control", "Control", "en_curso", 2, 5),
      asistente("defensa", "Defensa", "sin_empezar"),
    ]);
    expect(a.pasos.map((p) => p.estado)).toEqual(["Listo", "2 de 5", "Sin empezar"]);
    expect(a.pasos[0]?.listo).toBe(true);
    expect(a.siguiente?.id).toBe("control");
    expect(a.boton).toBe("Seguir con Control");
  });

  it("todos listos, o sin progreso cargado: no hay botón", () => {
    expect(
      arranqueDeHoyV2([asistente("presupuesto", "Presupuesto", "listo", 4, 4)]).boton,
    ).toBeNull();
    const vacio = arranqueDeHoyV2([]);
    expect(vacio.pasos).toEqual([]);
    expect(vacio.siguiente).toBeNull();
    expect(vacio.boton).toBeNull();
  });
});
