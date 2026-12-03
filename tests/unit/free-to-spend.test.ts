/**
 * «Libre para gastar» — el motor. Es una fórmula nueva y es el número más leído del producto: el
 * titular de Hoy y la trayectoria de Gastos salen de acá.
 *
 * El guion es una familia con ₡1.850.000 de ingreso, alquiler de ₡420.000 (recurrente, ya pagado
 * el día 1), cuatro compromisos sin pagar por ₡425.000 y ₡685.000 de presupuesto variable.
 */
import { describe, it, expect } from "vitest";
import {
  calcularLibreParaGastar,
  fraccionIdealPorDia,
  imputarCompromisos,
  TOLERANCIA_RITMO,
  type EntradaLibreParaGastar,
  type GastoDelMes,
} from "@/modules/financial-base";

const COMPROMISOS = [
  { id: "sobre:vivienda", nombre: "Alquiler", monto: 420_000 },
  { id: "debt:carro", nombre: "Pago — Préstamo del carro", monto: 185_000 },
  { id: "goal:viaje", nombre: "Aporte — Viaje", monto: 150_000 },
  { id: "policy:vida", nombre: "Prima — Vida", monto: 48_000 },
  { id: "sobre:internet", nombre: "Internet y móvil", monto: 42_000 },
];
const VARIABLE = 685_000;
const PRESUPUESTO = 845_000 + VARIABLE; // compromisos + variable

const ALQUILER: GastoDelMes = { dia: 1, valor: 420_000, compromisoId: "sobre:vivienda" };

function entrada(over: Partial<EntradaLibreParaGastar> = {}): EntradaLibreParaGastar {
  return {
    moneda: "CRC",
    diasDelMes: 31,
    hoy: 18,
    ingresoEsperado: 1_850_000,
    presupuestoGasto: PRESUPUESTO,
    compromisos: COMPROMISOS,
    gastos: [ALQUILER],
    ...over,
  };
}

describe("los tres términos del titular", () => {
  it("libre = ingreso esperado − gasto a hoy − compromisos pendientes", () => {
    const r = calcularLibreParaGastar(
      entrada({ gastos: [ALQUILER, { dia: 5, valor: 300_000 }, { dia: 12, valor: 200_000 }] }),
    );
    expect(r.ingresoEsperado).toBe(1_850_000);
    expect(r.gastoAHoy).toBe(920_000);
    expect(r.compromisosPendientes).toBe(425_000);
    expect(r.monto).toBe(505_000);
    expect(r.moneda).toBe("CRC");
  });

  it("reparte lo libre en los días que quedan, contando hoy", () => {
    const r = calcularLibreParaGastar(entrada({ gastos: [ALQUILER, { dia: 5, valor: 500_000 }] }));
    expect(r.diasRestantes).toBe(14);
    expect(r.porDia).toBe(Math.round((505_000 / 14) * 100) / 100);
  });

  it("puede ser negativo, y entonces no promete nada por día", () => {
    const r = calcularLibreParaGastar(entrada({ ingresoEsperado: 600_000 }));
    expect(r.monto).toBe(600_000 - 420_000 - 425_000);
    expect(r.porDia).toBe(0);
  });

  it("si ya entró más de lo esperado, manda lo que entró; si entró menos, lo esperado", () => {
    const base = calcularLibreParaGastar(entrada());
    const conExtra = calcularLibreParaGastar(entrada({ ingresoReal: 2_000_000 }));
    expect(conExtra.ingresoEsperado).toBe(2_000_000);
    expect(conExtra.monto).toBe(base.monto + 150_000);
    const aMedioCobrar = calcularLibreParaGastar(entrada({ ingresoReal: 900_000 }));
    expect(aMedioCobrar.ingresoEsperado).toBe(1_850_000);
    expect(aMedioCobrar.monto).toBe(base.monto);
  });

  it("pagar un compromiso lo saca de los pendientes sin cambiar lo libre", () => {
    const antes = calcularLibreParaGastar(entrada());
    const despues = calcularLibreParaGastar(
      entrada({ gastos: [ALQUILER, { dia: 10, valor: 185_000, compromisoId: "debt:carro" }] }),
    );
    expect(despues.compromisosPendientes).toBe(antes.compromisosPendientes - 185_000);
    expect(despues.monto).toBe(antes.monto);
    expect(despues.compromisos.find((c) => c.id === "debt:carro")).toMatchObject({
      pagado: 185_000,
      pendiente: 0,
    });
  });

  it("lo pagado por encima de un compromiso sí sale de lo libre", () => {
    const justo = calcularLibreParaGastar(
      entrada({ gastos: [ALQUILER, { dia: 10, valor: 185_000, compromisoId: "debt:carro" }] }),
    );
    const conAbono = calcularLibreParaGastar(
      entrada({ gastos: [ALQUILER, { dia: 10, valor: 285_000, compromisoId: "debt:carro" }] }),
    );
    expect(conAbono.compromisosPendientes).toBe(justo.compromisosPendientes);
    expect(conAbono.monto).toBe(justo.monto - 100_000);
    expect(conAbono.desvio).toBe(justo.desvio + 100_000);
  });

  it("un gasto fechado después de hoy ya está registrado: cuenta como de hoy", () => {
    const r = calcularLibreParaGastar(entrada({ gastos: [ALQUILER, { dia: 25, valor: 50_000 }] }));
    expect(r.gastoAHoy).toBe(470_000);
    expect(r.ritmo[17]!.real).toBe(470_000);
    expect(r.ritmo[16]!.real).toBe(420_000);
  });
});

