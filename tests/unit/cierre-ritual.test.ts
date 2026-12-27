/**
 * El ritual de cierre de mes: el motor puro. Lo que hay que demostrar: que habla del mes correcto
 * en los bordes del calendario, que no inventa logros y que el aprendizaje sale de hechos.
 * Todos los datos son sintéticos.
 */
import { describe, expect, it } from "vitest";

import {
  aprendizajeDelMes,
  logrosDelMes,
  mesDelRitual,
  nombreDelMes,
  ritualDeCierre,
  type EntradaDelRitual,
  type MovimientoDelRitual,
  type SobreDelRitual,
} from "@/lib/cierre-ritual/engine";
import { todayISOInTz } from "@/lib/time/user-time-core";

const mov = (m: Partial<MovimientoDelRitual> = {}): MovimientoDelRitual => ({
  fecha: "2026-11-03",
  esIngreso: false,
  esGasto: !m.esIngreso,
  sinSobre: false,
  monto: 10_000,
  moneda: "CRC",
  valor: 10_000,
  vinculo: null,
  vinculoId: null,
  automatico: false,
  cuentaEnPresupuesto: true,
  ...m,
});
const sobre = (path: string, budget: number, spent: number, s: Partial<SobreDelRitual> = {}) => ({
  categoryId: path,
  path,
  budget,
  spent,
  currency: "CRC",
  pesoBudget: budget,
  derivado: false,
  ...s,
});
const NOVIEMBRE = { year: 2026, month: 11, enCurso: false };
const entrada = (e: Partial<EntradaDelRitual> = {}): EntradaDelRitual => ({
  mes: NOVIEMBRE,
  moneda: "CRC",
  veredicto: "Cerró ₡40.000 por debajo del presupuesto",
  gastado: 760_000,
  presupuesto: 800_000,
  movimientos: Array.from({ length: 6 }, () => mov()),
  sobres: [],
  gastosDelMes: [],
  gastosDelMesAnterior: null,
  compromisos: [],
  aRuta: (r) => `/m${r}`,
  ...e,
});
const completo = (e: Partial<EntradaDelRitual> = {}) => {
  const r = ritualDeCierre(entrada(e));
  if (r.tipo !== "completo") throw new Error("se esperaba el ritual completo");
  return r;
};

describe("de qué mes habla", () => {
  it.each([
    ["2026-11-27", null],
    ["2026-11-28", { year: 2026, month: 11, enCurso: true }],
    ["2026-11-30", { year: 2026, month: 11, enCurso: true }],
    ["2026-12-01", { year: 2026, month: 11, enCurso: false }],
    ["2026-12-05", { year: 2026, month: 11, enCurso: false }],
    ["2026-12-06", null],
    // Febrero de 28 días: un solo día en curso. En un bisiesto, dos.
    ["2027-02-27", null],
    ["2027-02-28", { year: 2027, month: 2, enCurso: true }],
    ["2027-03-01", { year: 2027, month: 2, enCurso: false }],
    ["2028-02-29", { year: 2028, month: 2, enCurso: true }],
    // De diciembre a enero cambia el año.
    ["2026-12-31", { year: 2026, month: 12, enCurso: true }],
    ["2027-01-01", { year: 2026, month: 12, enCurso: false }],
    ["2027-01-05", { year: 2026, month: 12, enCurso: false }],
    ["", null],
  ])("%s", (hoy, esperado) => {
    expect(mesDelRitual(hoy)).toEqual(esperado);
  });

  it("manda la zona del perfil: a la misma hora, en Costa Rica sigue siendo el día 5", () => {
    const instante = new Date("2026-12-06T03:00:00Z");
    expect(mesDelRitual(todayISOInTz("America/Costa_Rica", instante))).toEqual(NOVIEMBRE);
    expect(mesDelRitual(todayISOInTz("UTC", instante))).toBeNull();
  });

  it("el mes se escribe como en el resto de /m", () => {
    expect(nombreDelMes(9)).toBe("setiembre");
    expect(nombreDelMes(11)).toBe("noviembre");
  });
});

