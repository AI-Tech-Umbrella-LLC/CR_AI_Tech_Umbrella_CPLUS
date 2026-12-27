/**
 * Hoy móvil (pista M · M3) — lo que el titular de `/m` escribe y dibuja. El componente no decide
 * nada: recibe el modelo de `hoyMovil`, así que la pantalla se prueba acá.
 *
 * «Libre para gastar» sale del motor real, y la frase de `lecturaDelRitmo`: si el veredicto se
 * redacta distinto en el panel web, en Gastos o acá, hay un caso que lo dice.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  calcularLibreParaGastar,
  lecturaDelRitmo,
  type EntradaLibreParaGastar,
} from "@/modules/financial-base";
import {
  hoyMovil,
  LIENZO_RITMO,
  nombreDelMes,
  trazosDelRitmo,
} from "@/app/(mobile)/m/lib/hoy-movil";

const fmt = (n: number) => `₡${Math.round(n)}`;
const HOY = "2026-12-15";

function libre(over: Partial<EntradaLibreParaGastar> = {}) {
  return calcularLibreParaGastar({
    moneda: "CRC",
    diasDelMes: 30,
    hoy: 15,
    ingresoEsperado: 1_000_000,
    presupuestoGasto: 600_000,
    compromisos: [],
    gastos: [{ dia: 5, valor: 300_000 }], // justo al ritmo
    ...over,
  });
}

/** Todos los pares `x y` de un `d` de solo M/L. */
const puntos = (d: string) =>
  [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));

describe("el titular", () => {
  it("al ritmo: etiqueta, cifra, frase y cuánto queda por día", () => {
    const vm = hoyMovil(libre(), fmt, HOY);
    expect(vm.etiqueta).toBe("Libre para gastar");
    expect(vm.monto).toBe(700_000);
    expect(vm.tono).toBe("pos");
    expect(vm.pie).toBe("₡43750 por día · quedan 16 días de diciembre");
  });

  it("la frase es LA MISMA del panel web y de Gastos, en todos los veredictos", () => {
    const casos = [
      libre(),
      libre({ gastos: [{ dia: 5, valor: 400_000 }] }),
      libre({ gastos: [{ dia: 5, valor: 200_000 }] }),
      libre({ hoy: 1, gastos: [] }),
      libre({ presupuestoGasto: 0 }),
      libre({ ingresoEsperado: 500_000, gastos: [{ dia: 5, valor: 550_000 }] }),
    ];
    for (const l of casos) {
      const vm = hoyMovil(l, fmt, HOY);
      expect({ frase: vm.frase, tono: vm.tono }).toEqual(lecturaDelRitmo(l, fmt));
    }
  });

  it("si ya no queda nada libre, la cifra va en positivo y la etiqueta dice que te pasaste", () => {
    const vm = hoyMovil(
      libre({ ingresoEsperado: 500_000, gastos: [{ dia: 5, valor: 550_000 }] }),
      fmt,
      HOY,
    );
    expect(vm.etiqueta).toBe("Te pasaste por");
    expect(vm.monto).toBe(50_000);
    expect(vm.tono).toBe("neg");
    // «Por día» de un número negativo no es un consejo: no se escribe.
    expect(vm.pie).toBeNull();
  });

  it("el último día no promete «por día»", () => {
    const vm = hoyMovil(libre({ hoy: 30 }), fmt, "2026-11-30");
    expect(vm.pie).toBe("Es el último día de noviembre");
  });

  it("sin presupuesto: ni pie ni gráfico, solo la invitación a repartirlo", () => {
    const vm = hoyMovil(libre({ presupuestoGasto: 0 }), fmt, HOY);
    expect(vm.pie).toBeNull();
    expect(vm.ritmo).toBeNull();
    expect(vm.frase).toMatch(/no tiene presupuesto/);
  });

  it("mes recién abierto: todavía no hay ritmo que dibujar", () => {
    const vm = hoyMovil(libre({ hoy: 1, gastos: [{ dia: 1, valor: 20_000 }] }), fmt, "2026-12-01");
    expect(vm.ritmo).toBeNull();
    expect(vm.pie).toMatch(/quedan 30 días de diciembre/);
  });

  it("el mes sale de la fecha del usuario, sin pasar por el reloj del servidor", () => {
    expect(nombreDelMes("2026-01-31")).toBe("enero");
    expect(nombreDelMes("2026-09-01")).toBe("septiembre");
    expect(nombreDelMes("basura")).toBe("este mes");
  });
});

