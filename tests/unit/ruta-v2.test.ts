/**
 * «Tu ruta» (H-11), lo que escribe. La etapa la decide el motor de verdad (`buildStage`): si cambia
 * su orden, estas pruebas lo dicen. Todo inventado.
 */
import { describe, expect, it } from "vitest";

import { rutaV2, type LecturaDeLaRuta } from "@/app/(mobile)/m/lib/ruta-v2";
import { detectConcentration } from "@/lib/insights/detectors";
import { RUTAS_MOVILES_APP } from "@/lib/revalidation/rutas-espejo";
import { buildStage, STAGE_LABELS, type ActionEngineInput } from "@/modules/actions";

type Caso = {
  flujo?: number;
  ingreso?: number;
  mesCerrado?: string | null;
  fondo?: "emergency" | "peace" | "done";
  brechaPaz?: number;
  monedaDelFondo?: string;
  moneda?: string;
  deudas?: { id: string; name: string; apr: number; balance: number }[];
  aportes?: number;
  /** Cuánto pesa la mayor de `posiciones`, en %. */
  mayor?: number;
  posiciones?: number;
  conCrecimiento?: boolean;
};

const TARJETA = { id: "d1", name: "Tarjeta de ejemplo", apr: 24, balance: 1_850_000 };

function lectura(c: Caso = {}): LecturaDeLaRuta {
  const moneda = c.moneda ?? "CRC";
  const fondos = {
    activeFund: c.fondo ?? "done",
    emergency: { gap: c.fondo === "emergency" ? 400_000 : 0 },
    peace: { gap: c.brechaPaz ?? (c.fondo && c.fondo !== "done" ? 900_000 : 0) },
    currency: c.monedaDelFondo ?? moneda,
  };
  const deudas = c.deudas ?? [];
  const flujo = c.flujo ?? 200_000;
  const portafolio = { posiciones: c.posiciones ?? 3, mayor: (c.mayor ?? 40) / 100 };
  const stage = buildStage({
    currency: moneda,
    freeCashflow: flujo,
    funds: fondos,
    expensiveDebts: deudas,
    recurringHoldings: c.aportes ?? 1,
    insights: detectConcentration({
      slices: Array.from({ length: portafolio.posiciones }, (_, i) => ({
        label: `Posición ${i}`,
        pct: i === 0 ? portafolio.mayor : 0,
      })),
      totalValue: 1_000_000,
    }),
  } as unknown as ActionEngineInput);
  return {
    plan: {
      stage,
      currency: moneda,
      inputs: {
        surplus: Math.max(0, flujo),
        expensiveDebt: deudas[0] ?? null,
        fundsCovered: fondos.activeFund === "done",
        activeGoals: 0,
        nextReview: "2027-01-01",
      },
    },
    base: {
      moneda,
      incompleto: false,
      flujoLibre: flujo,
      ingreso: c.ingreso ?? 1_000_000,
      mesCerrado: c.mesCerrado ?? null,
    },
    fondos,
    posicionesConAporte: stage.level === 4 ? (c.aportes ?? 1) : null,
    portafolio: stage.level === 5 ? portafolio : null,
    conCrecimiento: c.conCrecimiento ?? true,
  };
}

const vmDe = (c: Caso) => {
  const vm = rutaV2(lectura(c));
  if (!vm) throw new Error("sin sección");
  return vm;
};

/** Un caso por etapa, y la ruta completa. */
const CASOS: Record<string, Caso> = {
  "1": { flujo: -45_000 },
  "1 sin ingresos": { flujo: 0, ingreso: 0 },
  "2 emergencia": { fondo: "emergency" },
  "2 paz": { fondo: "peace" },
  "3": { deudas: [TARJETA] },
  "4": { aportes: 0 },
  "4 sin Crecimiento": { aportes: 0, conCrecimiento: false },
  "5": { mayor: 72 },
  "5 con una posición": { posiciones: 1, mayor: 100 },
  "5 sin Crecimiento": { mayor: 72, conCrecimiento: false },
  completa: {},
  "completa sin Crecimiento": { conCrecimiento: false },
};