describe("logros: reales, y como mucho tres", () => {
  const con = (e: Partial<EntradaDelRitual>) => logrosDelMes(entrada({ movimientos: [], ...e }));
  const textos = (e: Partial<EntradaDelRitual>) => con(e).map((l) => l.texto);

  it("sin nada que contar, ninguno", () => {
    expect(con({})).toEqual([]);
  });

  it("con uno solo, uno solo", () => {
    expect(textos({ movimientos: [mov({ vinculo: "debt", vinculoId: "d1" })] })).toEqual([
      "Hiciste pagos a una deuda",
    ]);
  });

  it("hay cuatro posibles y se muestran tres, el más valioso primero", () => {
    const movimientos = [
      mov({ vinculo: "goal", vinculoId: "g1", monto: 50_000, valor: 50_000 }),
      mov({ vinculo: "debt", vinculoId: "d1" }),
      mov({ vinculo: "debt", vinculoId: "d1" }),
      mov({ vinculo: "debt", vinculoId: "d2" }),
      ...[4, 5, 6, 7, 8].map((d) => mov({ fecha: `2026-11-0${d}` })),
    ];
    expect(
      textos({ movimientos, sobres: [sobre("Súper", 100, 90), sobre("Ocio", 100, 80)] }),
    ).toEqual([
      "Apartaste ₡50.000 para tus metas y fondos",
      "Hiciste pagos a 2 deudas",
      "Los 2 sobres que usaste cerraron dentro de su límite",
    ]);
  });

  it("lo apartado es neto: un retiro resta y un consumo de la meta no cuenta", () => {
    const aporte = mov({ vinculo: "goal", monto: 50_000, valor: 50_000 });
    const retiro = mov({ vinculo: "goal", monto: 20_000, valor: 20_000, esIngreso: true });
    const consumo = mov({ vinculo: "goal", monto: 9_000, cuentaEnPresupuesto: false });
    expect(textos({ movimientos: [aporte, retiro, consumo] })).toEqual([
      "Apartaste ₡30.000 para tus metas y fondos",
    ]);
    expect(con({ movimientos: [aporte, { ...retiro, monto: 50_000, valor: 50_000 }] })).toEqual([]);
  });

  it("aportes en dólares se dicen en dólares; mezclados, en la moneda de la pantalla", () => {
    const usd = mov({ vinculo: "goal", moneda: "USD", monto: 100, valor: 50_000 });
    const crc = mov({ vinculo: "goal", monto: 20_000, valor: 20_000 });
    expect(textos({ movimientos: [usd] })).toEqual(["Apartaste $100 para tus metas y fondos"]);
    expect(textos({ movimientos: [usd, crc] })).toEqual([
      "Apartaste ₡70.000 para tus metas y fondos, al tipo de cambio de hoy",
    ]);
  });

  it("un sobre sin gasto no es un logro, ni uno que genera una deuda", () => {
    expect(
      con({ sobres: [sobre("Seguro", 100, 0), sobre("Cuota", 100, 50, { derivado: true })] }),
    ).toEqual([]);
  });

  it("si la mayoría de los sobres se pasó, no se presenta como logro", () => {
    const sobres = [sobre("A", 100, 50), sobre("B", 100, 150), sobre("C", 100, 150)];
    expect(con({ sobres })).toEqual([]);
    expect(textos({ sobres: sobres.slice(0, 2) })).toEqual([
      "1 de los 2 sobres que usaste cerró dentro de su límite",
    ]);
  });

  it("los días con registro no cuentan lo que la app anotó sola", () => {
    const dias = [1, 2, 3, 4, 5].map((d) => mov({ fecha: `2026-11-0${d}` }));
    expect(textos({ movimientos: dias })).toEqual(["Anotaste movimientos de 5 días del mes"]);
    expect(con({ movimientos: dias.map((m) => ({ ...m, automatico: true })) })).toEqual([]);
    expect(con({ movimientos: dias.slice(0, 4) })).toEqual([]);
  });
});

