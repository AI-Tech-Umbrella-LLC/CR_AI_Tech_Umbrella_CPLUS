/**
 * Una cuenta sin ingresos cargados —ni esperados ni recibidos— que ya gastó o comprometió algo.
 * «Libre para gastar» sale negativo, pero no se pasó: la app todavía no sabe cuánto entra. Hoy no
 * dice «Te pasaste por» en rojo; dice «Gastado y comprometido» y pide los ingresos, con tono de
 * aviso, en el panel web, en `/m`, en Flujo, en Progreso y en el saludo del Asesor.
 *
 * «Libre para gastar» sale del motor real (`calcularLibreParaGastar`), no de un objeto a mano.
 */
import { describe, it, expect } from "vitest";

import {
  calcularLibreParaGastar,
  lecturaDelRitmo,
  sinIngresos,
  type EntradaLibreParaGastar,
} from "@/modules/financial-base";
import { FRASE_SIN_INGRESOS } from "@/modules/financial-base/engine/ritmo-lectura";
import { titularDeHoy } from "@/modules/dashboard/engine/home-v2";
import type { DashboardKpis } from "@/modules/dashboard/engine/kpis";
import { hoyMovil } from "@/app/(mobile)/m/lib/hoy-movil";
import { cuentaSinDatos, hoyPanelV2, veredictoEnPildora } from "@/app/(mobile)/m/lib/hoy-panel-v2";
import { hoyProgresoV2 } from "@/app/(mobile)/m/lib/hoy-progreso-v2";
import { asesorV2 } from "@/app/(mobile)/m/lib/asesor-v2";

const fmt = (n: number) => `₡${Math.round(n)}`;
const HOY = "2026-12-15";

const KPIS_VACIOS: DashboardKpis = {
  currency: "CRC",
  flujo: null,
  ahorro: null,
  deudas: null,
  inversiones: null,
  libertad: null,
  patrimonio: null,
};

/** Sin ingresos: el presupuesto existe porque el fondo o la cuota generan su línea derivada. */
function libre(over: Partial<EntradaLibreParaGastar> = {}) {
  return calcularLibreParaGastar({
    moneda: "CRC",
    diasDelMes: 30,
    hoy: 15,
    ingresoEsperado: 0,
    presupuestoGasto: 200_000,
    compromisos: [],
    gastos: [],
    ...over,
  });
}

const CUOTA = [{ id: "c1", nombre: "Cuota", monto: 150_000 }];

const CASOS = {
  "con un gasto": libre({ gastos: [{ dia: 3, valor: 40_000 }] }),
  "con un compromiso": libre({ compromisos: CUOTA }),
  "con los dos": libre({ compromisos: CUOTA, gastos: [{ dia: 3, valor: 40_000 }] }),
};