describe("qué falta y qué hacer, por etapa", () => {
  it.each([
    [
      "1",
      "Estabilidad",
      "Tu presupuesto del mes queda ₡45.000 por debajo de cero. Pasás de etapa cuando quede algo a favor.",
      "/m/gastos",
    ],
    [
      "1 sin ingresos",
      "Estabilidad",
      "Tu presupuesto todavía no tiene ingresos. Con ellos se ve si el mes deja plata a favor.",
      "/m/ingresos?administrar=1",
    ],
    [
      "2 emergencia",
      "Protección mínima",
      "Te faltan ₡400.000 para completar tu fondo de emergencia. Después sigue el de paz.",
      "/m/fondos",
    ],
    [
      "2 paz",
      "Protección mínima",
      "Te faltan ₡900.000 para completar tu fondo de paz.",
      "/m/fondos",
    ],
    [
      "3",
      "Sin deuda cara",
      "Te falta terminar de pagar «Tarjeta de ejemplo»: ₡1.850.000 al 24 % anual.",
      "/m/deudas",
    ],
    [
      "4",
      "Crecimiento inicial",
      "Te falta un aporte mensual automático a una inversión. Tu presupuesto del mes deja ₡200.000 libres.",
      "/m/inversiones?administrar=1",
    ],
    [
      "5",
      "Crecimiento estructurado",
      "Una sola posición es el 72 % de tu portafolio. La etapa se cumple cuando baje del 60 %.",
      "/m/inversiones",
    ],
    [
      "5 con una posición",
      "Crecimiento estructurado",
      "Tenés una sola posición. El reparto se mide a partir de la segunda.",
      "/m/inversiones",
    ],
    [
      "completa",
      "Crecimiento estructurado",
      "Si algo cambia en tus números, lo vas a ver acá.",
      "/m/libertad",
    ],
  ])("%s", (caso, etapa, falta, href) => {
    const vm = vmDe(CASOS[caso]!);
    expect(vm).toMatchObject({ etapa, falta });
    expect(vm.accion.href).toBe(href);
  });

  it("cuenta las otras deudas caras, y escribe una tasa con decimales", () => {
    const otra = (id: string) => ({ ...TARJETA, id, apr: 18 });
    const primera = { ...TARJETA, apr: 38.5 };
    expect(vmDe({ deudas: [primera, otra("d2")] }).falta).toBe(
      "Te falta terminar de pagar «Tarjeta de ejemplo»: ₡1.850.000 al 38,5 % anual. Hay otra deuda por encima del 12 %.",
    );
    expect(vmDe({ deudas: [primera, otra("d2"), otra("d3")] }).falta).toContain(
      "Hay otras 2 deudas por encima del 12 %.",
    );
  });

  it("si las cifras son las del mes cerrado, lo dice", () => {
    const mesCerrado = "noviembre";
    expect(vmDe({ flujo: -45_000, mesCerrado }).falta).toContain(
      "Tu presupuesto de noviembre quedó ₡45.000 por debajo de cero.",
    );
    expect(vmDe({ aportes: 0, mesCerrado }).falta).toContain(
      "Tu presupuesto de noviembre dejó ₡200.000 libres.",
    );
  });

  it("el fondo va en su moneda, aunque la pantalla se vea en otra", () => {
    expect(vmDe({ fondo: "emergency", moneda: "USD", monedaDelFondo: "CRC" }).falta).toContain(
      "₡400.000",
    );
  });

  it("una cifra de nueve dígitos sale entera, y una con decimales, redondeada como en toda la app", () => {
    expect(vmDe({ deudas: [{ ...TARJETA, balance: 123_456_789 }] }).falta).toContain(
      "₡123.456.789",
    );
    expect(vmDe({ flujo: -45.5, moneda: "USD" }).falta).toContain("$46 por debajo de cero.");
    expect(vmDe({ flujo: 0 }).falta).toContain("queda en ₡0.");
  });
});

