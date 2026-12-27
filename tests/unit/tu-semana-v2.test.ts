/**
 * «Tu semana» (H-06), el view-model puro (`lib/tu-semana-v2`). Lo que hay que demostrar: que la
 * semana va de lunes a domingo aunque cambie el mes, que el ritmo leído a un día pasado es el del
 * motor, que el sobre se elige por su parte de la semana y en su moneda, y que sin datos lo dice.
 * Todas las cifras son inventadas.
 */
import { describe, expect, it } from "vitest";

import { todayISOInTz } from "@/lib/time/user-time-core";
import { detectarRitmo } from "@/lib/rhythm/spend-pace";
import type { Action } from "@/modules/actions/types";
import {
  calcularLibreParaGastar,
  type EntradaLibreParaGastar,
} from "@/modules/financial-base/engine/free-to-spend";

import {
  diaDelRitmo,
  mejorSobre,
  mesesDe,
  rangoDe,
  ritmoAlDia,
  semanasDe,
  tuSemanaV2,
  type AnomaliaDeTuSemana,
  type EntradaTuSemana,
  type GastoDeLaSemana,
  type SobreDelMes,
} from "../../src/app/(mobile)/m/lib/tu-semana-v2";

const HOY = "2026-12-23"; // miércoles

const mes = (o: Partial<EntradaLibreParaGastar> = {}) =>
  calcularLibreParaGastar({
    moneda: "CRC",
    diasDelMes: 31,
    hoy: 23,
    ingresoEsperado: 1_000_000,
    presupuestoGasto: 620_000,
    compromisos: [],
    gastos: [
      { dia: 5, valor: 80_000 },
      { dia: 16, valor: 90_000 },
      { dia: 22, valor: 200_000 },
    ],
    ...o,
  });

const sobre = (o: Partial<SobreDelMes> & { id: string }): SobreDelMes => ({
  nombre: o.id,
  presupuesto: 310_000,
  moneda: "CRC",
  peso: o.presupuesto ?? 310_000,
  derivado: false,
  ...o,
});

let n = 0;
const gasto = (fecha: string, valor: number, categoriaId = "comida"): GastoDeLaSemana => ({
  id: `g${n++}`,
  fecha,
  valor,
  categoriaId,
});

const accion = (o: Partial<Action> = {}): Action => ({
  key: "insight:orden:x",
  kind: "orden",
  title: "Balanceá Restaurantes",
  why: "Va ₡8.500 por encima.",
  impact: { kind: "monto", value: 8_500, currency: "CRC", label: "₡8.500 por encima del sobre" },
  effort: "2 minutos",
  route: "/gastos",
  teach: "",
  source: "insight",
  weights: { deudas: 1, orden: 1, proteger: 1, crecer: 1 },
  ...o,
});

const historia = [gasto("2026-10-10", 50_000), gasto("2026-11-10", 50_000)];

const entrada = (o: Partial<EntradaTuSemana> = {}): EntradaTuSemana => ({
  hoyISO: HOY,
  moneda: "CRC",
  gastos: [...historia, gasto("2026-12-16", 40_000), gasto("2026-12-22", 12_000)],
  meses: { "2026-12": { libre: mes(), sobres: [sobre({ id: "comida", nombre: "Comida" })] } },
  senales: [],
  anomalias: { pasada: [], enCurso: [] },
  plan: { hero: accion(), now: [] },
  conCrecimiento: true,
  ...o,
});