describe("sin ingresos y con gasto o compromiso", () => {
  for (const [nombre, l] of Object.entries(CASOS)) {
    describe(nombre, () => {
      const total = l.gastoAHoy + l.compromisosPendientes;

      it("los números no cambian: el monto sigue siendo 0 − gastado − compromisos", () => {
        expect(l.monto).toBe(-total);
        expect(sinIngresos(l)).toBe(true);
      });

      it("la frase pide los ingresos, con tono de aviso", () => {
        expect(lecturaDelRitmo(l, fmt)).toEqual({ frase: FRASE_SIN_INGRESOS, tono: "aviso" });
        expect(FRASE_SIN_INGRESOS).toBe(
          "Agregá tus ingresos y acá vas a ver cuánto te queda libre.",
        );
      });

      it("/m: «Gastado y comprometido», en positivo, sin pie por día", () => {
        const vm = hoyMovil(l, fmt, HOY);
        expect(vm.etiqueta).toBe("Gastado y comprometido");
        expect(vm.monto).toBe(total);
        expect(vm.tono).toBe("aviso");
        expect(vm.pie).toBeNull();
      });

      it("panel web: la misma etiqueta y el monto en positivo, sin nota por día", () => {
        const t = titularDeHoy(l, KPIS_VACIOS, fmt)!;
        expect(t.etiqueta).toBe("Gastado y comprometido");
        expect(t.valor).toBe(total);
        expect(t.tono).toBe("aviso");
        expect(t.nota).toBeNull();
      });

      it("la frase es la misma en el panel web y en /m (también en la píldora)", () => {
        const web = titularDeHoy(l, KPIS_VACIOS, fmt)!.frase;
        expect(hoyMovil(l, fmt, HOY).frase).toBe(web);
        expect(hoyPanelV2(l, fmt, HOY).frase).toBe(veredictoEnPildora(web));
        expect(veredictoEnPildora(web)).toBe(
          "Agregá tus ingresos y acá vas a ver cuánto te queda libre",
        );
      });

      it("no es una cuenta vacía: sigue viendo el panel, no el arranque", () => {
        expect(cuentaSinDatos(l)).toBe(false);
      });
    });
  }

  it("Progreso: la barra del mes en curso no se marca en contra", () => {
    const l = CASOS["con los dos"];
    const vm = hoyProgresoV2({
      hoyISO: "2026-12-18",
      moneda: "CRC",
      cierres: [],
      libreEnCurso: l.monto,
      enCursoSinIngresos: sinIngresos(l),
      fondo: null,
      deudas: null,
      patrimonio: null,
    });
    const barra = vm.barras.find((b) => b.enCurso)!;
    expect(barra.enContra).toBe(false);
    expect(barra.texto).toBe("Dic · en curso · sin ingresos cargados");
    expect(barra.texto).not.toContain("por encima");
  });

  it("Asesor: el saludo pide los ingresos, sin «más de lo que entra»", () => {
    const l = CASOS["con los dos"];
    const vm = asesorV2(
      {
        hoyISO: HOY,
        nombre: "Ana",
        ritmo: { frase: lecturaDelRitmo(l, fmt).frase, libre: l.monto },
      },
      fmt,
    );
    expect(vm.saludo).toBe(`Buenas, Ana. ${FRASE_SIN_INGRESOS}`);
  });
});

describe("lo que no cambia", () => {
  it("con ingreso real pero sin esperado: cuenta como ingreso, y se lee el ritmo", () => {
    const l = libre({ ingresoReal: 500_000, gastos: [{ dia: 3, valor: 100_000 }] });
    expect(sinIngresos(l)).toBe(false);
    expect(l.monto).toBe(400_000);
    expect(hoyMovil(l, fmt, HOY).etiqueta).toBe("Libre para gastar");
    expect(lecturaDelRitmo(l, fmt).frase).not.toBe(FRASE_SIN_INGRESOS);
  });

  it("con ingresos y pasado: sigue diciendo «Te pasaste por», en rojo", () => {
    const l = libre({ ingresoEsperado: 100_000, gastos: [{ dia: 3, valor: 140_000 }] });
    expect(sinIngresos(l)).toBe(false);
    expect(lecturaDelRitmo(l, fmt)).toEqual({
      frase: "Ya gastaste o comprometiste ₡40000 más de lo que entra este mes.",
      tono: "neg",
    });
    const vm = hoyMovil(l, fmt, HOY);
    expect(vm.etiqueta).toBe("Te pasaste por");
    expect(vm.monto).toBe(40_000);
    const t = titularDeHoy(l, KPIS_VACIOS, fmt)!;
    expect(t.etiqueta).toBe("Libre para gastar este mes");
    expect(t.valor).toBe(-40_000);
    expect(t.tono).toBe("neg");
  });

  it("con ingresos y pasado, Progreso sigue marcando la barra en contra", () => {
    const vm = hoyProgresoV2({
      hoyISO: "2026-12-18",
      moneda: "CRC",
      cierres: [],
      libreEnCurso: -40_000,
      enCursoSinIngresos: false,
      fondo: null,
      deudas: null,
      patrimonio: null,
    });
    expect(vm.barras.find((b) => b.enCurso)!.enContra).toBe(true);
  });

  it("sin presupuesto: la frase de siempre", () => {
    const l = libre({ presupuestoGasto: 0, gastos: [{ dia: 3, valor: 40_000 }] });
    expect(lecturaDelRitmo(l, fmt).frase).toBe(
      "Este mes no tiene presupuesto de gasto. Repartilo y acá vas a ver cuánto te queda libre.",
    );
  });

  it("cuenta vacía: no es «sin ingresos», sigue yendo al arranque", () => {
    const l = libre({ presupuestoGasto: 0 });
    expect(sinIngresos(l)).toBe(false);
    expect(cuentaSinDatos(l)).toBe(true);
    expect(hoyMovil(l, fmt, HOY).etiqueta).toBe("Libre para gastar");
  });
});
