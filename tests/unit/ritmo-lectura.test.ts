/**
 * La lectura del ritmo del mes: la frase y el tono que comparten el titular de Hoy · Panel y la
 * trayectoria de Flujo · Gastos. Si las dos pantallas redactan distinto el mismo veredicto, la
 * persona lee dos productos: por eso la redacción vive en un solo lugar y se prueba acá.
 *
 * «Libre para gastar» sale del motor real (`calcularLibreParaGastar`), no de un objeto a mano.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  calcularLibreParaGastar,
  lecturaDelRitmo,
  serieDelRitmo,
  type EntradaLibreParaGastar,
} from "@/modules/financial-base";

const fmt = (n: number) => `₡${Math.round(n)}`;

function libre(over: Partial<EntradaLibreParaGastar> = {}) {
  return calcularLibreParaGastar({
    moneda: "CRC",
    diasDelMes: 30,
    hoy: 15,
    ingresoEsperado: 1_000_000,
    presupuestoGasto: 600_000,
    compromisos: [],
    gastos: [{ dia: 5, valor: 300_000 }], // justo al ritmo: 600.000 × 15/30
    ...over,
  });
}

describe("la frase del veredicto", () => {
  it("al ritmo", () => {
    expect(lecturaDelRitmo(libre(), fmt)).toEqual({ frase: "Vas al ritmo del mes.", tono: "pos" });
  });

  it("por encima: dice cuánto, y avisa sin alarmar", () => {
    const l = libre({ gastos: [{ dia: 5, valor: 400_000 }] });
    expect(lecturaDelRitmo(l, fmt)).toEqual({
      frase: "Vas ₡100000 por encima del ritmo ideal.",
      tono: "aviso",
    });
  });

  it("por debajo: dice cuánto, a favor", () => {
    const l = libre({ gastos: [{ dia: 5, valor: 200_000 }] });
    expect(lecturaDelRitmo(l, fmt)).toEqual({
      frase: "Vas ₡100000 por debajo del ritmo ideal.",
      tono: "pos",
    });
  });

  it("el desvío se escribe sin signo: «por encima» y «por debajo» ya lo dicen", () => {
    const abajo = lecturaDelRitmo(libre({ gastos: [{ dia: 5, valor: 200_000 }] }), fmt);
    expect(abajo.frase).not.toContain("-");
  });

  it("mes recién abierto: no hay ritmo que juzgar", () => {
    const l = libre({ hoy: 1, gastos: [{ dia: 1, valor: 90_000 }] });
    expect(lecturaDelRitmo(l, fmt)).toEqual({
      frase: "Mes recién iniciado: todavía no hay ritmo que medir.",
      tono: "neutro",
    });
  });

  it("sin presupuesto: invita a repartirlo", () => {
    const l = libre({ presupuestoGasto: 0 });
    const r = lecturaDelRitmo(l, fmt);
    expect(r.tono).toBe("aviso");
    expect(r.frase).toMatch(/no tiene presupuesto/);
  });

  it("que ya no quede nada libre manda sobre el ritmo", () => {
    // Entra 500.000, ya se gastaron 550.000: el ritmo puede decir cualquier cosa, la noticia es esta.
    const l = libre({ ingresoEsperado: 500_000, gastos: [{ dia: 5, valor: 550_000 }] });
    expect(l.monto).toBeLessThan(0);
    expect(lecturaDelRitmo(l, fmt)).toEqual({
      frase: "Ya gastaste o comprometiste ₡50000 más de lo que entra este mes.",
      tono: "neg",
    });
  });

  it("habla de vos: ni «tú» ni «usted»", () => {
    const frases = [
      libre(),
      libre({ gastos: [{ dia: 5, valor: 400_000 }] }),
      libre({ presupuestoGasto: 0 }),
      libre({ ingresoEsperado: 500_000, gastos: [{ dia: 5, valor: 550_000 }] }),
    ].map((l) => lecturaDelRitmo(l, fmt).frase);
    for (const f of frases) expect(f).not.toMatch(/\b(tienes|puedes|gastaste tú|usted|reparte)\b/i);
  });
});

describe("la serie del gráfico", () => {
  it("una fila por día del mes, con el día como etiqueta", () => {
    const s = serieDelRitmo(libre());
    expect(s).toHaveLength(30);
    expect(s[0]!.x).toBe("1");
    expect(s[29]!.x).toBe("30");
  });

  it("el real llega hasta hoy: los días que faltan no llevan la clave, no un cero", () => {
    const s = serieDelRitmo(libre());
    expect(s[14]).toMatchObject({ x: "15", Real: 300_000 });
    expect("Real" in s[15]!).toBe(false);
    expect(s.filter((p) => "Real" in p)).toHaveLength(15);
  });

  it("el ideal cierra el mes en el presupuesto completo", () => {
    const s = serieDelRitmo(libre());
    expect(s[29]!.Ideal).toBe(600_000);
  });

  it("con compromisos, el ideal también cierra en el presupuesto completo", () => {
    const l = libre({
      compromisos: [{ id: "debt:1", nombre: "Préstamo", monto: 200_000 }],
      gastos: [{ dia: 5, valor: 200_000, compromisoId: "debt:1" }],
    });
    expect(serieDelRitmo(l)[29]!.Ideal).toBe(600_000);
  });
});

describe("una sola redacción en las dos pantallas", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");

  it("el titular de Hoy delega en la lectura compartida", () => {
    const src = leer("src/modules/dashboard/engine/home-v2.ts");
    expect(src).toContain("lecturaDelRitmo");
    expect(src).not.toMatch(/por encima del ritmo ideal/);
  });

  it("la trayectoria de Gastos usa la misma lectura y el mismo gráfico", () => {
    const src = leer("src/modules/financial-base/components/v2/trayectoria-del-mes.tsx");
    expect(src).toContain("lecturaDelRitmo(");
    expect(src).toContain("serieDelRitmo(");
    expect(src).toContain("<RitmoDelMes");
  });

  it("Gastos solo la muestra del mes en curso y con presupuesto", () => {
    const src = leer("src/app/(dashboard)/gastos/page.tsx");
    expect(src).toMatch(
      /enCurso \? getLibreParaGastar\(\)\.catch\(\(\) => null\) : Promise\.resolve\(null\)/,
    );
    expect(src).toContain('libre.veredicto !== "sin_presupuesto"');
  });
});