describe("el aprendizaje", () => {
  it("es el sobre que más se pasó, con el sobre de donde pasarle", () => {
    const a = aprendizajeDelMes(
      entrada({
        sobres: [
          sobre("Súper", 200_000, 210_000),
          sobre("Restaurantes", 60_000, 78_000),
          sobre("Ropa", 50_000, 20_000),
        ],
      }),
    );
    expect(a).toEqual({
      tipo: "sobre",
      titulo: "Restaurantes cerró ₡18.000 por encima de su límite",
      detalle: "Fueron ₡78.000 y el sobre tenía ₡60.000.",
      sugerencia: "Para diciembre, probá pasarle ₡18.000 desde Ropa, que tuvo espacio.",
    });
  });

  it("sin de dónde pasarle, sugiere el límite; y con el mes en curso habla en presente", () => {
    const a = aprendizajeDelMes(
      entrada({ mes: { ...NOVIEMBRE, enCurso: true }, sobres: [sobre("Súper", 200_000, 240_000)] }),
    );
    expect(a.titulo).toBe("Súper va ₡40.000 por encima de su límite");
    expect(a.sugerencia).toBe("Si ese gasto se repite, subí el límite a ₡240.000 para diciembre.");
  });

  it("un sobre en dólares se dice en dólares y no recibe de uno en colones", () => {
    const a = aprendizajeDelMes(
      entrada({
        sobres: [
          sobre("Suscripciones", 100, 130, { currency: "USD", pesoBudget: 50_000 }),
          sobre("Súper", 200_000, 100_000),
        ],
      }),
    );
    expect(a.titulo).toBe("Suscripciones cerró $30 por encima de su límite");
    expect(a.sugerencia).not.toContain("₡");
    expect(a.sugerencia).not.toContain("Súper");
  });

  it("si ningún sobre se pasó, es el gasto que más creció contra el mes anterior", () => {
    const g = (id: string, valor: number) => ({ id, nombre: id, valor });
    const a = aprendizajeDelMes(
      entrada({
        gastosDelMes: [g("Transporte", 82_000), g("Súper", 200_000), g("Regalos", 90_000)],
        // «Regalos» no tenía gasto en octubre: es nuevo, no creció.
        gastosDelMesAnterior: [g("Transporte", 60_000), g("Súper", 199_000)],
      }),
    );
    expect(a.tipo).toBe("crecimiento");
    expect(a.titulo).toBe("En Transporte gastaste ₡22.000 más que en octubre");
    expect(a.detalle).toBe("Pasó de ₡60.000 a ₡82.000.");
  });

  it("en enero compara con diciembre, y en diciembre sugiere para enero", () => {
    const g = (valor: number) => [{ id: "t", nombre: "Transporte", valor }];
    const de = (month: number) =>
      aprendizajeDelMes(
        entrada({
          mes: { year: 2026, month, enCurso: false },
          gastosDelMes: g(90_000),
          gastosDelMesAnterior: g(50_000),
        }),
      );
    expect(de(1).titulo).toContain("más que en diciembre");
    expect(de(12).sugerencia).toContain("contá con ₡90.000 para Transporte en enero");
  });

  it("«el que más» es por monto, también entre monedas distintas", () => {
    const de = (...sobres: SobreDelRitual[]) => aprendizajeDelMes(entrada({ sobres })).titulo;
    // Café se pasó 75 % y Súper 20 %, pero Súper se pasó por más plata.
    expect(de(sobre("Café", 20_000, 35_000), sobre("Súper", 300_000, 360_000))).toMatch(/^Súper/);
    // $30 a ₡500 son ₡15.000: más que los ₡12.000 de Ropa.
    expect(
      de(
        sobre("Ropa", 50_000, 62_000),
        sobre("Streaming", 100, 130, { currency: "USD", pesoBudget: 50_000 }),
      ),
    ).toBe("Streaming cerró $30 por encima de su límite");
  });

  it("no propone sacar de un sobre sin gasto: puede ser un pago sin anotar", () => {
    const sobres = [sobre("Alquiler", 400_000, 0), sobre("Comida", 200_000, 250_000)];
    expect(aprendizajeDelMes(entrada({ sobres })).sugerencia).toBe(
      "Si ese gasto se repite, subí el límite a ₡250.000 para diciembre.",
    );
  });

  it("un exceso que redondea a cero no se cuenta", () => {
    const sobres = [sobre("Música", 20, 20.3, { currency: "USD", pesoBudget: 10_000 })];
    expect(aprendizajeDelMes(entrada({ sobres })).tipo).toBe("ninguno");
  });

  it("si solo se pasaron sobres chicos, lo dice: nunca un «ninguno se pasó» falso", () => {
    const chicos = Array.from({ length: 12 }, (_, i) => sobre(`Chico ${i}`, 20_000, 60_000));
    const a = aprendizajeDelMes(
      entrada({ sobres: [sobre("Comida", 500_000, 500_000), ...chicos], gastado: 1_220_000 }),
    );
    expect(a.titulo).toBe("Chico 0 cerró ₡40.000 por encima de su límite");
  });

  it("sin nada notable no afirma lo que no comparó ni celebra un total pasado", () => {
    const sobres = [sobre("Súper", 100, 100)];
    expect(aprendizajeDelMes(entrada({ sobres }))).toEqual({
      tipo: "ninguno",
      titulo: "Ningún sobre se pasó de su límite",
      detalle: null,
      sugerencia: "Para diciembre podés partir del mismo reparto.",
    });
    expect(aprendizajeDelMes(entrada({ sobres, gastosDelMesAnterior: [] })).detalle).toBe(
      "Tampoco hubo un gasto que creciera mucho contra octubre.",
    );
    expect(aprendizajeDelMes(entrada({ sobres, gastado: 900_000 })).sugerencia).toContain(
      "El total sí pasó lo presupuestado",
    );
    expect(aprendizajeDelMes(entrada()).titulo).toBe("En noviembre no había límites por sobre");
  });
});

