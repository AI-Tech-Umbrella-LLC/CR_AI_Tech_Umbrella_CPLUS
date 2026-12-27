/**
 * Las formas en que puede venir un archivo de banco. Ejemplos inventados: no describen el formato
 * de ningún banco en particular.
 */
import { describe, expect, it } from "vitest";

import { normalizeDate, ordenDeFechas, parseCsv } from "@/modules/financial-base/engine/csv-parse";

const leer = (lineas: string[], positivos?: "gasto" | "ingreso") =>
  parseCsv(lineas.join("\n"), "CRC", positivos);
const resumen = (r: ReturnType<typeof parseCsv>) =>
  r.rows.map((f) => [f.occurredOn, f.description, f.kind, f.amount]);

describe("débito y crédito en dos columnas", () => {
  it.each([
    ["Débito", "Crédito"],
    ["Debitos", "Creditos"],
    ["DÉBITOS", "CRÉDITOS"],
    ["Cargos", "Abonos"],
    ["Debe", "Haber"],
    ["Retiros", "Depósitos"],
    ["Monto débito", "Monto crédito"],
    ["Débito (₡)", "Crédito (₡)"],
    ["Debit", "Credit"],
  ])("%s y %s", (debito, credito) => {
    const r = leer([
      `Fecha;Descripción;${debito};${credito};Saldo`,
      "05/11/2026;Super Norte;15.300,50;;484.699,50",
      "06/11/2026;Venta;;25.000,00;509.699,50",
    ]);
    expect(resumen(r)).toEqual([
      ["2026-11-05", "Super Norte", "gasto", 15300.5],
      ["2026-11-06", "Venta", "ingreso", 25000],
    ]);
    expect(r).toMatchObject({ skipped: 0, pregunta: null });
  });

  it("vacía, 0 o 0,00 no cuenta; con las dos, la fila no se entendió", () => {
    const r = leer([
      "Fecha,Detalle,Debito,Credito",
      '05/11/2026,Soda,"2.500,00","0,00"',
      "06/11/2026,Venta,0,9000",
      "07/11/2026,Rara,100,200",
      "08/11/2026,Nada,0,-",
    ]);
    expect(resumen(r)).toEqual([
      ["2026-11-05", "Soda", "gasto", 2500],
      ["2026-11-06", "Venta", "ingreso", 9000],
    ]);
    expect(r.skipped).toBe(2);
  });

  it("un débito con el menos puesto sigue siendo un gasto", () => {
    const r = leer(["Fecha;Detalle;Débito;Crédito", "05/11/2026;Soda;-2.500,00;"]);
    expect(resumen(r)).toEqual([["2026-11-05", "Soda", "gasto", 2500]]);
  });

  it("una sola de las dos columnas también dice qué es", () => {
    expect(leer(["Fecha;Detalle;Cargo", "05/11/2026;Soda;2500"]).rows[0]!.kind).toBe("gasto");
  });

  it.each(["Saldo", "Balance", "Saldo monto", "Límite de crédito", "Tarjeta de crédito"])(
    "«%s» nunca es el monto",
    (columna) => {
      expect(leer([`Fecha;Detalle;${columna}`, "05/11/2026;Soda;-500.000"]).rows).toEqual([]);
      const r = leer([`Fecha;Detalle;${columna};Monto`, "05/11/2026;Soda;500.000;-2.500"]);
      expect(resumen(r)).toEqual([["2026-11-05", "Soda", "gasto", 2500]]);
    },
  );
});