describe("el dibujo del ritmo", () => {
  const { ancho, alto, margen } = LIENZO_RITMO;

  it("el ideal cruza el mes entero y el real llega hasta hoy", () => {
    const l = libre();
    const t = trazosDelRitmo(l.ritmo, l.hoy)!;
    const ideal = puntos(t.ideal);
    const real = puntos(t.real);
    expect(ideal).toHaveLength(30);
    expect(real).toHaveLength(15);
    expect(ideal[0]!.x).toBe(margen);
    expect(ideal[29]!.x).toBe(ancho - margen);
    expect(real[14]!.x).toBeLessThan(ideal[29]!.x);
    // El punto de hoy está en el extremo del real.
    expect(t.hoy).toEqual(real[14]);
  });

  it("más gasto es más ARRIBA (y menor en SVG), y nada se sale del lienzo", () => {
    const l = libre();
    const t = trazosDelRitmo(l.ritmo, l.hoy)!;
    const ideal = puntos(t.ideal);
    expect(ideal[29]!.y).toBeLessThan(ideal[0]!.y);
    for (const p of [...ideal, ...puntos(t.real), ...puntos(t.area)]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(ancho);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(alto);
    }
  });

  it("si el gasto ya pasó el presupuesto, el real no se sale por arriba: manda el mayor", () => {
    const l = libre({ gastos: [{ dia: 5, valor: 900_000 }] });
    const t = trazosDelRitmo(l.ritmo, l.hoy)!;
    const real = puntos(t.real);
    const ideal = puntos(t.ideal);
    expect(Math.min(...real.map((p) => p.y))).toBeGreaterThanOrEqual(0);
    // Y el real queda POR ENCIMA del cierre del ideal, que es lo que hay que ver.
    expect(real[14]!.y).toBeLessThan(ideal[29]!.y);
  });

  it("el área se cierra contra la base, debajo del real", () => {
    const l = libre();
    const t = trazosDelRitmo(l.ritmo, l.hoy)!;
    expect(t.area.endsWith("Z")).toBe(true);
    expect(t.area.startsWith(t.real)).toBe(true);
    const base = Math.max(...puntos(t.area).map((p) => p.y));
    expect(base).toBeGreaterThanOrEqual(Math.max(...puntos(t.real).map((p) => p.y)));
  });

  it("sin nada que dibujar devuelve null, no un trazo vacío", () => {
    expect(trazosDelRitmo([], 1)).toBeNull();
    const sinPresupuesto = libre({ presupuestoGasto: 0, gastos: [] });
    expect(trazosDelRitmo(sinPresupuesto.ritmo, sinPresupuesto.hoy)).toBeNull();
  });

  it("la descripción dice lo que el dibujo muestra: gastado, día, presupuesto y veredicto", () => {
    const vm = hoyMovil(libre(), fmt, HOY);
    expect(vm.ritmo!.descripcion).toBe(
      "Ritmo del mes: llevás ₡300000 gastados al día 15 de 30, de ₡600000 presupuestados. Vas al ritmo del mes.",
    );
  });
});

describe("solo con el shell v2", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");

  it("con la bandera apagada, `/m` ni consulta ni monta la pantalla nueva", () => {
    const src = leer("src/app/(mobile)/m/(app)/page.tsx");
    // Qué se llama con cada bandera se ejecuta de verdad en `hoy-v2-cargas.test.ts`.
    expect(src).toMatch(
      /if \(!preview && mShellV2Enabled\(\)\) \{[^}]*getLibreParaGastar\(\)\.catch\(\(\) => null\)/,
    );
    expect(src.match(/getLibreParaGastar\(\)/g)).toHaveLength(1);
    // Hoy v2 sale solo si hubo «libre para gastar» que mostrar. Una cuenta sin datos ve el mismo
    // armazón v2 con los asistentes (`HoyArranqueV2`), y con datos, el panel con la cifra.
    expect(src).toMatch(
      /if \(libre && cuentaSinDatos\(libre\)\) \{\s*return \(\s*<div className="m-scroll">\s*<HoyArranqueV2/,
    );
    expect(src).toMatch(/if \(libre\) \{\s*return \(\s*<div className="m-scroll">\s*<HoyPanelV2/);
    expect(src.match(/<HoyPanelV2/g)).toHaveLength(1);
    expect(src.match(/<HoyArranqueV2/g)).toHaveLength(1);
  });

  it("Hoy para una cuenta sin datos: de servidor y solo con clases del mockup", () => {
    const src = leer("src/app/(mobile)/m/components/v2/hoy-arranque-v2.tsx");
    expect(src).not.toContain('"use client"');
    const clases = [...src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)]
      .flatMap((m) => (m[1] ?? m[2] ?? "").split(/\s+/))
      .filter((c) => c && !c.includes("$"));
    expect(clases.length).toBeGreaterThan(8);
    for (const c of clases) expect(c, `«${c}» no es una clase del mockup`).toMatch(/^mk-/);
  });

  it("la pantalla es de servidor y no trae una librería de gráficos al teléfono", () => {
    const src = leer("src/app/(mobile)/m/components/v2/hoy-panel-v2.tsx");
    expect(src).not.toContain('"use client"');
    expect(src).not.toMatch(/recharts|echarts|charts\/lazy/);
    // El dibujo lleva su descripción; lo decorativo va oculto.
    expect(src).toContain('role="img"');
    expect(src).toContain("aria-label={vm.ritmo.descripcion}");
  });

  it("sus estilos son los del mockup: ninguna clase propia, ninguna regla en `mobile.css`", () => {
    const src = leer("src/app/(mobile)/m/components/v2/hoy-panel-v2.tsx");
    const clases = [...src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)]
      .flatMap((m) => (m[1] ?? m[2] ?? "").split(/\s+/))
      .filter((c) => c && !c.includes("$"));
    expect(clases.length).toBeGreaterThan(20);
    for (const c of clases) expect(c, `«${c}» no es una clase del mockup`).toMatch(/^mk-/);
    expect(leer("src/app/(mobile)/m/mobile.css")).not.toContain("mk-");
    expect(leer("src/app/(mobile)/m/shell-v2-movil.css")).not.toContain("ms2-hoy");
  });
});