describe("la semana va de lunes a domingo", () => {
  it.each([
    ["miércoles", "2026-12-23", "2026-12-14", "2026-12-20", "2026-12-21"],
    ["lunes", "2026-12-21", "2026-12-14", "2026-12-20", "2026-12-21"],
    ["domingo", "2026-12-27", "2026-12-14", "2026-12-20", "2026-12-21"],
    ["cambio de año", "2027-01-05", "2026-12-28", "2027-01-03", "2027-01-04"],
    ["bisiesto", "2028-03-06", "2028-02-28", "2028-03-05", "2028-03-06"],
  ])("%s", (_n, hoy, desde, hasta, lunes) => {
    const s = semanasDe(hoy);
    expect(s.pasada).toEqual({ desde, hasta, corte: hasta });
    expect(s.enCurso.desde).toBe(lunes);
    expect(s.enCurso.corte).toBe(hoy);
  });

  it("depende del día de la persona, no del reloj del servidor", () => {
    // Domingo 20 a las 20:00 en Costa Rica: en UTC ya es lunes 21.
    const ahora = new Date("2026-12-21T02:00:00Z");
    expect(semanasDe(todayISOInTz("America/Costa_Rica", ahora)).pasada.desde).toBe("2026-12-07");
    expect(semanasDe(todayISOInTz("UTC", ahora)).pasada.desde).toBe("2026-12-14");
  });

  it("escribe el rango, también a caballo de dos meses", () => {
    expect(rangoDe(semanasDe(HOY).pasada)).toBe("14 al 20 de diciembre");
    expect(rangoDe(semanasDe("2027-01-05").pasada)).toBe("28 de diciembre al 3 de enero");
    expect(mesesDe(semanasDe("2027-01-05").pasada)).toEqual(["2026-12", "2027-01"]);
    // La que está en curso solo toca el mes que viene cuando llega.
    expect(mesesDe(semanasDe("2026-12-29").enCurso)).toEqual(["2026-12"]);
  });

  it("si el domingo cayó 1 o 2, el ritmo se lee al cierre del mes anterior", () => {
    // Domingo 1 de noviembre de 2026.
    expect(diaDelRitmo(semanasDe("2026-11-04").pasada, "pasada")).toBe("2026-10-31");
    // Domingo 3 de enero de 2027: ya hay ritmo que medir.
    expect(diaDelRitmo(semanasDe("2027-01-05").pasada, "pasada")).toBe("2027-01-03");
    // La semana en curso siempre se lee hoy.
    expect(diaDelRitmo(semanasDe("2026-12-01").enCurso, "enCurso")).toBe("2026-12-01");
  });
});

describe("el ritmo leído a un día que ya pasó", () => {
  const base: EntradaLibreParaGastar = {
    moneda: "CRC",
    diasDelMes: 30,
    hoy: 24,
    ingresoEsperado: 1_500_000,
    presupuestoGasto: 900_000,
    compromisos: [
      { id: "debt:a", nombre: "Préstamo", monto: 150_000 },
      { id: "goal:b", nombre: "Viaje", monto: 60_000 },
    ],
    gastos: [
      { dia: 1, valor: 20_000 },
      { dia: 4, valor: 150_000, compromisoId: "debt:a" },
      { dia: 9, valor: 210_000 },
      { dia: 15, valor: 95_000 },
      { dia: 21, valor: 40_000, compromisoId: "goal:b" },
      { dia: 23, valor: 260_000 },
    ],
  };

  it.each([
    ["mes en curso", base],
    ["mes cerrado, con un compromiso a medio pagar", { ...base, hoy: 30 }],
    [
      "con quincenas distintas",
      {
        ...base,
        cobros: [
          { dia: 1, monto: 9 },
          { dia: 15, monto: 5 },
        ],
      },
    ],
    ["sin presupuesto", { ...base, presupuestoGasto: 0, compromisos: [] }],
  ])("es el mismo desvío y el mismo veredicto del motor: %s", (_n, e) => {
    const libre = calcularLibreParaGastar(e);
    for (let dia = 1; dia <= e.hoy; dia++) {
      const deVerdad = calcularLibreParaGastar({
        ...e,
        hoy: dia,
        gastos: e.gastos.filter((g) => g.dia <= dia),
      });
      const leido = ritmoAlDia(libre, dia);
      expect(leido.desvio, `día ${dia}`).toBeCloseTo(deVerdad.desvio, 1);
      expect(leido.veredicto, `día ${dia}`).toBe(deVerdad.veredicto);
    }
  });

  it("la semana pasada se lee al domingo y la que está en curso, a hoy", () => {
    const { pasada, enCurso } = tuSemanaV2(entrada()).semanas;
    // Día 20: van 170.000 y el ideal son 400.000. Día 23: 370.000 de 460.000.
    expect(pasada.ritmo).toEqual({
      cuando: "Así ibas el domingo 20",
      veredicto: "₡230.000 por debajo del ritmo ideal",
      tono: "pos",
      detalle: null,
    });
    expect(enCurso.ritmo.cuando).toBe("Así vas hoy");
    expect(enCurso.ritmo.veredicto).toBe("₡90.000 por debajo del ritmo ideal");
  });

  it("si ya no queda nada libre, eso se dice, y se dice como de hoy", () => {
    const vm = tuSemanaV2(
      entrada({ meses: { "2026-12": { libre: mes({ ingresoEsperado: 300_000 }), sobres: [] } } }),
    );
    expect(vm.semanas.pasada.ritmo.cuando).toBe("Así vas hoy");
    expect(vm.semanas.pasada.ritmo.tono).toBe("neg");
  });

  it("un mes cerrado no se cuenta en presente", () => {
    const con = (o: Partial<EntradaLibreParaGastar>) =>
      tuSemanaV2(
        entrada({
          hoyISO: "2026-11-04",
          meses: { "2026-10": { libre: mes({ hoy: 31, ...o }), sobres: [] } },
        }),
      ).semanas.pasada.ritmo;
    expect(con({}).cuando).toBe("Así cerró octubre");
    expect(con({ ingresoEsperado: 300_000 }).veredicto).toBe(
      "Gastaste o comprometiste ₡70.000 más que tu ingreso previsto",
    );
    expect(con({ presupuestoGasto: 0 }).veredicto).toBe("Octubre no tuvo presupuesto de gasto");
    expect(con({ ingresoEsperado: 0 }).veredicto).toBe("Octubre no tiene ingresos registrados");
  });

  it("sin ritmo que medir, no le pone fecha", () => {
    const con = (o: Partial<EntradaLibreParaGastar>, hoyISO = HOY) =>
      tuSemanaV2(
        entrada({ hoyISO, meses: { [hoyISO.slice(0, 7)]: { libre: mes(o), sobres: [] } } }),
      ).semanas.enCurso.ritmo.cuando;
    expect(con({ presupuestoGasto: 0 })).toBeNull();
    expect(con({ ingresoEsperado: 0 })).toBeNull();
    expect(con({ hoy: 1, gastos: [] }, "2026-12-01")).toBeNull();
    expect(tuSemanaV2(entrada({ meses: {} })).semanas.pasada.ritmo.cuando).toBeNull();
  });

  it("en curso nombra el sobre que va más rápido, con la cuenta de `detectarRitmo`", () => {
    const senales = detectarRitmo({
      sobres: [{ categoryId: "r", path: "Restaurantes", budget: 80_000, spent: 78_000 }],
      dia: 23,
      diasDelMes: 31,
      currency: "CRC",
    });
    const { pasada, enCurso } = tuSemanaV2(entrada({ senales })).semanas;
    expect(enCurso.ritmo.detalle).toBe(
      "Restaurantes es el sobre que va más rápido: quedan ₡2.000 para 8 días.",
    );
    expect(pasada.ritmo.detalle).toBeNull();
  });
});

