/**
 * Flujo · Recurrentes — «un cargo que se repite» (`engine/cargos-repetidos`). Lo que hay que
 * demostrar es la frontera: una suscripción SÍ, el supermercado NO, y nada que ya esté anotado.
 */
import { describe, it, expect } from "vitest";

import {
  mesAnterior,
  type MovimientoDeGasto,
} from "@/modules/financial-base/engine/anomalias-gasto";
import {
  CARGO_REPETIDO,
  detectarCargosRepetidos,
} from "@/modules/financial-base/engine/cargos-repetidos";

const MES = "2026-12";
let n = 0;
const cobro = (
  comercio: string | null,
  valor: number,
  fecha: string,
  categoriaId: string | null = "subs",
): MovimientoDeGasto => ({ id: `t${++n}`, comercio, valor, fecha, categoriaId });

/** Un cobro por mes, los últimos `meses`, terminando `desfase` meses antes del mes en curso. */
const mensual = (
  comercio: string,
  valor: number,
  meses: number,
  { desfase = 0, dia = 12, categoriaId = "subs" as string | null } = {},
) =>
  Array.from({ length: meses }, (_, k) =>
    cobro(
      comercio,
      valor,
      `${mesAnterior(MES, k + desfase)}-${String(dia).padStart(2, "0")}`,
      categoriaId,
    ),
  );

const detectar = (movimientos: MovimientoDeGasto[], extra = {}) =>
  detectarCargosRepetidos({ mes: MES, movimientos, ...extra });

describe("qué es un cargo que se repite", () => {
  it("tercer mes seguido, mismo comercio, un cobro por mes, mismo monto", () => {
    const r = detectar(mensual("Spotify", 6_900, 3));
    expect(r).toEqual([
      {
        clave: "spotify",
        nombre: "Spotify",
        monto: 6_900,
        mesesSeguidos: 3,
        diaHabitual: 12,
        ultimoMes: "2026-12",
        categoriaId: "subs",
      },
    ]);
    expect(CARGO_REPETIDO.mesesMinimos).toBe(3);
  });

  it("con dos meses todavía puede ser casualidad", () => {
    expect(detectar(mensual("Spotify", 6_900, 2))).toEqual([]);
  });

  it("el mismo comercio escrito distinto es el mismo (sin tildes, mayúsculas ni razón social)", () => {
    const r = detectar([
      cobro("NETFLIX.COM", 9_000, "2026-12-03"),
      cobro("Netflix.com", 9_000, "2026-11-03"),
      cobro("netflix.com S.A.", 9_000, "2026-10-03"),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ nombre: "NETFLIX.COM", mesesSeguidos: 3 });
  });

  it("si este mes todavía no cobró, la racha vale hasta el mes pasado", () => {
    const r = detectar(mensual("Gimnasio", 25_000, 4, { desfase: 1 }));
    expect(r[0]).toMatchObject({ mesesSeguidos: 4, ultimoMes: "2026-11" });
  });

  it("un cargo que dejó de llegar hace dos meses ya no se repite", () => {
    expect(detectar(mensual("Gimnasio", 25_000, 6, { desfase: 2 }))).toEqual([]);
  });

  it("cruza el año sin perder la racha", () => {
    const r = detectarCargosRepetidos({
      mes: "2027-02",
      movimientos: [
        cobro("iCloud", 1_500, "2027-02-01"),
        cobro("iCloud", 1_500, "2027-01-01"),
        cobro("iCloud", 1_500, "2026-12-01"),
        cobro("iCloud", 1_500, "2026-11-01"),
      ],
    });
    expect(r[0]).toMatchObject({ mesesSeguidos: 4, ultimoMes: "2027-02" });
  });
});

describe("qué NO es", () => {
  it("el supermercado aparece todos los meses, pero varias veces: es un hábito", () => {
    const movimientos = [0, 1, 2, 3].flatMap((k) => [
      cobro("Auto Mercado", 40_000, `${mesAnterior(MES, k)}-05`, "sup"),
      cobro("Auto Mercado", 40_000, `${mesAnterior(MES, k)}-19`, "sup"),
    ]);
    expect(detectar(movimientos)).toEqual([]);
  });

  it("un mes con dos cobros corta la racha ahí", () => {
    const r = detectar([
      ...mensual("Spotify", 6_900, 3),
      cobro("Spotify", 6_900, `${mesAnterior(MES, 3)}-05`),
      cobro("Spotify", 6_900, `${mesAnterior(MES, 3)}-20`),
      cobro("Spotify", 6_900, `${mesAnterior(MES, 4)}-12`),
    ]);
    expect(r[0]!.mesesSeguidos).toBe(3);
  });

  it("un mes sin cobro corta la racha: tienen que ser SEGUIDOS", () => {
    const r = detectar([
      cobro("Spotify", 6_900, "2026-12-12"),
      cobro("Spotify", 6_900, "2026-11-12"),
      // octubre no
      cobro("Spotify", 6_900, "2026-09-12"),
      cobro("Spotify", 6_900, "2026-08-12"),
    ]);
    expect(r).toEqual([]);
  });

  it("la gasolina una vez al mes, con montos dispares, no es una suscripción", () => {
    expect(
      detectar([
        cobro("Delta", 30_000, "2026-12-08", "gas"),
        cobro("Delta", 18_000, "2026-11-08", "gas"),
        cobro("Delta", 42_000, "2026-10-08", "gas"),
      ]),
    ).toEqual([]);
  });

  it("sin comercio no hay con qué reconocerlo", () => {
    expect(detectar(mensual("", 6_900, 5))).toEqual([]);
    expect(detectar([0, 1, 2].map((k) => cobro(null, 6_900, `${mesAnterior(MES, k)}-12`)))).toEqual(
      [],
    );
  });

  it("un movimiento fechado en un mes futuro no es historia", () => {
    const r = detectar([cobro("Spotify", 6_900, "2027-01-12"), ...mensual("Spotify", 6_900, 2)]);
    expect(r).toEqual([]);
  });
});

