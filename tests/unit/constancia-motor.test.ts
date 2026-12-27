/**
 * El motor de la constancia: qué día cuenta, cuándo se usa un comodín y cuándo vuelve a empezar.
 * Los números de comodines salen de las reglas: si la decisión cambia, estos casos avisan.
 */
import { describe, expect, it } from "vitest";

import { calcularConstancia, diasEnZona, primeroDeMes } from "@/lib/constancia/motor";
import { COMODINES_POR_MES } from "@/lib/constancia/reglas";
import { todayISOInTz } from "@/lib/time/user-time-core";

/** `rango("2026-12-01", 3)` → los días 1, 2 y 3. */
function rango(desde: string, cuantos: number): string[] {
  const t = Date.parse(`${desde}T00:00:00Z`);
  return Array.from({ length: cuantos }, (_, i) =>
    new Date(t + i * 86_400_000).toISOString().slice(0, 10),
  );
}
const calcular = (hoy: string, dias: string[], desde = primeroDeMes(hoy, 1)) =>
  calcularConstancia({ hoy, desde, dias });
const estado = (r: ReturnType<typeof calcular>, dia: number) =>
  r.constancia.mes.dias[dia - 1]!.estado;

it("la regla vigente: diaria, con dos comodines por mes", () => {
  expect(COMODINES_POR_MES).toBe(2);
});

describe("los días seguidos", () => {
  it("cuenta nueva sin nada: cero, sin comodines usados y sin marcar ningún día", () => {
    const r = calcular("2026-12-10", []);
    expect(r.completa).toBe(true);
    expect(r.constancia).toMatchObject({
      seguidos: 0,
      oMas: false,
      hoyCuenta: false,
      comodinesUsados: 0,
      comodinesRestantes: 2,
    });
    expect(new Set(r.constancia.mes.dias.map((d) => d.estado))).toEqual(
      new Set(["fuera", "pendiente"]),
    );
  });

  it("cuenta nueva con su primer día hoy: uno, y nada que decir de los días de antes", () => {
    const r = calcular("2026-12-10", ["2026-12-10"]);
    expect(r.completa).toBe(true);
    expect(r.constancia.seguidos).toBe(1);
    expect(r.constancia.comodinesUsados).toBe(0);
    expect(estado(r, 9)).toBe("fuera");
    expect(estado(r, 10)).toBe("al_dia");
  });

  it("hoy sin registrar no corta, no suma y no gasta comodín", () => {
    const r = calcular("2026-12-10", rango("2026-12-05", 5));
    expect(r.constancia).toMatchObject({ seguidos: 5, hoyCuenta: false, comodinesUsados: 0 });
    expect(r.constancia.mes.dias[9]).toEqual({ dia: 10, estado: "pendiente", esHoy: true });
  });

  it("al registrar hoy, suma uno", () => {
    const antes = calcular("2026-12-10", rango("2026-12-05", 5));
    const despues = calcular("2026-12-10", rango("2026-12-05", 6));
    expect(despues.constancia.seguidos).toBe(antes.constancia.seguidos + 1);
    expect(despues.constancia.hoyCuenta).toBe(true);
  });

  it("días repetidos, desordenados o futuros no cambian la cuenta", () => {
    const r = calcular("2026-12-10", ["2026-12-10", "2026-12-09", "2026-12-10", "2026-12-25"]);
    expect(r.constancia.seguidos).toBe(2);
    expect(estado(r, 25)).toBe("fuera");
  });
});

