/**
 * Comparar el archivo del banco con lo registrado, antes de guardar. Todos los datos son inventados.
 */
import { describe, expect, it } from "vitest";

import {
  compararArchivo,
  razonPorTexto,
  repeticiones,
  type FilaDelArchivo,
  type PagoEsperando,
} from "@/modules/financial-base/engine/comparar-archivo";
import { parseCsv } from "@/modules/financial-base/engine/csv-parse";
import type { RegistradaLike } from "@/lib/ai/statement-reconcile";
import * as textos from "@/modules/financial-base/components/v2/archivo-del-banco/textos-del-archivo";

const fila = (
  occurredOn: string,
  description: string,
  amount: number,
  resto: Partial<FilaDelArchivo> = {},
): FilaDelArchivo => ({
  kind: "gasto",
  currency: "CRC",
  occurredOn,
  description,
  amount,
  ...resto,
});

let n = 0;
const reg = (
  occurredOn: string,
  merchantOrSource: string,
  amount: number,
  resto: Partial<RegistradaLike> = {},
): RegistradaLike => ({
  id: `r${n++}`,
  kind: "gasto",
  currency: "CRC",
  occurredOn,
  merchantOrSource,
  description: null,
  amount,
  ...resto,
});

const espera = (
  occurredOn: string,
  merchant: string,
  amount: number | null,
  resto: Partial<PagoEsperando> = {},
): PagoEsperando => ({
  id: `p${n++}`,
  kind: "gasto",
  currency: "CRC",
  occurredOn,
  merchant,
  amount,
  ...resto,
});

const comparar = (
  filas: FilaDelArchivo[],
  registrados: RegistradaLike[] = [],
  esperando: PagoEsperando[] = [],
  sinEntender = 0,
) => compararArchivo({ filas, registrados, esperando, sinEntender });

const indices = (xs: { indice: number }[]) => xs.map((x) => x.indice);
const texto = (c: ReturnType<typeof comparar>) => {
  const t = textos.titulo(c);
  return `${t.antes} ${t.cifra} ${t.despues} ${textos.frase(c)}`;
};

describe("qué está y qué falta", () => {
  const mes = Array.from({ length: 142 }, (_, i) =>
    fila(`2026-11-${String((i % 30) + 1).padStart(2, "0")}`, `Comercio ${i}`, 1000 + i * 10),
  );

  it("«Tenés 138 de 142 movimientos. Faltan 4.»", () => {
    const c = comparar(
      mes,
      mes.slice(4).map((f) => reg(f.occurredOn, f.description!, f.amount)),
    );
    expect(texto(c)).toBe("Tenés 138 de 142 movimientos. Faltan 4.");
    expect(indices(c.faltantes).sort()).toEqual([0, 1, 2, 3]);
    expect(c.completa).toBe(false);
  });

  it("todo registrado", () => {
    const c = comparar(
      mes,
      mes.map((f) => reg(f.occurredOn, f.description!, f.amount)),
    );
    expect(texto(c)).toBe("Tenés 142 de 142 movimientos. Ya está todo.");
    expect(c.completa).toBe(true);
    expect(c.fueraDelArchivo).toBe(0);
  });

  it("nada registrado", () => {
    const c = comparar(mes);
    expect(c.registradas).toBe(0);
    expect(c.faltantes).toHaveLength(142);
  });

  it("un solo movimiento se dice en singular", () => {
    expect(texto(comparar([fila("2026-11-02", "Soda", 2500)]))).toBe(
      "Tenés 0 de 1 movimiento. Falta 1.",
    );
  });

  it("dos cargos iguales el mismo día son dos: con uno registrado, falta uno", () => {
    const cafes = [fila("2026-11-05", "Café Luna", 1800), fila("2026-11-05", "Café Luna", 1800)];
    const c = comparar(cafes, [reg("2026-11-05", "Café Luna", 1800)]);
    expect(c.registradas).toBe(1);
    expect(c.faltantes).toHaveLength(1);
    expect(c.faltantes[0]!.veces).toBe(2);
  });

  it("las filas idénticas no se borran: se cuentan las dos y se dice que se repiten", () => {
    const c = comparar([fila("2026-11-05", "Café", 1800), fila("2026-11-05", "Café", 1800)]);
    expect(c.total).toBe(2);
    expect(c.faltantes.map((f) => f.veces)).toEqual([2, 2]);
  });

  it("otra moneda no cuenta como la misma, aunque el número sea igual", () => {
    const c = comparar(
      [fila("2026-11-05", "Librería", 25, { currency: "USD" })],
      [reg("2026-11-05", "Librería", 25)],
    );
    expect(c.faltantes).toHaveLength(1);
    expect(c.fueraDelArchivo).toBe(1);
  });

  it("falta el que de verdad falta: manda el comercio y después la fecha", () => {
    const c = comparar(
      [fila("2026-11-10", "Taxi Uno", 5000), fila("2026-11-10", "Panadería Sol", 5000)],
      [reg("2026-11-11", "Panadería Sol", 5000)],
    );
    expect(indices(c.faltantes)).toEqual([0]);
  });

  it("un movimiento dividido en la app se reconoce por la suma", () => {
    const c = comparar(
      [fila("2026-11-10", "SUPER NORTE 14", 20000)],
      [reg("2026-11-10", "Super Norte", 12000), reg("2026-11-10", "Super Norte", 8000)],
    );
    expect(c).toMatchObject({ registradas: 1, completa: true, fueraDelArchivo: 0 });
  });

  it("una fila posterior no le quita el registro al día exacto", () => {
    const c = comparar(
      [fila("2026-11-03", "Soda", 3000), fila("2026-11-01", "Soda", 3000)],
      [reg("2026-11-01", "Soda", 3000)],
    );
    expect(indices(c.faltantes)).toEqual([0]);
  });
});

