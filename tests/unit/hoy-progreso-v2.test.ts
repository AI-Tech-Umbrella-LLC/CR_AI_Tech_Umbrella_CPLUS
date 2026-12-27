/**
 * Hoy · Progreso de `/m` v2 (`lib/hoy-progreso-v2`). Lo que hay que demostrar: qué cuenta como
 * ahorro, contra qué se compara «este año», y que ningún renglón afirma algo que no se sabe.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { OBJETIVO_DE_TASA_DE_AHORRO } from "@/modules/financial-base/engine/health";

import {
  armarCierres,
  cambioEnElAnio,
  cifraDeFila,
  fondoDeProgreso,
  hoyProgresoV2,
  mesMenos,
  mesesDeLaVentana,
  type CierreDeMes,
} from "../../src/app/(mobile)/m/lib/hoy-progreso-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const HOY = "2026-12-18";

const cierre = (mes: string, libre: number, o: Partial<CierreDeMes> = {}): CierreDeMes => ({
  mes,
  ingreso: 1_000_000,
  libre,
  aportes: 0,
  ...o,
});

/** Julio a noviembre, como el mockup: cuatro a favor, noviembre en contra. */
const CINCO = [
  cierre("2026-07", 240_000),
  cierre("2026-08", 330_000),
  cierre("2026-09", 190_000),
  cierre("2026-10", 290_000),
  cierre("2026-11", -46_000),
];

const pantalla = (o: Partial<Parameters<typeof hoyProgresoV2>[0]> = {}) =>
  hoyProgresoV2({
    hoyISO: HOY,
    moneda: "CRC",
    cierres: CINCO,
    libreEnCurso: 505_000,
    fondo: null,
    deudas: null,
    patrimonio: null,
    ...o,
  });