describe("los comodines", () => {
  it("un día sin registro usa uno: la cuenta sigue y ese día no suma", () => {
    const r = calcular("2026-12-10", [...rango("2026-12-05", 2), ...rango("2026-12-08", 3)]);
    expect(r.constancia).toMatchObject({
      seguidos: 5,
      comodinesUsados: 1,
      comodinesRestantes: 1,
    });
    expect(estado(r, 7)).toBe("comodin");
  });

  it("sin comodines, vuelve a empezar; los usados quedan usados", () => {
    const r = calcular("2026-12-12", [...rango("2026-12-03", 3), ...rango("2026-12-10", 3)]);
    // 6 y 7 con comodín, 8 y 9 sin nada.
    expect([6, 7, 8, 9].map((d) => estado(r, d))).toEqual([
      "comodin",
      "comodin",
      "sin_registro",
      "sin_registro",
    ]);
    expect(r.constancia).toMatchObject({ seguidos: 3, comodinesRestantes: 0 });
  });

  it("con la cuenta en cero no se gastan", () => {
    const r = calcular("2026-12-12", ["2026-12-11"]);
    expect(r.constancia).toMatchObject({ seguidos: 1, comodinesUsados: 0 });
  });

  it("cambio de mes: vuelven los dos, y la cuenta pasa de un mes al otro", () => {
    // 30 y 31 de enero con comodín, 1 de febrero con uno de febrero, 2 y 3 al día.
    const dias = [...rango("2027-01-20", 10), "2027-02-02", "2027-02-03"];
    const r = calcular("2027-02-03", dias, "2026-10-01");
    expect(r.completa).toBe(true);
    expect(r.constancia).toMatchObject({
      seguidos: 12,
      comodinesUsados: 1,
      comodinesRestantes: 1,
    });
    expect(estado(r, 1)).toBe("comodin");
    expect(r.constancia.mes).toMatchObject({ anio: 2027, mes: 2 });
    expect(r.constancia.mes.dias).toHaveLength(28);
  });

  it("el día 1, todavía sin registrar, ya muestra el mes nuevo con sus dos comodines", () => {
    const r = calcular("2027-01-01", rango("2026-12-20", 12));
    expect(r.constancia).toMatchObject({ seguidos: 12, comodinesRestantes: 2 });
    expect(r.constancia.mes).toMatchObject({ anio: 2027, mes: 1 });
    expect(r.constancia.mes.dias).toHaveLength(31);
  });

  it("año bisiesto: febrero tiene 29", () => {
    expect(calcular("2028-02-29", ["2028-02-29"]).constancia.mes.dias).toHaveLength(29);
  });
});

describe("cuándo alcanza lo leído", () => {
  it("si la cuenta viene de antes de lo leído, pide más", () => {
    const r = calcular("2026-12-10", rango("2026-11-01", 40));
    expect(r.completa).toBe(false);
    expect(r.constancia.oMas).toBe(true);
  });

  it("si lo de antes cambia los comodines de este mes, también pide más", () => {
    // Leído solo diciembre: que el 1 use un comodín depende de cómo cerró noviembre.
    const dias = rango("2026-12-02", 9);
    expect(calcular("2026-12-10", dias, "2026-12-01").completa).toBe(false);
    expect(calcular("2026-12-10", dias).completa).toBe(true);
  });

  it("leer de más nunca cambia un resultado completo", () => {
    // Un año de días sintéticos con huecos seudoaleatorios, siempre los mismos.
    let semilla = 7;
    const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
    for (let caso = 0; caso < 200; caso += 1) {
      const lleno = 0.6 + azar() * 0.4;
      const dias = rango("2025-12-01", 390).filter(() => azar() < lleno);
      const hoy = rango("2026-10-01", 80)[Math.floor(azar() * 80)]!;
      const largo = calcular(hoy, dias, primeroDeMes(hoy, 9));
      for (const meses of [1, 4]) {
        const corto = calcular(hoy, dias, primeroDeMes(hoy, meses));
        if (corto.completa) expect(corto.constancia).toEqual(largo.constancia);
      }
    }
  });
});

describe("la zona de la persona", () => {
  // 11:30 p. m. del 31 de diciembre en Costa Rica: en UTC ya es 1 de enero.
  const instante = "2027-01-01T05:30:00+00:00";

  it("un movimiento de la noche cuenta en el día de la persona, no en el de UTC", () => {
    expect([...diasEnZona([instante], "America/Costa_Rica")]).toEqual(["2026-12-31"]);
    expect([...diasEnZona([instante], "UTC")]).toEqual(["2027-01-01"]);
    expect([...diasEnZona([instante], "Asia/Tokyo")]).toEqual(["2027-01-01"]);
  });

  it("da el mismo día que `local_day`, también en el cambio de hora", () => {
    for (const tz of ["America/Costa_Rica", "America/New_York", "Pacific/Auckland", "UTC"]) {
      for (const i of ["2026-03-08T06:59:59Z", "2026-11-01T05:00:00Z", "2026-07-15T12:00:00Z"]) {
        expect([...diasEnZona([i], tz)]).toEqual([todayISOInTz(tz, new Date(i))]);
      }
    }
  });
});

it("primeroDeMes cruza el año", () => {
  expect(primeroDeMes("2027-01-31")).toBe("2027-01-01");
  expect(primeroDeMes("2027-01-31", 1)).toBe("2026-12-01");
  expect(primeroDeMes("2027-01-31", 12)).toBe("2026-01-01");
});