describe("bordes del mes", () => {
  it("lo registrado un día antes o después del rango del archivo también cuenta", () => {
    const c = comparar(
      [fila("2026-11-01", "Farmacia", 7200), fila("2026-11-30", "Gasolinera", 20000)],
      [reg("2026-10-31", "Farmacia", 7200), reg("2026-12-02", "Gasolinera", 20000)],
    );
    expect(c.completa).toBe(true);
  });

  it("a cuatro días ya no", () => {
    const c = comparar([fila("2026-11-30", "Cine", 9000)], [reg("2026-12-04", "Cine", 9000)]);
    expect(c.registradas).toBe(0);
  });

  it("lo del margen que no calza no se cuenta como «no está en este archivo»", () => {
    const c = comparar(
      [fila("2026-11-01", "Farmacia", 7200), fila("2026-11-30", "Cine", 9000)],
      [reg("2026-10-30", "Feria", 4000), reg("2026-11-15", "Feria", 4000)],
    );
    expect(c.fueraDelArchivo).toBe(1);
    expect(textos.fueraDelArchivo(6)).toBe(
      "Hay 6 que no están en este archivo: pueden ser efectivo o de otra cuenta.",
    );
  });
});

describe("lo que espera en «Pagos por guardar»", () => {
  it("no se ofrece como faltante y se cuenta aparte", () => {
    const c = comparar(
      [fila("2026-11-08", "SUPER NORTE 14", 15300)],
      [],
      [espera("2026-11-08", "Super Norte", 15300)],
    );
    expect(c.esperando).toBe(1);
    expect(c.faltantes).toHaveLength(0);
    expect(c.registradas).toBe(0);
    expect(c.completa).toBe(false);
    expect(textos.esperando(1)).toBe("1 ya llegó y espera en «Pagos por guardar».");
  });

  it("sin monto: calza por comercio parecido y fecha, y se dice «puede ser este»", () => {
    const c = comparar(
      [fila("2026-11-08", "HELADERIA RIO ALAJUELA", 3400), fila("2026-11-08", "Ferretería", 900)],
      [],
      [espera("2026-11-09", "Heladería Río", null)],
    );
    expect(c.puedeSer).toEqual([
      { fila: expect.objectContaining({ amount: 3400 }), comercio: "Heladería Río" },
    ]);
    expect(c.esperando).toBe(1);
    expect(indices(c.faltantes)).toEqual([1]);
  });

  it("un pago sin monto sirve para una sola fila, y no si el comercio es otro", () => {
    const filas = [
      fila("2026-11-08", "Heladería Río", 3400),
      fila("2026-11-08", "Heladería Río", 2100),
    ];
    expect(
      comparar(filas, [], [espera("2026-11-08", "Heladería Río", null)]).faltantes,
    ).toHaveLength(1);
    expect(comparar(filas, [], [espera("2026-11-08", "Zapatería", null)]).esperando).toBe(0);
  });

  it("lo registrado va primero: el pago que espera no le quita su fila", () => {
    const c = comparar(
      [fila("2026-11-08", "Super Norte", 15300)],
      [reg("2026-11-08", "Super Norte", 15300)],
      [espera("2026-11-08", "Super Norte", 15300)],
    );
    expect(c.registradas).toBe(1);
    expect(c.esperando).toBe(0);
  });
});