describe("el ritual completo", () => {
  it("lleva el veredicto que recibió, sin redactar otro", () => {
    const r = completo();
    expect(r.titulo).toBe("Cierre de noviembre");
    expect(r.veredicto).toBe("Cerró ₡40.000 por debajo del presupuesto");
    expect(r.gasto).toBe("Gastaste ₡760.000 de ₡800.000 presupuestados.");
  });

  it("una cifra de nueve dígitos va entera", () => {
    expect(completo({ gastado: 123_456_789, presupuesto: 0 }).gasto).toBe("Gastaste ₡123.456.789.");
  });

  it("sin presupuesto o sin ingresos no hay veredicto: el hecho es lo gastado", () => {
    expect(completo({ veredicto: null, presupuesto: 0 })).toMatchObject({
      veredicto: "Gastaste ₡760.000.",
      gasto: null,
    });
  });

  const conPendientes: Partial<EntradaDelRitual> = {
    compromisos: [
      { tipo: "goal", id: "g1" },
      { tipo: "goal", id: "g2" },
      { tipo: "debt", id: "d1" },
      { tipo: "debt", id: "d2" },
    ],
    movimientos: [
      ...Array.from({ length: 5 }, () => mov({ sinSobre: true })),
      mov({ vinculo: "goal", vinculoId: "g1" }),
      // Ni un retiro ni gastar desde la meta son su aporte.
      mov({ vinculo: "goal", vinculoId: "g2", cuentaEnPresupuesto: false }),
      mov({ vinculo: "goal", vinculoId: "g2", esIngreso: true }),
    ],
    sobres: [
      sobre("Seguro", 100, 0),
      sobre("Súper", 100, 50),
      sobre("Aporte", 100, 0, { derivado: true }),
    ],
  };

  it("cuenta lo que tocaba ese mes y no se hizo, con los textos del aviso de cierre", () => {
    expect(completo(conPendientes).pendientes).toEqual([
      { clave: "metas", texto: "1 meta sin su aporte del mes", ruta: "/m/control-financiero" },
      { clave: "deudas", texto: "2 cuotas de deuda sin registrar", ruta: "/m/deudas" },
      // De un mes cerrado, las pantallas con selector abren ESE mes.
      {
        clave: "sin_sobre",
        texto: "5 movimientos sin sobre",
        ruta: "/m/transacciones?mes=2026-11",
      },
      { clave: "sobres_sin_uso", texto: "1 sobre sin movimientos", ruta: "/m/gastos?mes=2026-11" },
    ]);
  });

  it("con el mes en curso los enlaces van sin mes; y sin nada pendiente, ninguno", () => {
    const enCurso = completo({ ...conPendientes, mes: { ...NOVIEMBRE, enCurso: true } });
    expect(enCurso.pendientes.at(-1)!.ruta).toBe("/m/gastos");
    expect(completo().pendientes).toEqual([]);
  });

  it("un mes sin gastos es honesto y corto, aunque haya ingresos", () => {
    const r = ritualDeCierre(
      entrada({ movimientos: Array.from({ length: 9 }, () => mov({ esIngreso: true })) }),
    );
    expect(r).toMatchObject({
      tipo: "pocos_datos",
      encabezado: "No hay gastos registrados en noviembre",
      ruta: "/m/transacciones?mes=2026-11",
    });
    expect(r).not.toHaveProperty("logros");
  });

  it("las transferencias no son gastos: no alcanzan para armar un cierre", () => {
    const movimientos = Array.from({ length: 8 }, () => mov({ esGasto: false }));
    expect(ritualDeCierre(entrada({ movimientos }))).toMatchObject({
      encabezado: "No hay gastos registrados en noviembre",
      explicacion: "Si te faltó anotar algo, todavía podés agregarlo.",
    });
  });

  it("con cuatro gastos todavía son pocos; con cinco ya hay cierre", () => {
    const n = (k: number) =>
      ritualDeCierre(entrada({ movimientos: Array.from({ length: k }, () => mov()) }));
    expect(n(1)).toMatchObject({ encabezado: "Hay un gasto registrado en noviembre" });
    expect(n(4)).toMatchObject({ encabezado: "Hay 4 gastos registrados en noviembre" });
    expect(n(5).tipo).toBe("completo");
  });
});