describe("el sobre que mejor se portó", () => {
  const semana = semanasDe(HOY).pasada;
  const elegir = (sobres: SobreDelMes[], gastos: GastoDeLaSemana[]) =>
    mejorSobre({ gastos, meses: { "2026-12": { libre: null, sobres } } }, semana);

  it("gana el que más por debajo de su parte quedó, entre los que se usaron", () => {
    const r = elegir(
      [sobre({ id: "comida" }), sobre({ id: "ocio" }), sobre({ id: "sin-uso" })],
      [gasto("2026-12-15", 60_000, "comida"), gasto("2026-12-16", 20_000, "ocio")],
    );
    expect(r?.sobre.id).toBe("ocio");
    expect(r?.parte).toBeCloseTo(70_000); // 310.000 / 31 × 7
  });

  it("no cuenta el que ya se pasó en el mes, el derivado ni el que casi no pesa", () => {
    expect(
      elegir(
        [
          sobre({ id: "pasado" }),
          sobre({ id: "cuota", derivado: true }),
          sobre({ id: "chico", presupuesto: 9_000 }),
        ],
        [
          gasto("2026-12-02", 400_000, "pasado"),
          gasto("2026-12-15", 1_000, "pasado"),
          gasto("2026-12-15", 1_000, "cuota"),
          gasto("2026-12-15", 100, "chico"),
        ],
      ),
    ).toBeNull();
  });

  it("los gastos del lunes siguiente no entran", () => {
    expect(elegir([sobre({ id: "comida" })], [gasto("2026-12-21", 1_000)])).toBeNull();
  });

  it("a caballo de dos meses, cada día vale según el presupuesto de su mes", () => {
    const r = mejorSobre(
      {
        gastos: [gasto("2026-12-30", 10_000), gasto("2027-01-02", 5_000)],
        meses: {
          "2026-12": { libre: null, sobres: [sobre({ id: "comida", presupuesto: 310_000 })] },
          "2027-01": { libre: null, sobres: [sobre({ id: "comida", presupuesto: 620_000 })] },
        },
      },
      semanasDe("2027-01-05").pasada,
    );
    expect(r?.parte).toBeCloseTo(4 * 10_000 + 3 * 20_000);
    expect(r?.gastado).toBeCloseTo(15_000);
  });

  describe("a caballo de dos meses", () => {
    const enero = semanasDe("2027-01-05").pasada;
    const con = (dic: SobreDelMes[], ene: SobreDelMes[], gastos: GastoDeLaSemana[]) =>
      mejorSobre(
        {
          gastos,
          meses: {
            "2026-12": { libre: null, sobres: dic },
            "2027-01": { libre: null, sobres: ene },
          },
        },
        enero,
      );
    const comida = sobre({ id: "comida" });

    it("con presupuesto en uno solo, cuentan los días de ese mes", () => {
      expect(con([], [comida], [gasto("2027-01-02", 5_000)])?.parte).toBeCloseTo(30_000);
      expect(con([comida], [], [gasto("2026-12-30", 5_000)])?.parte).toBeCloseTo(40_000);
    });

    it("si gastó en el mes sin presupuesto, no se compara", () => {
      expect(
        con([], [comida], [gasto("2026-12-30", 5_000), gasto("2027-01-02", 4_000)]),
      ).toBeNull();
    });

    it("si se pasó en el mes que terminó, no es el que mejor se portó", () => {
      expect(
        con([comida], [comida], [gasto("2026-12-05", 400_000), gasto("2026-12-30", 5_000)]),
      ).toBeNull();
    });
  });

  it("si los sobres no se pudieron leer, no dice que no hay", () => {
    const vm = tuSemanaV2(entrada({ meses: { "2026-12": { libre: mes(), sobres: null } } }));
    expect(vm.semanas.pasada.sobre?.titulo).toBe("No pudimos leer tus sobres");
  });

  it("un sobre en dólares se lee en dólares aunque la app muestre colones", () => {
    const vm = tuSemanaV2(
      entrada({
        gastos: [...historia, gasto("2026-12-16", 20_000, "viajes")],
        meses: {
          "2026-12": {
            libre: mes(),
            sobres: [
              sobre({
                id: "viajes",
                nombre: "Viajes",
                presupuesto: 620,
                moneda: "USD",
                peso: 310_000,
              }),
            ],
          },
        },
      }),
    );
    expect(vm.semanas.pasada.sobre).toEqual({
      titulo: "Viajes",
      texto: "Usó $40 de los $140 que le tocaban en la semana.",
    });
    expect(vm.semanas.pasada.gastado).toBe("₡20.000");
  });

  it("sin sobres con presupuesto, o sin ninguno por debajo, lo dice sin reproche", () => {
    const con = (sobres: SobreDelMes[], valor = 40_000) =>
      tuSemanaV2(
        entrada({
          gastos: [...historia, gasto("2026-12-16", valor)],
          meses: { "2026-12": { libre: mes(), sobres } },
        }),
      ).semanas.pasada.sobre?.titulo;
    expect(con([])).toBe("Todavía no hay sobres con presupuesto");
    expect(con([sobre({ id: "comida" })], 200_000)).toBe("Esta vez no hay uno para destacar");
  });
});