describe("pagos de tarjeta, traslados y devoluciones: visibles y sin marcar", () => {
  it.each([
    ["PAGO TARJETA VISA", "pago_de_tarjeta"],
    ["Pago de su tarjeta de crédito", "pago_de_tarjeta"],
    ["GRACIAS POR SU PAGO", "pago_de_tarjeta"],
    ["Transferencia entre cuentas propias", "traslado"],
    ["TRASLADO A AHORRO", "traslado"],
    ["REVERSIÓN COMPRA", "devolucion"],
    ["Devolución tienda", "devolucion"],
    ["SINPE a la panadería", null],
    ["Tarjetas y regalos Sol", null],
    ["Traslados y mudanzas", null],
    ["TRANSFERENCIA ENTRE CUENTAS", "traslado"],
    ["TRASPASO A AHORROS", "traslado"],
    ["PAGO AUTOMATICO TARJETA", "pago_de_tarjeta"],
    ["PAGO EN LINEA TC", "pago_de_tarjeta"],
    ["PAGO CON TARJETA SUPER SOL", null],
    ["REV COMPRA TIENDA", "devolucion"],
  ])("%s → %s", (descripcion, razon) => {
    expect(razonPorTexto(descripcion)).toBe(razon);
  });

  it("no entran en los que faltan", () => {
    const c = comparar([
      fila("2026-11-20", "Pago de tarjeta", 90000),
      fila("2026-11-21", "Verdulería", 6000),
    ]);
    expect(indices(c.faltantes)).toEqual([1]);
    expect(c.porDecidir).toEqual([
      expect.objectContaining({ indice: 0, razon: "pago_de_tarjeta" }),
    ]);
  });

  it("si el traslado ya está anotado, la fila cuenta como registrada", () => {
    const c = comparar(
      [fila("2026-11-20", "Transferencia entre cuentas propias", 50000)],
      [reg("2026-11-20", "Al ahorro", 50000, { kind: "transferencia" })],
    );
    expect(c.completa).toBe(true);
  });

  it("un traslado anotado cubre una fila, no la ida y la vuelta", () => {
    const c = comparar(
      [
        fila("2026-11-20", "Traslado a ahorro", 50000),
        fila("2026-11-22", "Traslado desde ahorro", 50000, { kind: "ingreso" }),
      ],
      [reg("2026-11-20", "Al ahorro", 50000, { kind: "transferencia" })],
    );
    expect(c).toMatchObject({ registradas: 1, completa: false });
    expect(indices(c.porDecidir)).toEqual([1]);
  });

  it("si solo coincide el monto con un traslado, se pregunta", () => {
    const c = comparar(
      [fila("2026-11-20", "TEF 0012", 50000)],
      [reg("2026-11-20", "Al ahorro", 50000, { kind: "transferencia" })],
    );
    expect(c.registradas).toBe(0);
    expect(c.porDecidir[0]!.razon).toBe("traslado_registrado");
    expect(c.fueraDelArchivo).toBe(0);
  });

  it("el cargo que se devolvió tampoco se marca: solo inflaría el gasto", () => {
    const c = comparar([
      fila("2026-11-10", "Tienda Azul", 32000),
      fila("2026-11-12", "REVERSO TIENDA AZUL", 32000, { kind: "ingreso" }),
      fila("2026-11-12", "Tienda Verde", 32000),
    ]);
    expect(indices(c.faltantes)).toEqual([2]);
    expect(c.porDecidir.map((p) => p.razon).sort()).toEqual(["devolucion", "tiene_devolucion"]);
  });
});