describe("la ventana", () => {
  it("el mes en curso y los cinco anteriores, del más viejo al de hoy", () => {
    expect(mesesDeLaVentana("2026-12")).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("cruza el año hacia atrás", () => {
    expect(mesMenos("2026-01", 1)).toBe("2025-12");
    expect(mesMenos("2026-03", 14)).toBe("2025-01");
    expect(mesesDeLaVentana("2026-02")[0]).toBe("2025-09");
  });
});

describe("qué es ahorro", () => {
  it("lo que quedó libre al cierre, sobre lo que entró", () => {
    // 1.004.000 libres de 5.000.000 → 20 %.
    const vm = pantalla();
    expect(vm.cifra).toBe("20");
    expect(vm.conPorcentaje).toBe(true);
  });

  it("lo que fue a metas e inversiones TAMBIÉN es ahorro: no es consumo", () => {
    // Quien aparta 200.000 por mes y cierra en cero ahorró 20 %, no 0 %.
    const cierres = ["07", "08", "09", "10", "11"].map((m) =>
      cierre(`2026-${m}`, 0, { aportes: 200_000 }),
    );
    expect(pantalla({ cierres }).cifra).toBe("20");
    expect(pantalla({ cierres: cierres.map((c) => ({ ...c, aportes: 0 })) }).cifra).toBe("0");
  });

  it("el mes en curso no entra en la tasa: todavía no cerró", () => {
    expect(pantalla({ libreEnCurso: 5_000_000 }).cifra).toBe(pantalla({ libreEnCurso: 0 }).cifra);
  });

  it("un cierre guardado del mes en curso tampoco: es una foto de mitad de mes", () => {
    const conDiciembre = [...CINCO, cierre("2026-12", 5_000_000)];
    const vm = pantalla({ cierres: conDiciembre });
    expect(vm.cifra).toBe("20");
    expect(vm.pie).toBe("4 de los 5 meses cerrados terminaron a favor");
  });

  it("un cierre de fuera de la ventana no cuenta", () => {
    const conViejo = [...CINCO, cierre("2026-01", 900_000)];
    expect(pantalla({ cierres: conViejo }).cifra).toBe("20");
  });

  it("puede ser negativa: se gastó más de lo que entró", () => {
    const vm = pantalla({ cierres: [cierre("2026-11", -150_000)] });
    expect(vm.cifra).toBe("−15");
  });

  it("sin ningún mes cerrado no inventa un porcentaje", () => {
    const vm = pantalla({ cierres: [] });
    expect(vm.cifra).toBe("—");
    expect(vm.conPorcentaje).toBe(false);
    expect(vm.veredicto).toEqual({ texto: "Todavía no cerró ningún mes", tono: "neutro" });
    expect(vm.pie).toBe("Cuando cierre diciembre, acá vas a ver cuánto ahorraste.");
  });

  it("con ingreso cero en la ventana tampoco divide", () => {
    expect(pantalla({ cierres: [cierre("2026-11", 0, { ingreso: 0 })] }).cifra).toBe("—");
  });
});

describe("el veredicto contra el objetivo de la casa", () => {
  const con = (libre: number) => pantalla({ cierres: [cierre("2026-11", libre)] }).veredicto;

  it("el objetivo es el mismo 20 % del puntaje de salud", () => {
    expect(OBJETIVO_DE_TASA_DE_AHORRO).toBe(0.2);
    expect(leer("src/modules/financial-base/engine/health.ts")).toContain(
      "clamp01(tasaAhorro / OBJETIVO_DE_TASA_DE_AHORRO)",
    );
  });

  it("por encima, en el objetivo y por debajo", () => {
    expect(con(240_000)).toEqual({ texto: "4 puntos sobre tu objetivo de 20 %", tono: "pos" });
    expect(con(200_000)).toEqual({ texto: "En tu objetivo de 20 %", tono: "pos" });
    expect(con(120_000)).toEqual({ texto: "8 puntos bajo tu objetivo de 20 %", tono: "aviso" });
  });

  it("un punto va en singular", () => {
    expect(con(210_000).texto).toBe("1 punto sobre tu objetivo de 20 %");
    expect(con(190_000).texto).toBe("1 punto bajo tu objetivo de 20 %");
  });
});

describe("cuántos meses cerraron a favor", () => {
  it("el del mockup: 4 de los 5", () => {
    expect(pantalla().pie).toBe("4 de los 5 meses cerrados terminaron a favor");
    expect(pantalla().etiqueta).toBe("Ahorro de los últimos 6 meses");
  });

  it("todos a favor, y un solo mes", () => {
    expect(pantalla({ cierres: CINCO.slice(0, 4) }).pie).toBe(
      "Los 4 meses cerrados terminaron a favor",
    );
    expect(pantalla({ cierres: [cierre("2026-11", 10)] }).pie).toBe(
      "El mes cerrado terminó a favor",
    );
    expect(pantalla({ cierres: [cierre("2026-11", -10)] }).pie).toBe(
      "El mes cerrado terminó en contra",
    );
  });

  it("cerrar en cero es a favor: no se gastó de más", () => {
    expect(pantalla({ cierres: [cierre("2026-11", 0)] }).pie).toBe(
      "El mes cerrado terminó a favor",
    );
  });

  it("con menos meses cerrados, el título dice cuántos son", () => {
    expect(pantalla({ cierres: CINCO.slice(2) }).etiqueta).toBe(
      "Ahorro de los últimos 3 meses cerrados",
    );
    expect(pantalla({ cierres: CINCO.slice(4) }).etiqueta).toBe("Ahorro del último mes cerrado");
  });
});

describe("cómo cerró cada mes", () => {
  it("seis barras, de julio a diciembre, con el mes en curso atenuado", () => {
    const { barras } = pantalla();
    expect(barras.map((b) => b.etiqueta)).toEqual(["Jul", "Ago", "Set", "Oct", "Nov", "Dic"]);
    expect(barras.map((b) => b.enCurso)).toEqual([false, false, false, false, false, true]);
  });

  it("el alto es proporcional al mayor, y el mes en contra va marcado", () => {
    const { barras } = pantalla();
    // El mayor es diciembre en curso (505.000): 100. Julio: 240/505 → 48.
    expect(barras[5]!.alto).toBe(100);
    expect(barras[0]!.alto).toBe(48);
    expect(barras[4]).toMatchObject({ enContra: true, alto: 9 });
    expect(barras.filter((b) => b.enContra).map((b) => b.etiqueta)).toEqual(["Nov"]);
  });

  it("una barra chica no desaparece al lado de una grande", () => {
    const { barras } = pantalla({
      cierres: [cierre("2026-10", 5_000_000), cierre("2026-11", 1_000)],
      libreEnCurso: 0,
    });
    expect(barras[4]!.alto).toBe(6);
  });

  it("un mes sin movimientos queda vacío, no en cero «a favor»", () => {
    const vm = pantalla({ cierres: CINCO.slice(2) });
    expect(vm.barras.slice(0, 2).map((b) => b.alto)).toEqual([0, 0]);
    expect(vm.descripcion).toBe(
      "Libre al cierre de julio a diciembre: 2 meses a favor, 1 en contra, " +
        "2 sin movimientos y diciembre en curso",
    );
  });

  it("si no se pudo leer el mes en curso, su barra queda vacía", () => {
    expect(pantalla({ libreEnCurso: null }).barras[5]!.alto).toBe(0);
  });

  it("el gráfico se dice con palabras", () => {
    expect(pantalla().descripcion).toBe(
      "Libre al cierre de julio a diciembre: 4 meses a favor, 1 en contra y diciembre en curso",
    );
  });

  it("la nota nombra el peor mes en contra, con su importe", () => {
    expect(pantalla().nota).toBe("Noviembre cerró ₡46.000 por encima. Diciembre va en curso.");
    const dos = [cierre("2026-09", -120_000), cierre("2026-11", -46_000)];
    expect(pantalla({ cierres: dos }).nota).toBe(
      "Setiembre cerró ₡120.000 por encima. Diciembre va en curso.",
    );
  });

  it("sin meses en contra lo dice; sin meses cerrados no afirma nada", () => {
    expect(pantalla({ cierres: CINCO.slice(0, 4) }).nota).toBe(
      "Ningún mes cerrado terminó en contra. Diciembre va en curso.",
    );
    expect(pantalla({ cierres: [] }).nota).toBe("Diciembre va en curso.");
  });
});

describe("de dónde salen los cierres", () => {
  const mes = (m: string, entra: number, sale: number) => ({
    mes: m,
    realIncome: entra,
    realExpense: sale,
    freeCashflow: entra - sale,
  });

  it("un cierre por mes, con los aportes a metas e inversiones de ese mes", () => {
    const r = armarCierres(
      [mes("2026-11", 1_850_000, 1_638_000), mes("2026-10", 1_800_000, 1_846_000)],
      [
        { fecha: "2026-11-05", valor: 150_000, vinculo: "goal" },
        { fecha: "2026-11-20", valor: 50_000, vinculo: "holding" },
        { fecha: "2026-10-05", valor: 150_000, vinculo: "goal" },
      ],
    );
    expect(r).toEqual([
      { mes: "2026-10", ingreso: 1_800_000, libre: -46_000, aportes: 150_000 },
      { mes: "2026-11", ingreso: 1_850_000, libre: 212_000, aportes: 200_000 },
    ]);
  });

  it("el pago de una deuda, una póliza o un gasto suelto NO es ahorro", () => {
    const r = armarCierres(
      [mes("2026-11", 1_000_000, 1_000_000)],
      [
        { fecha: "2026-11-05", valor: 185_000, vinculo: "debt" },
        { fecha: "2026-11-06", valor: 48_000, vinculo: "policy" },
        { fecha: "2026-11-07", valor: 30_000, vinculo: null },
        { fecha: "2026-11-08", valor: -20_000, vinculo: "goal" },
      ],
    );
    expect(r[0]!.aportes).toBe(0);
  });

  it("un mes sin ningún movimiento no «cerró a favor»: no se sabe nada de él", () => {
    const r = armarCierres(
      [mes("2026-09", 0, 0), mes("2026-10", 0, 12_000), mes("2026-11", 900_000, 0)],
      [],
    );
    expect(r.map((c) => c.mes)).toEqual(["2026-10", "2026-11"]);
    // Y la pantalla lo dibuja vacío, sin contarlo entre los meses cerrados.
    const vm = pantalla({ cierres: r });
    expect(vm.pie).toBe("1 de los 2 meses cerrados terminaron a favor");
    expect(vm.barras[2]!.alto).toBe(0);
  });
});

describe("el fondo", () => {
  const plan = {
    emergency: { current: 650_000, target: 1_000_000 },
    peace: { current: 2_340_000, target: 3_600_000, months: 6 },
    currency: "CRC",
  };

  it("el de emergencia, en importes", () => {
    const vm = pantalla({ fondo: fondoDeProgreso({ ...plan, activeFund: "emergency" }) });
    expect(vm.filas[0]).toEqual({
      id: "fondo",
      titulo: "Fondo de emergencia",
      detalle: "₡650.000 de ₡1 M",
      dato: "65 %",
      tono: null,
      anillo: 65,
      href: "/m/fondos",
    });
  });

  it("va en la moneda del fondo, aunque la pantalla se vea en otra", () => {
    const fondo = fondoDeProgreso({ ...plan, activeFund: "emergency" });
    const deudas = { ahora: 900, antes: 1_000, desde: "2025-12" };
    const vm = pantalla({ moneda: "USD", fondo, deudas });
    expect(vm.filas.map((f) => [f.id, f.detalle, f.dato])).toEqual([
      ["fondo", "₡650.000 de ₡1 M", "65 %"],
      // Lo que no es un fondo sigue en la de visualización.
      ["deudas", "Bajaron este año", "−$100"],
    ]);
  });

  it("el de paz, en meses cubiertos: el renglón del mockup", () => {
    const vm = pantalla({ fondo: fondoDeProgreso({ ...plan, activeFund: "peace" }) });
    expect(vm.filas[0]).toMatchObject({
      titulo: "Fondo de paz",
      detalle: "3,9 de 6 meses cubiertos",
      dato: "65 %",
      anillo: 65,
    });
  });

  it("pasado del objetivo no dice más de 100 % ni más meses de los que son", () => {
    const sobrado = { ...plan.peace, current: 9_000_000 };
    const vm = pantalla({
      fondo: fondoDeProgreso({ ...plan, peace: sobrado, activeFund: "peace" }),
    });
    expect(vm.filas[0]).toMatchObject({ detalle: "6,0 de 6 meses cubiertos", dato: "100 %" });
  });

  it("con los dos completos lo dice, y sin plan no hay renglón", () => {
    const vm = pantalla({ fondo: fondoDeProgreso({ ...plan, activeFund: "done" }) });
    expect(vm.filas[0]).toMatchObject({ titulo: "Fondos de defensa", dato: "100 %", anillo: 100 });
    expect(pantalla({ fondo: null }).filas).toEqual([]);
  });
});

describe("contra qué se compara «este año»", () => {
  const serie = (puntos: [string, number][]) => puntos.map(([mes, valor]) => ({ mes, valor }));

  it("contra el último cierre anterior a enero", () => {
    const s = serie([
      ["2025-11", 90],
      ["2025-12", 100],
      ["2026-06", 70],
      ["2026-12", 40],
    ]);
    expect(cambioEnElAnio(s, "2026-12")).toEqual({ ahora: 40, antes: 100, desde: "2025-12" });
  });

  it("enero ya es este año: la referencia es diciembre, no enero", () => {
    const s = serie([
      ["2025-12", 100],
      ["2026-01", 95],
      ["2026-12", 40],
    ]);
    expect(cambioEnElAnio(s, "2026-12")).toEqual({ ahora: 40, antes: 100, desde: "2025-12" });
  });

  it("una cuenta que empezó este año se compara contra su primer mes", () => {
    const s = serie([
      ["2026-03", 100],
      ["2026-12", 40],
    ]);
    expect(cambioEnElAnio(s, "2026-12")).toEqual({ ahora: 40, antes: 100, desde: "2026-03" });
  });

  it("con un solo punto no hay contra qué comparar; sin puntos, nada", () => {
    expect(cambioEnElAnio(serie([["2026-12", 40]]), "2026-12")).toEqual({
      ahora: 40,
      antes: null,
      desde: null,
    });
    expect(cambioEnElAnio([], "2026-12")).toBeNull();
  });

  it("un punto fechado a futuro no es «ahora»", () => {
    const s = serie([
      ["2025-12", 100],
      ["2026-12", 40],
      ["2027-01", 5],
    ]);
    expect(cambioEnElAnio(s, "2026-12")?.ahora).toBe(40);
  });
});

describe("deudas y patrimonio", () => {
  it("las deudas que bajan son la buena noticia: el renglón del mockup", () => {
    const vm = pantalla({ deudas: { ahora: 4_490_000, antes: 5_100_000, desde: "2025-12" } });
    expect(vm.filas[0]).toEqual({
      id: "deudas",
      titulo: "Deudas",
      detalle: "Bajaron este año",
      dato: "−₡610.000",
      tono: "pos",
      href: "/m/deudas",
    });
  });

  it("si subieron, lo dice y va en rojo", () => {
    const vm = pantalla({ deudas: { ahora: 5_100_000, antes: 4_490_000, desde: "2025-12" } });
    expect(vm.filas[0]).toMatchObject({
      detalle: "Subieron este año",
      dato: "+₡610.000",
      tono: "neg",
    });
  });

  it("una cuenta de este año dice desde cuándo, no «este año»", () => {
    const vm = pantalla({ deudas: { ahora: 400_000, antes: 900_000, desde: "2026-03" } });
    expect(vm.filas[0]!.detalle).toBe("Bajaron desde marzo");
  });

  it("sin historia muestra el saldo, sin afirmar un cambio", () => {
    const vm = pantalla({ deudas: { ahora: 4_490_000, antes: null, desde: null } });
    expect(vm.filas[0]).toMatchObject({
      detalle: "Último registro",
      dato: "₡4,49 M",
      tono: null,
    });
  });

  it("quien no tiene ni tuvo deudas no ve el renglón", () => {
    expect(pantalla({ deudas: { ahora: 0, antes: 0, desde: "2025-12" } }).filas).toEqual([]);
    expect(pantalla({ deudas: { ahora: 0, antes: null, desde: null } }).filas).toEqual([]);
    // Pero quien las terminó de pagar este año sí: es la mejor noticia de la pantalla.
    const pagadas = pantalla({ deudas: { ahora: 0, antes: 800_000, desde: "2025-12" } });
    expect(pagadas.filas[0]).toMatchObject({ detalle: "Bajaron este año", dato: "−₡800.000" });
  });

  it("el patrimonio que crece: el renglón del mockup", () => {
    const vm = pantalla({
      patrimonio: { ahora: 19_145_000, antes: 17_045_000, desde: "2025-12" },
    });
    expect(vm.filas[0]).toEqual({
      id: "patrimonio",
      titulo: "Patrimonio neto",
      detalle: "Creció este año",
      dato: "+₡2,1 M",
      tono: "pos",
      href: "/m/patrimonio",
    });
  });

  it("si bajó lo dice; y un patrimonio negativo sin historia conserva su signo", () => {
    const bajo = pantalla({ patrimonio: { ahora: 900_000, antes: 1_200_000, desde: "2025-12" } });
    expect(bajo.filas[0]).toMatchObject({
      detalle: "Bajó este año",
      dato: "−₡300.000",
      tono: "neg",
    });
    const negativo = pantalla({ patrimonio: { ahora: -250_000, antes: null, desde: null } });
    expect(negativo.filas[0]).toMatchObject({ detalle: "Último registro", dato: "−₡250.000" });
  });

  it("los tres renglones van en el orden del mockup", () => {
    const vm = pantalla({
      fondo: { tipo: "completos" },
      deudas: { ahora: 1, antes: 2, desde: "2025-12" },
      patrimonio: { ahora: 2, antes: 1, desde: "2025-12" },
    });
    expect(vm.filas.map((f) => f.id)).toEqual(["fondo", "deudas", "patrimonio"]);
  });

  it("un importe entra entero hasta el millón y corto desde ahí", () => {
    expect(cifraDeFila(610_000, "CRC")).toBe("₡610.000");
    expect(cifraDeFila(999_999, "CRC")).toBe("₡999.999");
    expect(cifraDeFila(2_100_000, "CRC")).toBe("₡2,1 M");
    expect(cifraDeFila(-2_100_000, "CRC")).toBe("₡2,1 M");
    expect(cifraDeFila(1_234, "USD")).toBe("$1.234");
  });
});

describe("la pantalla es el mockup, y solo con el shell v2", () => {
  const componente = leer("src/app/(mobile)/m/components/v2/hoy-progreso-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/mis-acciones/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/hoy-progreso-datos.ts");

  it("toda clase es del mockup portado (`mk-`), y es de servidor sin librería de gráficos", () => {
    const clases = [...componente.matchAll(/(?:className=|: )"((?:mk-[\w-]+ ?)+)"/g)].flatMap((m) =>
      m[1]!.split(/\s+/),
    );
    expect(clases.length).toBeGreaterThan(15);
    // `mkv-explorable` es la envoltura viva de las barras explorables (`mockup-v2-vivo.css`).
    expect(componente).not.toMatch(/className="(?!mkv?-)/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    expect(componente).toContain("Cómo cerró cada mes");
    expect(componente).toContain("Libre al cierre");
  });

  it("con la bandera apagada «Progreso» es la pantalla de siempre", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && tab === "progreso"\) \{/);
    expect(pagina.indexOf("<HoyProgresoV2")).toBeLessThan(pagina.indexOf("<AccionesManager"));
  });

  it("lo que una fuente no entrega llega como «no se sabe», nunca como cero", () => {
    expect(datos).toContain("getLibreParaGastar().catch(() => null)");
    expect(datos).toContain("getDefenseFundsReport().catch(() => null)");
    expect(datos).toContain("libreEnCurso: libre?.monto ?? null");
    expect(datos).toContain("fondo: fondos ? fondoDeProgreso(fondos) : null");
  });
});

describe("«Cómo cerró cada mes» se explora barra por barra", () => {
  it("cada barra dice cómo cerró su mes; la del mes en curso, lo libre a hoy", () => {
    const barras = pantalla().barras;
    expect(barras).toHaveLength(6);
    for (const b of barras.slice(0, -1))
      expect(b.texto).toMatch(/^\w{3} · (cerró .+ (a favor|por encima)|sin movimientos)$/);
    expect(barras.at(-1)!.texto).toMatch(/^Dic · en curso · .+505\.000 libres$/);
  });
});