describe("sin Crecimiento en el plan", () => {
  it.each(["4 sin Crecimiento", "5 sin Crecimiento", "completa sin Crecimiento"])(
    "%s: no manda a una pantalla bloqueada",
    (caso) => {
      expect(vmDe(CASOS[caso]!).accion).toEqual({ texto: "Ver tus metas", href: "/m/metas" });
    },
  );
});

describe("las cinco etapas", () => {
  const estados = (c: Caso) => vmDe(c).etapas.map((e) => e.estado);

  it("las anteriores cumplidas, la actual y las que siguen, con el estado en palabras", () => {
    const vm = vmDe(CASOS["3"]!);
    expect(vm.avance).toBe("Etapa 3 de 5");
    expect(vm.etapas.map((e) => e.nombre)).toEqual(STAGE_LABELS);
    expect(vm.etapas.map((e) => e.dice)).toEqual([
      "Cumplida",
      "Cumplida",
      "Ahora",
      "Después",
      "Después",
    ]);
    expect(vm.etapas.every((e) => e.condicion.length > 0)).toBe(true);
  });

  it("en la quinta con algo pendiente, la quinta es la actual; sin nada pendiente, están todas", () => {
    expect(estados(CASOS["5"]!)).toEqual(["hecha", "hecha", "hecha", "hecha", "actual"]);
    expect(estados({})).toEqual(Array(5).fill("hecha"));
    expect(vmDe({}).avance).toBe("Las cinco cumplidas");
    // Con una sola posición el motor no señala nada, pero no se da por cumplida.
    expect(vmDe(CASOS["5 con una posición"]!).avance).toBe("Etapa 5 de 5");
  });

  it("toda acción va a una pantalla de `/m` que existe", () => {
    for (const caso of Object.values(CASOS)) {
      expect(RUTAS_MOVILES_APP).toContain(vmDe(caso).accion.href.split("?")[0]);
    }
  });
});

describe("si una fuente del plan se cayó, no hay sección", () => {
  it.each<[string, Caso, (e: LecturaDeLaRuta) => void]>([
    // El plan cree que el flujo es cero porque no lo pudo leer.
    ["el flujo", { flujo: 0 }, (e) => (e.base.flujoLibre = 200_000)],
    // El plan da los fondos por completos porque no los pudo leer.
    ["los fondos", { aportes: 0 }, (e) => (e.fondos.activeFund = "emergency")],
    ["las posiciones", { aportes: 0 }, (e) => (e.posicionesConAporte = 2)],
    ["las posiciones, sin confirmar", { aportes: 0 }, (e) => (e.posicionesConAporte = null)],
    // El aviso se descartó, pero el portafolio sigue igual.
    ["el reparto", {}, (e) => (e.portafolio = { posiciones: 3, mayor: 0.72 })],
    ["el reparto, sin confirmar", {}, (e) => (e.portafolio = null)],
    ["el presupuesto del mes", {}, (e) => (e.base.incompleto = true)],
    // Sin control ni excedente, el plan cae a la moneda principal.
    ["la moneda", { flujo: -45_000 }, (e) => (e.base.moneda = "USD")],
  ])("%s", (_, caso, romper) => {
    const e = lectura(caso);
    expect(rutaV2(e)).not.toBeNull();
    romper(e);
    expect(rutaV2(e)).toBeNull();
  });
});

describe("el tono", () => {
  it("sin exclamaciones, emojis, rayas, cadenas de puntos ni «tú»", () => {
    for (const caso of Object.values(CASOS)) {
      const vm = vmDe(caso);
      const texto = [vm.avance, vm.falta, vm.accion.texto, ...vm.etapas.map((e) => e.condicion)];
      expect(texto.join(" ")).not.toMatch(
        /[¡!·—→]|\p{Extended_Pictographic}|\b(tienes|puedes|tú)\b/iu,
      );
    }
  });
});