describe("filas que no se entendieron", () => {
  it("con alguna, no se afirma que está completo", () => {
    const c = comparar(
      [fila("2026-11-02", "Soda", 2500)],
      [reg("2026-11-02", "Soda", 2500)],
      [],
      3,
    );
    expect(c.registradas).toBe(c.total);
    expect(c.completa).toBe(false);
    expect(texto(c)).toBe("Tenés 1 de 1 movimiento que pudimos leer. De esos, no falta ninguno.");
    expect(textos.sinEntender(3)).toBe(
      "3 filas del archivo no se entendieron. Revisalas en el estado de cuenta.",
    );
  });
});

describe("del archivo a la comparación", () => {
  it("punto y coma, coma decimal, moneda escrita por el banco y una fila ilegible", () => {
    const { rows, skipped } = parseCsv(
      [
        "Fecha;Descripción;Monto;Moneda",
        "05/11/2026;Super Norte;-12.500,75;COL",
        "06/11/2026;Librería;-19,99;US$",
        "el jueves 5;Soda;-1.000,00;₡",
      ].join("\n"),
      "CRC",
    );
    expect(skipped).toBe(1);
    expect(rows.map((r) => [r.amount, r.currency])).toEqual([
      [12500.75, "CRC"],
      [19.99, "USD"],
    ]);
    const c = comparar(rows, [reg("2026-11-05", "super norte", 12500.75)], [], skipped);
    expect(indices(c.faltantes)).toEqual([1]);
    expect(c.completa).toBe(false);
  });

  it.each([
    ["Colón", "CRC"],
    ["Colones CR", "CRC"],
    ["Dólares", "USD"],
    ["US Dollar", "USD"],
    ["", "CRC"],
  ])("moneda «%s» → %s", (celda, moneda) => {
    const { rows } = parseCsv(`fecha,monto,moneda\n2026-11-05,-10,${celda}`, "CRC");
    expect(rows[0]!.currency).toBe(moneda);
  });

  it("una moneda que la app no maneja es una fila que no se entendió", () => {
    expect(parseCsv("fecha,monto,moneda\n2026-11-05,-10,XYZ", "CRC")).toMatchObject({
      rows: [],
      skipped: 1,
    });
  });

  it("«Fecha valor» no es el monto, «D» y «C» son el tipo y el símbolo del monto es la moneda", () => {
    const { rows } = parseCsv(
      [
        "Fecha;Fecha valor;Descripcion;Monto;Tipo",
        "05/11/2026;06/11/2026;Soda;1.800,00;D",
        "07/11/2026;07/11/2026;Venta;US$12,99;C",
      ].join("\n"),
      "CRC",
    );
    expect(rows.map((r) => [r.kind, r.amount, r.currency])).toEqual([
      ["gasto", 1800, "CRC"],
      ["ingreso", 12.99, "USD"],
    ]);
  });

  it("una descripción larguísima se recorta en vez de perder la fila", () => {
    const { rows } = parseCsv(`fecha,detalle,monto\n2026-11-05,${"a".repeat(400)},-10`, "CRC");
    expect(rows[0]!.description).toHaveLength(200);
  });
});

describe("volver a subir el mismo archivo", () => {
  it("lo agregado se reconoce por su id aunque después le cambiaran el monto", () => {
    const filas = [fila("2026-11-05", "Café", 1800), fila("2026-11-05", "Café", 1800)];
    const c = compararArchivo({
      filas,
      registrados: [
        reg("2026-11-05", "Café", 1800, { id: "a" }),
        reg("2026-11-05", "Café", 2000, { id: "b" }),
      ],
      esperando: [],
      sinEntender: 0,
      ids: ["a", "b"],
    });
    expect(c.completa).toBe(true);
    expect(repeticiones(filas)).toEqual([0, 1]);
  });

  it("5.000 filas contra 5.000 registros se comparan rápido", () => {
    const filas = Array.from({ length: 5000 }, (_, i) =>
      fila(`2026-11-${String((i % 30) + 1).padStart(2, "0")}`, `Comercio ${i}`, 1000 + (i % 700)),
    );
    const inicio = performance.now();
    const c = comparar(
      filas,
      filas.map((f) => reg(f.occurredOn, f.description!, f.amount)),
    );
    expect(c.completa).toBe(true);
    expect(performance.now() - inicio).toBeLessThan(5000);
  });
});