describe("lo inusual", () => {
  const movimiento = (fecha: string): AnomaliaDeTuSemana => ({
    tipo: "movimiento",
    id: "a",
    categoriaId: "comida",
    categoriaNombre: "Restaurantes",
    valor: 45_000,
    media: 15_000,
    umbral: 25_000,
    veces: 3,
    fecha,
    comercio: "Comercio de prueba",
    mes: "2026-12",
  });
  const categoria: AnomaliaDeTuSemana = {
    tipo: "categoria",
    categoriaId: "comida",
    categoriaNombre: "Restaurantes",
    valor: 160_000,
    promedio: 100_000,
    umbral: 130_000,
    veces: 1.6,
    mes: "2026-12",
  };
  const con = (pasada: AnomaliaDeTuSemana[], o: Partial<EntradaTuSemana> = {}) =>
    tuSemanaV2(entrada({ anomalias: { pasada, enCurso: [] }, ...o })).semanas.pasada.inusual;

  it("primero el gasto puntual de esa semana, con su comercio", () => {
    expect(con([categoria, movimiento("2026-12-17")])).toEqual({
      titulo: "Comercio de prueba",
      texto: "₡45.000 el jue 17 dic: 3 veces lo que solés gastar cada vez en Restaurantes.",
    });
  });

  it("un gasto de otra semana no cuenta; el sobre que se movió en esta, sí", () => {
    expect(con([movimiento("2026-12-03"), categoria])?.texto).toBe(
      "₡160.000 en diciembre hasta el 20: 1,6 veces tu promedio de los tres meses anteriores.",
    );
    expect(con([{ ...categoria, categoriaId: "otra" }])?.titulo).toBe("Nada fuera de lo normal");
  });

  it("un sobre inusual cuenta solo si se movió en la semana dentro de ese mes", () => {
    const vm = tuSemanaV2(
      entrada({
        hoyISO: "2027-01-05",
        gastos: [...historia, gasto("2026-12-05", 160_000), gasto("2027-01-02", 1_000)],
        anomalias: { pasada: [categoria], enCurso: [] },
      }),
    );
    expect(vm.semanas.pasada.inusual?.titulo).toBe("Nada fuera de lo normal");
  });

  it("con gastos en un sobre sin historia, aclara que ese no se pudo comparar", () => {
    const con1 = (cat: string) =>
      con([], { gastos: [...historia, gasto("2026-12-16", 900_000, cat)] })?.texto;
    expect(con1("comida")).toBe("No vimos gastos muy por encima de los que solés hacer.");
    expect(con1("nueva")).toContain("En los nuevos todavía no hay con qué comparar");
  });

  it("sin dos meses de historia no afirma que todo es normal", () => {
    expect(con([], { gastos: [gasto("2026-12-16", 40_000)] })?.titulo).toBe(
      "Todavía no hay con qué comparar",
    );
  });
});