describe("el monto", () => {
  it("un ajuste de precio de hasta 10 % contra el mes anterior no corta la racha", () => {
    const r = detectar([
      cobro("Netflix", 9_900, "2026-12-03"),
      cobro("Netflix", 9_000, "2026-11-03"), // +10 % exacto
      cobro("Netflix", 9_000, "2026-10-03"),
    ]);
    expect(r[0]).toMatchObject({ monto: 9_900, mesesSeguidos: 3 });
    expect(CARGO_REPETIDO.tolerancia).toBe(0.1);
  });

  it("más de 10 % sí la corta", () => {
    expect(
      detectar([
        cobro("Netflix", 9_901, "2026-12-03"),
        cobro("Netflix", 9_000, "2026-11-03"),
        cobro("Netflix", 9_000, "2026-10-03"),
      ]),
    ).toEqual([]);
  });

  it("propone lo que cobró la ÚLTIMA vez, no un promedio", () => {
    const r = detectar([
      cobro("Seguro", 46_000, "2026-12-01"),
      cobro("Seguro", 45_000, "2026-11-01"),
      cobro("Seguro", 44_000, "2026-10-01"),
    ]);
    expect(r[0]!.monto).toBe(46_000);
  });

  it("por debajo del piso de materialidad no se propone", () => {
    const m = mensual("App de notas", 500, 4);
    expect(detectar(m, { pisoRelevante: 1_000 })).toEqual([]);
    expect(detectar(m, { pisoRelevante: 500 })).toHaveLength(1);
  });
});

describe("lo que ya está anotado no se vuelve a proponer", () => {
  it("un cobro en un sobre que ya tiene línea recurrente queda afuera", () => {
    const m = [
      ...mensual("Spotify", 6_900, 3, { categoriaId: "subs" }),
      ...mensual("Gimnasio", 25_000, 3, { categoriaId: "salud" }),
    ];
    const r = detectar(m, { categoriasYaRecurrentes: ["subs"] });
    expect(r.map((c) => c.nombre)).toEqual(["Gimnasio"]);
  });

  it("basta con que UN cobro de la racha haya caído en el sobre anotado", () => {
    const m = [
      cobro("Spotify", 6_900, "2026-12-12", null),
      cobro("Spotify", 6_900, "2026-11-12", "subs"),
      cobro("Spotify", 6_900, "2026-10-12", null),
    ];
    expect(detectar(m, { categoriasYaRecurrentes: new Set(["subs"]) })).toEqual([]);
  });
});

describe("qué se propone y en qué orden", () => {
  it("el día habitual es la mediana: un cobro corrido por feriado no lo mueve", () => {
    const r = detectar([
      cobro("Internet", 28_000, "2026-12-20"),
      cobro("Internet", 28_000, "2026-11-20"),
      cobro("Internet", 28_000, "2026-10-23"),
      cobro("Internet", 28_000, "2026-09-20"),
      cobro("Internet", 28_000, "2026-08-19"),
    ]);
    expect(r[0]).toMatchObject({ diaHabitual: 20, mesesSeguidos: 5 });
  });

  it("de mayor a menor monto, y no más de tres a la vez", () => {
    const r = detectar([
      ...mensual("A chico", 1_000, 3),
      ...mensual("B grande", 50_000, 3),
      ...mensual("C medio", 20_000, 3),
      ...mensual("D medio", 10_000, 3),
    ]);
    expect(r.map((c) => c.nombre)).toEqual(["B grande", "C medio", "D medio"]);
    expect(CARGO_REPETIDO.maximo).toBe(3);
  });

  it("el sobre que se propone es el del cobro más reciente", () => {
    const r = detectar([
      cobro("Spotify", 6_900, "2026-12-12", "ocio"),
      cobro("Spotify", 6_900, "2026-11-12", null),
      cobro("Spotify", 6_900, "2026-10-12", null),
    ]);
    expect(r[0]!.categoriaId).toBe("ocio");
  });

  it("sin movimientos no propone nada", () => {
    expect(detectar([])).toEqual([]);
  });
});