describe("el encabezado no es la primera línea", () => {
  const ARRIBA = [
    "Estado de cuenta",
    "Nombre;Persona De Prueba",
    "Cuenta;0000-0000",
    "Período;01/11/2026;30/11/2026",
    "Fecha de corte;Fecha de pago;Monto mínimo",
    "30/11/2026;15/12/2026;50.000,00",
    "",
  ];

  it("lo de arriba, los saldos y los totales no son movimientos ni filas sin entender", () => {
    const r = leer([
      ...ARRIBA,
      "Fecha;Descripción;Débito;Crédito;Saldo",
      "01/11/2026;SALDO ANTERIOR;;;500.000,00",
      "05/11/2026;Super Norte;15.300,00;;484.700,00",
      "06/11/2026;Total Fitness;12.000,00;;472.700,00",
      ";Total débitos;27.300,00;;",
      "Saldo final;;;;472.700,00",
      "Página 1 de 1",
    ]);
    expect(resumen(r)).toEqual([
      ["2026-11-05", "Super Norte", "gasto", 15300],
      ["2026-11-06", "Total Fitness", "gasto", 12000],
    ]);
    expect(r.skipped).toBe(0);
  });

  it("un saldo con fecha en una columna de monto única tampoco es un movimiento", () => {
    const r = leer([
      "Fecha;Descripción;Monto",
      "01/11/2026;Saldo inicial;500.000,00",
      "05/11/2026;Soda;-2.500,00",
      "30/11/2026;Saldo al 30 de noviembre;497.500,00",
    ]);
    expect(resumen(r)).toEqual([["2026-11-05", "Soda", "gasto", 2500]]);
    expect(r.skipped).toBe(0);
  });

  it("el separador sale del encabezado, también si es un tabulador", () => {
    const r = leer([
      "Movimientos, saldos, fechas y montos",
      "Fecha\tDescripción\tMonto",
      "05/11/2026\tSoda, pan y café\t-1500,50",
    ]);
    expect(resumen(r)).toEqual([["2026-11-05", "Soda, pan y café", "gasto", 1500.5]]);
  });

  it("si el encabezado se repite en cada página, no estorba", () => {
    const h = "Fecha;Descripción;Monto";
    const r = leer([h, "05/11/2026;Soda;-2.500", h, "06/11/2026;Feria;-6.000"]);
    expect(r.rows).toHaveLength(2);
    expect(r.skipped).toBe(0);
  });

  it("un movimiento que dice «fecha» y «cargo» no se confunde con un encabezado", () => {
    const r = leer([
      "Fecha;Descripción;Referencia;Monto",
      "05/11/2026;Cambio de fecha;Cargo automático;-2.500",
      "06/11/2026;Feria;;-6.000",
    ]);
    expect(r.rows.map((f) => f.amount)).toEqual([2500, 6000]);
  });

  it("lo que sí parece un movimiento y no se puede leer se sigue contando", () => {
    const r = leer([
      "Fecha;Descripción;Monto",
      "05/11/2026;Soda;-2.500",
      "31/02/2026;Feria;-6.000",
      "07/11/2026;Cine;",
    ]);
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toBe(2);
  });

  it("sin encabezado no se inventan columnas", () => {
    expect(leer(["05/11/2026;Soda;-2.500"]).rows).toEqual([]);
  });
});

describe("una columna por moneda", () => {
  const monedas = (r: ReturnType<typeof parseCsv>) =>
    r.rows.map((f) => [f.kind, f.amount, f.currency]);

  it.each([
    ["Monto colones", "Monto dólares"],
    ["Monto CRC", "Monto USD"],
    ["Monto (₡)", "Monto ($)"],
  ])("%s y %s: cada fila usa la que trae monto", (colones, dolares) => {
    const r = leer([
      `Fecha;Descripción;${colones};${dolares}`,
      "05/11/2026;Soda;-2.500,00;",
      "06/11/2026;Librería;0,00;-19,99",
      "07/11/2026;Rara;-100;-5",
    ]);
    expect(monedas(r)).toEqual([
      ["gasto", 2500, "CRC"],
      ["gasto", 19.99, "USD"],
    ]);
    expect(r.skipped).toBe(1);
  });

  it("también con débito y crédito", () => {
    const r = leer([
      "Fecha;Descripción;Débito colones;Débito dólares;Crédito colones;Crédito dólares",
      "05/11/2026;Soda;2.500,00;;;",
      "06/11/2026;Librería;;19,99;;",
      "07/11/2026;Venta;;;;50,00",
      "08/11/2026;Rara;;10,00;;50,00",
    ]);
    expect(monedas(r)).toEqual([
      ["gasto", 2500, "CRC"],
      ["gasto", 19.99, "USD"],
      ["ingreso", 50, "USD"],
    ]);
    expect(r).toMatchObject({ skipped: 1, pregunta: null });
  });

  it("todo en positivo también se pregunta, con su moneda", () => {
    const r = leer(["Fecha;Monto colones;Monto dólares", "05/11/2026;;19,99"]);
    expect(r.pregunta?.ejemplo).toMatchObject({ amount: 19.99, currency: "USD" });
  });

  it("una sola columna que nombra la moneda la usa; dos sin nombrarla, la primera", () => {
    expect(monedas(leer(["Fecha;Monto USD", "05/11/2026;-19,99"]))).toEqual([
      ["gasto", 19.99, "USD"],
    ]);
    expect(monedas(leer(["Fecha;Débito colones;Crédito", "05/11/2026;;900"]))).toEqual([
      ["ingreso", 900, "CRC"],
    ]);
    expect(monedas(leer(["Fecha;Monto;Monto original", "05/11/2026;-500;-1"]))).toEqual([
      ["gasto", 500, "CRC"],
    ]);
  });
});