describe("el ritmo", () => {
  it("una fila por día; lo real se corta en hoy", () => {
    const r = calcularLibreParaGastar(entrada());
    expect(r.ritmo).toHaveLength(31);
    expect(r.ritmo[17]!.real).toBe(420_000);
    expect(r.ritmo[18]!.real).toBeNull();
    expect(r.ritmo[30]!.real).toBeNull();
  });

  it("un compromiso pagado no genera desvío: entra en el ideal el día que se paga", () => {
    // Solo el alquiler, pagado el día 1, y ni un colón de gasto variable.
    const r = calcularLibreParaGastar(entrada({ hoy: 1 }));
    expect(r.ritmo[0]!.ideal).toBe(Math.round((420_000 + VARIABLE / 31) * 100) / 100);
    // Con una recta sobre todo el presupuesto, el ideal del día 1 sería ~₡49.000 y el alquiler
    // dejaría a la familia ₡370.000 «por encima». Acá el desvío es solo el del gasto variable.
    expect(r.desvio).toBe(Math.round((-VARIABLE / 31) * 100) / 100);
  });

  it("al cierre del mes el ideal es el presupuesto completo", () => {
    const r = calcularLibreParaGastar(entrada());
    expect(r.ritmo[30]!.ideal).toBe(PRESUPUESTO);
  });

  it("el ideal nunca baja de un día al siguiente", () => {
    const r = calcularLibreParaGastar(
      entrada({ gastos: [ALQUILER, { dia: 9, valor: 185_000, compromisoId: "debt:carro" }] }),
    );
    for (let i = 1; i < r.ritmo.length; i++) {
      expect(r.ritmo[i]!.ideal).toBeGreaterThanOrEqual(r.ritmo[i - 1]!.ideal);
    }
  });

  it("sin días de cobro, el presupuesto variable se reparte en una recta", () => {
    const f = fraccionIdealPorDia(30);
    expect(f).toHaveLength(30);
    expect(f[14]).toBeCloseTo(0.5, 10);
    expect(f[29]).toBe(1);
  });

  it("con un solo día de cobro sigue siendo una recta", () => {
    expect(fraccionIdealPorDia(30, [{ dia: 1, monto: 1_000_000 }])[14]).toBeCloseTo(0.5, 10);
  });

  it("dos quincenas iguales también dan una recta", () => {
    const f = fraccionIdealPorDia(30, [
      { dia: 15, monto: 800_000 },
      { dia: 30, monto: 800_000 },
    ]);
    expect(f[14]).toBeCloseTo(0.5, 10);
    expect(f[29]).toBe(1);
  });

  it("dos cobros desiguales no: cada uno financia sus días con su peso", () => {
    const f = fraccionIdealPorDia(30, [
      { dia: 1, monto: 700_000 },
      { dia: 16, monto: 300_000 },
    ]);
    expect(f[14]).toBeCloseTo(0.7, 10); // al cierre del día 15 ya «tocaba» el 70 %
    expect(f[29]).toBe(1);
    const r = calcularLibreParaGastar(
      entrada({
        diasDelMes: 30,
        hoy: 15,
        compromisos: [],
        gastos: [],
        presupuestoGasto: 1_000_000,
        cobros: [
          { dia: 1, monto: 700_000 },
          { dia: 16, monto: 300_000 },
        ],
      }),
    );
    expect(r.ritmo[14]!.ideal).toBe(700_000);
  });
});

describe("el veredicto", () => {
  const idealVariableAl18 = (VARIABLE * 18) / 31;
  const tolerancia = VARIABLE * TOLERANCIA_RITMO;
  const conVariable = (valor: number) =>
    calcularLibreParaGastar(entrada({ gastos: [ALQUILER, { dia: 10, valor }] }));

  it("al ritmo dentro de la franja de tolerancia", () => {
    expect(conVariable(idealVariableAl18).veredicto).toBe("al_ritmo");
    expect(conVariable(idealVariableAl18 + tolerancia - 1).veredicto).toBe("al_ritmo");
    expect(conVariable(idealVariableAl18 - tolerancia + 1).veredicto).toBe("al_ritmo");
  });

  it("por encima: se gasta más rápido de lo que pasa el mes, y el desvío es positivo", () => {
    const r = conVariable(idealVariableAl18 + tolerancia + 1_000);
    expect(r.veredicto).toBe("por_encima");
    expect(r.desvio).toBeGreaterThan(0);
  });

  it("por debajo: desvío negativo", () => {
    const r = conVariable(idealVariableAl18 - tolerancia - 1_000);
    expect(r.veredicto).toBe("por_debajo");
    expect(r.desvio).toBeLessThan(0);
  });

  it("mes recién abierto: los dos primeros días no se juzga el ritmo", () => {
    for (const hoy of [1, 2]) {
      const r = calcularLibreParaGastar(
        entrada({ hoy, gastos: [ALQUILER, { dia: 1, valor: 300_000 }] }),
      );
      expect(r.veredicto).toBe("mes_recien_abierto");
    }
    expect(
      calcularLibreParaGastar(entrada({ hoy: 3, gastos: [ALQUILER, { dia: 1, valor: 300_000 }] }))
        .veredicto,
    ).toBe("por_encima");
  });

  it("sin presupuesto: no hay contra qué medir, y manda sobre el mes recién abierto", () => {
    const r = calcularLibreParaGastar(
      entrada({
        hoy: 1,
        presupuestoGasto: 0,
        compromisos: [],
        gastos: [{ dia: 1, valor: 20_000 }],
      }),
    );
    expect(r.veredicto).toBe("sin_presupuesto");
    expect(r.monto).toBe(1_830_000); // el titular se calcula igual
  });
});