describe("una sola acción, la del motor", () => {
  const con = (o: Partial<EntradaTuSemana>) => tuSemanaV2(entrada(o)).accion;

  it("la primera del plan, con su impacto y el enlace a su detalle", () => {
    expect(con({ plan: { hero: accion(), now: [accion({ key: "otra" })] } })).toEqual({
      titulo: "Balanceá Restaurantes",
      por: "Va ₡8.500 por encima.",
      ganancia: null,
      href: "/m/mis-acciones?accion=insight%3Aorden%3Ax",
    });
  });

  it("el impacto se destaca solo cuando es lo que se gana", () => {
    const hero = accion({
      source: "surplus",
      impact: { kind: "monto", value: 19_000, label: "₡19.000 de interés que no pagás" },
    });
    expect(con({ plan: { hero, now: [] } }).ganancia).toBe("₡19.000 de interés que no pagás");
  });

  it("sin Crecimiento en el plan, no propone ir a una pantalla cerrada", () => {
    const plan = {
      hero: accion({ key: "a", kind: "crecer" as const, route: "/patrimonio" }),
      now: [
        accion({ key: "b", kind: "proteger" as const, route: "/patrimonio/proteccion" }),
        accion({ key: "c", title: "Revisá tus sobres" }),
      ],
    };
    expect(con({ plan, conCrecimiento: false }).titulo).toBe("Revisá tus sobres");
    expect(con({ plan }).href).toContain("accion=a");
  });

  it("sin nada pendiente, o si el plan no llegó, no hay botón", () => {
    expect(con({ plan: { hero: null, now: [] } })).toMatchObject({
      titulo: "Por ahora no hay una acción para proponerte",
      href: null,
    });
    expect(con({ plan: null })).toMatchObject({ titulo: "No pudimos traer tu acción", href: null });
  });
});

describe("con pocos datos", () => {
  it("cuenta nueva: una sola invitación en vez de cuatro tarjetas vacías", () => {
    const libre = mes({ gastos: [], ingresoEsperado: 0, presupuestoGasto: 0 });
    const vm = tuSemanaV2(entrada({ gastos: [], meses: { "2026-12": { libre, sobres: [] } } }));
    expect(vm.nueva?.titulo).toBe("Tu semana empieza con el primer gasto");
    expect(tuSemanaV2(entrada({ gastos: [] })).nueva).toBeNull(); // ya tiene presupuesto
  });

  it("una semana sin gastos lo dice y no inventa un sobre ni algo inusual", () => {
    const { pasada, enCurso } = tuSemanaV2(entrada({ gastos: historia })).semanas;
    for (const s of [pasada, enCurso]) {
      expect(s).toMatchObject({ gastado: null, sobre: null, inusual: null });
      expect(s.vacia).not.toBeNull();
    }
    expect(pasada.vacia?.titulo).toBe("No hay gastos registrados en esta semana");
  });

  it("quien empezó esta semana todavía no tiene una completa", () => {
    const vm = tuSemanaV2(entrada({ gastos: [gasto("2026-12-22", 5_000)] }));
    expect(vm.semanas.pasada.vacia?.titulo).toBe("Todavía no hay una semana completa");
    expect(vm.semanas.enCurso.gastado).toBe("₡5.000");
  });

  it("una cifra de nueve dígitos sale completa", () => {
    const vm = tuSemanaV2(entrada({ gastos: [...historia, gasto("2026-12-16", 123_456_789)] }));
    expect(vm.semanas.pasada.gastado).toBe("₡123.456.789");
  });
});
