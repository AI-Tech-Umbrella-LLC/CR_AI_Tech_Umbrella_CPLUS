/**
 * Hoy · Panel (Home v2) — lo que la pantalla ESCRIBE. El componente no decide un signo, un tono ni
 * una frase: los recibe de `engine/home-v2.ts`, así que la jerarquía verbal del panel se prueba acá.
 *
 * «Libre para gastar» se construye con el motor real (`calcularLibreParaGastar`): si su contrato
 * cambia, estos casos lo notan sin que nadie los actualice a mano.
 */
import { describe, it, expect } from "vitest";

import { calcularLibreParaGastar, type EntradaLibreParaGastar } from "@/modules/financial-base";
import { contextoDeHoy, titularDeHoy } from "@/modules/dashboard/engine/home-v2";
import type { DashboardKpis } from "@/modules/dashboard/engine/kpis";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("es-CR").replace(/\s/g, ".")}`;

const KPIS_VACIOS: DashboardKpis = {
  currency: "CRC",
  flujo: null,
  ahorro: null,
  deudas: null,
  inversiones: null,
  libertad: null,
  patrimonio: null,
};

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

describe("el titular", () => {
  it("sin dato no hay titular: la pantalla lo dice, no pinta un cero", () => {
    expect(titularDeHoy(null, KPIS_VACIOS, fmt)).toBeNull();
  });

  it("al ritmo", () => {
    const t = titularDeHoy(libre(), KPIS_VACIOS, fmt)!;
    expect(t.modo).toBe("libre");
    expect(t.etiqueta).toBe("Libre para gastar este mes");
    expect(t.valor).toBe(700_000);
    expect(t.frase).toBe("Vas al ritmo del mes.");
    expect(t.tono).toBe("pos");
    expect(t.formula).toEqual({ ingreso: 1_000_000, gasto: 300_000, compromisos: 0 });
  });

  it("por encima: la frase lleva el monto y el sentido, no solo un color", () => {
    const t = titularDeHoy(libre({ gastos: [{ dia: 5, valor: 400_000 }] }), KPIS_VACIOS, fmt)!;
    expect(t.frase).toMatch(/^Vas ₡100\D?000 por encima del ritmo ideal\.$/);
    expect(t.tono).toBe("aviso");
  });

  it("por debajo", () => {
    const t = titularDeHoy(libre({ gastos: [{ dia: 5, valor: 200_000 }] }), KPIS_VACIOS, fmt)!;
    expect(t.frase).toMatch(/^Vas ₡100\D?000 por debajo del ritmo ideal\.$/);
    expect(t.tono).toBe("pos");
  });

  it("mes recién iniciado: el número sale, el veredicto no", () => {
    const t = titularDeHoy(
      libre({ hoy: 2, gastos: [{ dia: 1, valor: 250_000 }] }),
      KPIS_VACIOS,
      fmt,
    )!;
    expect(t.frase).toBe("Mes recién iniciado: todavía no hay ritmo que medir.");
    expect(t.tono).toBe("neutro");
    expect(t.valor).toBe(750_000);
  });

  it("si ya no queda nada libre, eso manda sobre el ritmo y no promete nada por día", () => {
    const t = titularDeHoy(libre({ ingresoEsperado: 250_000 }), KPIS_VACIOS, fmt)!;
    expect(t.valor).toBe(-50_000);
    expect(t.frase).toMatch(
      /^Ya gastaste o comprometiste ₡50\D?000 más de lo que entra este mes\.$/,
    );
    expect(t.tono).toBe("neg");
    expect(t.nota).toBeNull();
  });

  it("lo libre por día, en singular y en plural", () => {
    expect(titularDeHoy(libre(), KPIS_VACIOS, fmt)!.nota).toMatch(/por día · quedan 16 días$/);
    expect(titularDeHoy(libre({ hoy: 30 }), KPIS_VACIOS, fmt)!.nota).toMatch(
      /por día · queda 1 día$/,
    );
  });

  it("el ritmo: una fila por día, y lo real se corta en hoy", () => {
    const t = titularDeHoy(libre(), KPIS_VACIOS, fmt)!;
    expect(t.ritmo).toHaveLength(30);
    expect(t.ritmo[0]).toEqual({ x: "1", Ideal: 20_000, Real: 0 });
    expect(t.ritmo[14]).toMatchObject({ x: "15", Real: 300_000 });
    expect("Real" in t.ritmo[15]!).toBe(false);
    expect(t.hoy).toBe(15);
  });

  it("sin presupuesto de gasto, el titular pasa a ser el flujo del mes", () => {
    const sinPresupuesto = libre({ presupuestoGasto: 0 });
    const conFlujo = {
      ...KPIS_VACIOS,
      flujo: { real: 420_000, plan: 0, realIngreso: 720_000, realGasto: 300_000 },
    } as unknown as DashboardKpis;
    const t = titularDeHoy(sinPresupuesto, conFlujo, fmt)!;
    expect(t.modo).toBe("flujo");
    expect(t.etiqueta).toBe("Flujo del mes");
    expect(t.valor).toBe(420_000);
    expect(t.tono).toBe("aviso");
    expect(t.frase).toMatch(/no tiene presupuesto de gasto/);
    expect(t.ritmo).toEqual([]);
    expect(t.formula).toBeNull();
  });
});

describe("las tres tarjetas de contexto", () => {
  const de = (r: ReturnType<typeof contextoDeHoy>, clave: string) =>
    r.find((t) => t.clave === clave)!;

  it("siempre son tres, en el mismo orden, cada una con su destino", () => {
    const r = contextoDeHoy(libre(), KPIS_VACIOS, fmt);
    expect(r.map((t) => t.clave)).toEqual(["patrimonio", "flujo", "compromisos"]);
    expect(r.map((t) => t.href)).toEqual(["/mi-rich-life", "/mi-base-financiera", "/gastos"]);
  });

  it("una fuente que no cargó se dice con una raya, nunca con un cero", () => {
    const r = contextoDeHoy(null, KPIS_VACIOS, fmt);
    for (const t of r) {
      expect(t.valor, t.clave).toBe("—");
      expect(t.tono, t.clave).toBe("neutro");
    }
  });

  it("patrimonio: un mes en curso no se juzga", () => {
    const k = (patrimonio: Record<string, unknown>) =>
      ({
        ...KPIS_VACIOS,
        patrimonio: { neto: 19_000_000, ...patrimonio },
      }) as unknown as DashboardKpis;
    const enCurso = de(
      contextoDeHoy(null, k({ velocidad: 300_000, velocidadParcial: true }), fmt),
      "patrimonio",
    );
    expect(enCurso.detalle).toMatch(/^\+₡300\D?000 en lo que va del mes, todavía en curso\.$/);
    expect(enCurso.tono).toBe("neutro");
    const cerrado = de(
      contextoDeHoy(null, k({ velocidad: -120_000, velocidadParcial: false }), fmt),
      "patrimonio",
    );
    expect(cerrado.detalle).toMatch(/^−₡120\D?000 frente al cierre anterior\.$/);
    expect(cerrado.tono).toBe("neg");
    const sinHistorico = de(
      contextoDeHoy(null, k({ velocidad: null, velocidadParcial: false }), fmt),
      "patrimonio",
    );
    expect(sinHistorico.detalle).toBe("Aún sin un mes cerrado para comparar.");
  });

  it("flujo: el valor lleva signo y el detalle dice de dónde sale", () => {
    const k = {
      ...KPIS_VACIOS,
      flujo: { real: -80_000, plan: 150_000, realIngreso: 900_000, realGasto: 980_000 },
    } as unknown as DashboardKpis;
    const f = de(contextoDeHoy(null, k, fmt), "flujo");
    expect(f.valor).toMatch(/^−₡80\D?000$/);
    expect(f.tono).toBe("neg");
    expect(f.detalle).toMatch(/^Entró ₡900\D?000 y salió ₡980\D?000\. Plan: \+₡150\D?000\.$/);
  });

  it("compromisos: ninguno, todos pagados, uno o varios", () => {
    const con = (
      compromisos: { id: string; nombre: string; monto: number }[],
      pagos: string[] = [],
    ) =>
      de(
        contextoDeHoy(
          libre({
            presupuestoGasto: 900_000,
            compromisos,
            gastos: pagos.map((id) => ({ dia: 3, valor: 1_000_000, compromisoId: id })),
          }),
          KPIS_VACIOS,
          fmt,
        ),
        "compromisos",
      );
    const cuota = { id: "debt:1", nombre: "Pago — Carro", monto: 185_000 };
    const aporte = { id: "goal:1", nombre: "Aporte — Viaje", monto: 70_000 };

    expect(con([]).detalle).toMatch(/^No hay cuotas, aportes ni recurrentes/);
    expect(con([cuota], ["debt:1"]).detalle).toBe(
      "Todo lo comprometido de este mes ya está pagado.",
    );
    expect(con([cuota]).detalle).toBe("Falta 1 pago: Pago — Carro.");
    const dos = con([aporte, cuota]);
    expect(dos.detalle).toBe("Faltan 2 pagos. El mayor: Pago — Carro.");
    expect(dos.valor).toMatch(/^₡255\D?000$/);
  });
});