describe("qué es un compromiso y qué gasto lo cubre", () => {
  const linea = (over: Record<string, unknown>) => ({
    id: "l1",
    nombre: "Línea",
    monto: 100_000,
    categoriaId: null,
    origen: "manual",
    origenId: null,
    ...over,
  });
  const mov = (over: Record<string, unknown>) => ({
    dia: 5,
    valor: 100_000,
    categoriaId: null,
    vinculoTipo: "none",
    vinculoId: null,
    ...over,
  });

  it("una línea manual es un sobre variable, no un compromiso", () => {
    const r = imputarCompromisos(
      [linea({ categoriaId: "super" })],
      [mov({ categoriaId: "super" })],
    );
    expect(r.compromisos).toEqual([]);
    expect(r.gastos[0]!.compromisoId).toBeNull();
  });

  it("deuda, meta y póliza se reconocen pagadas por el vínculo con su entidad", () => {
    const r = imputarCompromisos(
      [
        linea({ id: "a", origen: "debt", origenId: "d1", categoriaId: "pagos" }),
        linea({ id: "b", origen: "goal", origenId: "g1" }),
        linea({ id: "c", origen: "policy", origenId: "p1" }),
      ],
      [
        mov({ vinculoTipo: "debt", vinculoId: "d1", categoriaId: "otra" }),
        mov({ vinculoTipo: "goal", vinculoId: "g1" }),
        mov({ vinculoTipo: "policy", vinculoId: "p1" }),
        mov({ vinculoTipo: "debt", vinculoId: "d2" }), // otra deuda, sin línea: variable
        mov({ categoriaId: "pagos" }), // sin vínculo: no paga la cuota aunque comparta sobre
      ],
    );
    expect(r.compromisos.map((c) => c.id)).toEqual(["debt:d1", "goal:g1", "policy:p1"]);
    expect(r.gastos.map((g) => g.compromisoId)).toEqual([
      "debt:d1",
      "goal:g1",
      "policy:p1",
      null,
      null,
    ]);
  });

  it("los recurrentes de un sobre se juntan y se cubren con el gasto sin vínculo de ese sobre", () => {
    const r = imputarCompromisos(
      [
        linea({
          id: "a",
          nombre: "Streaming",
          monto: 8_000,
          origen: "recurring",
          categoriaId: "subs",
        }),
        linea({
          id: "b",
          nombre: "Música",
          monto: 4_500,
          origen: "recurring",
          categoriaId: "subs",
        }),
        linea({ id: "c", nombre: "Sin sobre", monto: 10_000, origen: "recurring" }),
      ],
      [mov({ valor: 8_000, categoriaId: "subs" }), mov({ valor: 3_000, categoriaId: "ocio" })],
    );
    expect(r.compromisos).toEqual([
      { id: "sobre:subs", nombre: "Streaming", monto: 12_500 },
      { id: "linea:c", nombre: "Sin sobre", monto: 10_000 },
    ]);
    expect(r.gastos.map((g) => g.compromisoId)).toEqual(["sobre:subs", null]);
  });

  it("de punta a punta: lo imputado alimenta el cálculo", () => {
    const { compromisos, gastos } = imputarCompromisos(
      [
        linea({
          id: "a",
          nombre: "Alquiler",
          monto: 420_000,
          origen: "recurring",
          categoriaId: "viv",
        }),
        linea({ id: "b", nombre: "Pago — Carro", monto: 185_000, origen: "debt", origenId: "d1" }),
        linea({ id: "c", nombre: "Súper", monto: 260_000, categoriaId: "super" }),
      ],
      [
        mov({ dia: 1, valor: 420_000, categoriaId: "viv" }),
        mov({ dia: 6, valor: 90_000, categoriaId: "super" }),
      ],
    );
    const r = calcularLibreParaGastar(
      entrada({ presupuestoGasto: 865_000, compromisos, gastos, ingresoEsperado: 1_000_000 }),
    );
    expect(r.gastoAHoy).toBe(510_000);
    expect(r.compromisosPendientes).toBe(185_000);
    expect(r.monto).toBe(305_000);
  });
});