describe("un resumen al final con su propio encabezado", () => {
  const MOVIMIENTOS = ["Fecha,Descripción,Débito,Crédito", "05/11/2026,Soda,2500,"];

  it("la línea de puros números no es una fila sin entender", () => {
    for (const numeros of ["10,20", "10,20,30,40", '"1.500,00","₡2.000,50"', "-5,US$20"]) {
      const r = leer([...MOVIMIENTOS, "", "Resumen", "Saldo Inicial,Saldo en Libros", numeros]);
      expect(r.rows).toHaveLength(1);
      expect(r.skipped).toBe(0);
    }
  });

  it("en el medio, o con una fecha, sí se cuenta", () => {
    expect(leer([...MOVIMIENTOS, "10,20,30,40", "06/11/2026,Feria,900,"]).skipped).toBe(1);
    expect(leer([...MOVIMIENTOS, "31/02/2026,,900,"]).skipped).toBe(1);
    expect(leer([...MOVIMIENTOS, "20261106,,900,"]).skipped).toBe(1);
  });
});

describe("todo en positivo y sin tipo", () => {
  const ARCHIVO = ["Fecha;Descripción;Monto", "05/11/2026;Soda;2.500", "06/11/2026;Feria;6.000"];

  it("no se adivina: se pregunta, con una fila de ejemplo", () => {
    expect(leer(ARCHIVO)).toEqual({
      rows: [],
      skipped: 0,
      pregunta: {
        ejemplo: { occurredOn: "2026-11-05", description: "Soda", amount: 2500, currency: "CRC" },
        deTarjeta: false,
      },
    });
  });

  it.each(["gasto", "ingreso"] as const)("con la respuesta «%s» se lee entero", (kind) => {
    const r = leer(ARCHIVO, kind);
    expect(r.pregunta).toBeNull();
    expect(r.rows.map((f) => f.kind)).toEqual([kind, kind]);
  });

  it("si el encabezado dice que es de una tarjeta de crédito, se sugiere, pero se pregunta", () => {
    const r = leer(["Tarjeta de Crédito terminada en 0000", ...ARCHIVO]);
    expect(r.rows).toEqual([]);
    expect(r.pregunta?.deTarjeta).toBe(true);
  });

  it("un tipo que no dice si entró o salió también se pregunta", () => {
    expect(leer(["Fecha;Monto;Tipo", "05/11/2026;2.500;POS"]).pregunta).not.toBeNull();
  });

  it("con montos negativos y positivos, el signo manda y no se pregunta", () => {
    const r = leer([...ARCHIVO, "07/11/2026;Cine;-4.000"]);
    expect(r.pregunta).toBeNull();
    expect(r.rows.map((f) => f.kind)).toEqual(["ingreso", "ingreso", "gasto"]);
  });

  it("con todo en negativo tampoco", () => {
    expect(leer(["Fecha;Monto", "05/11/2026;-2.500"]).rows[0]!.kind).toBe("gasto");
  });
});

describe("fechas", () => {
  const conFechas = (...fechas: string[]) =>
    leer(["Fecha;Descripción;Monto", ...fechas.map((f, i) => `${f};Comercio ${i};-1.000`)]);

  it("03/12/2026 es 3 de diciembre", () => {
    expect(normalizeDate("03/12/2026")).toBe("2026-12-03");
    expect(conFechas("03/12/2026").rows[0]!.occurredOn).toBe("2026-12-03");
    expect(conFechas("3-12-2026", "3.12.2026").rows.map((r) => r.occurredOn)).toEqual([
      "2026-12-03",
      "2026-12-03",
    ]);
  });

  it("un archivo mes/día se lee entero así, no a medias al revés", () => {
    const r = conFechas("12/05/2026", "12/27/2026");
    expect(r.rows.map((f) => f.occurredOn)).toEqual(["2026-12-05", "2026-12-27"]);
    expect(r.skipped).toBe(0);
  });

  it("si mezcla las dos formas, lo que se puede leer de dos maneras no se entendió", () => {
    expect(ordenDeFechas(["27/12/2026", "12/27/2026"])).toBe("mixto");
    const r = conFechas("27/11/2026", "12/27/2026", "03/12/2026", "05/05/2026");
    expect(r.rows.map((f) => f.occurredOn)).toEqual(["2026-11-27", "2026-05-05"]);
    expect(r.skipped).toBe(2);
  });

  it("un día que no existe no es una fecha", () => {
    expect(normalizeDate("31/02/2026")).toBeNull();
    expect(normalizeDate("2026-02-31")).toBeNull();
    expect(normalizeDate("45/45/2026")).toBeNull();
  });
});
