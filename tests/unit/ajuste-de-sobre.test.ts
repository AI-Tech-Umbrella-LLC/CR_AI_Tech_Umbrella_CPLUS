/**
 * Ajustar un sobre desde Flujo · Sobre (`lib/ajuste-de-sobre`): cambiarle el límite o mover plata
 * desde otro sobre con espacio, sin ir a la pantalla anterior. Lo que hay que demostrar: que solo
 * se ofrece mover desde sobres que pueden darlo, que lo sugerido cubre el exceso sin vaciar al
 * otro, que los dos límites nuevos son los correctos y que la ventana se respeta.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  CASILLAS_FUERA_DE_VENTANA,
  cargaDelLimite,
  donantesPara,
  excesoDe,
  montoDeLaHoja,
  montoSugerido,
  movidaEntreSobres,
  type AjusteDelSobre,
  type SobreAjustable,
} from "../../src/app/(mobile)/m/lib/ajuste-de-sobre";

const s = (
  id: string,
  presupuesto: number,
  gastado: number,
  moneda = "CRC",
  nombre = id,
): SobreAjustable => ({ id, nombre, presupuesto, gastado, moneda });
const fmt = (n: number) => `₡${n.toLocaleString("de-DE")}`;

// El ejemplo del mockup `Movimiento.dc.html`: Restaurantes pasado por ₡8.500, Ocio con ₡32.000.
const AJUSTE: AjusteDelSobre = {
  sobre: s("r", 70_000, 78_500, "CRC", "Restaurantes"),
  otros: [
    s("o", 71_500, 39_500, "CRC", "Ocio"),
    s("su", 186_000, 160_000, "CRC", "Supermercado"),
    s("t", 92_000, 95_000, "CRC", "Transporte"),
    s("v", 500, 0, "USD", "Viajes"),
    s("n", 0, 4_000, "CRC", "Sin límite"),
  ],
  periodo: { mes: 12, anio: 2026 },
};

describe("de qué sobres se puede mover", () => {
  it("misma moneda, con espacio libre, del que más tiene al que menos", () => {
    expect(donantesPara(AJUSTE.sobre, AJUSTE.otros).map((d) => [d.id, d.libre])).toEqual([
      ["o", 32_000],
      ["su", 26_000],
    ]);
  });

  it("el propio sobre nunca es donante", () => {
    expect(
      donantesPara(AJUSTE.sobre, [...AJUSTE.otros, AJUSTE.sobre]).map((d) => d.id),
    ).not.toContain("r");
  });
});

describe("lo que se sugiere mover", () => {
  it("cubre el exceso, sin pasar de lo libre del otro", () => {
    expect(excesoDe(AJUSTE.sobre)).toBe(8_500);
    expect(montoSugerido(AJUSTE.sobre, { libre: 32_000 })).toBe(8_500);
    expect(montoSugerido(AJUSTE.sobre, { libre: 5_000 })).toBe(5_000);
  });

  it("un sobre que no se pasó (o sin límite) no sugiere nada", () => {
    expect(montoSugerido(s("x", 10_000, 4_000), { libre: 32_000 })).toBeNull();
    expect(excesoDe(s("x", 0, 4_000))).toBe(0);
  });
});

describe("mover entre sobres", () => {
  it("baja primero el otro, sube después este, y sabe cómo deshacerlo", () => {
    const r = movidaEntreSobres(AJUSTE, "o", "8.500", false, fmt);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const base = { currency: "CRC", periodMonth: 12, periodYear: 2026 };
    expect(r.movida.pasos).toEqual([
      { ...base, categoryId: "o", name: "Ocio", amount: 63_000 },
      { ...base, categoryId: "r", name: "Restaurantes", amount: 78_500 },
    ]);
    expect(r.movida.deshacer).toEqual({
      ...base,
      categoryId: "o",
      name: "Ocio",
      amount: 71_500,
      confirmedOutsideWindow: true,
    });
    expect(r.movida.asiQuedan.objetivo.presupuesto).toBe(78_500);
    expect(r.movida.asiQuedan.donante.presupuesto).toBe(63_000);
  });

  it("con la confirmación fuera de la ventana, los dos pasos la llevan", () => {
    const r = movidaEntreSobres(AJUSTE, "o", "8500", true, fmt);
    expect(r.ok && r.movida.pasos.every((p) => p.confirmedOutsideWindow === true)).toBe(true);
  });

  it("no deja mover más de lo libre, cero, ni desde un sobre que no puede", () => {
    expect(movidaEntreSobres(AJUSTE, "o", "40.000", false, fmt)).toEqual({
      ok: false,
      error: "En Ocio quedan libres solo ₡32.000.",
    });
    expect(movidaEntreSobres(AJUSTE, "o", "0", false, fmt)).toEqual({
      ok: false,
      error: "Escribí cuánto mover.",
    });
    for (const id of ["t", "v", "n", "nada"])
      expect(movidaEntreSobres(AJUSTE, id, "100", false, fmt)).toEqual({
        ok: false,
        error: "Elegí de qué sobre mover.",
      });
  });
});

describe("cambiar el límite", () => {
  it("manda el límite nuevo en la moneda del sobre, para el mes del sobre", () => {
    expect(cargaDelLimite(AJUSTE, "80.000", false)).toEqual({
      ok: true,
      carga: {
        categoryId: "r",
        name: "Restaurantes",
        amount: 80_000,
        currency: "CRC",
        periodMonth: 12,
        periodYear: 2026,
      },
    });
    const confirmada = cargaDelLimite(AJUSTE, "0", true);
    expect(confirmada.ok && confirmada.carga).toMatchObject({
      amount: 0,
      confirmedOutsideWindow: true,
    });
  });

  it("no guarda lo ilegible ni el mismo límite", () => {
    expect(cargaDelLimite(AJUSTE, "abc", false)).toEqual({
      ok: false,
      error: "Escribí un monto válido.",
    });
    expect(cargaDelLimite(AJUSTE, "70.000", false)).toEqual({
      ok: false,
      error: "Es el mismo límite de ahora.",
    });
  });

  it("lee el monto con la regla de Costa Rica", () => {
    expect(montoDeLaHoja("1.500,50")).toBe(1500.5);
    expect(montoDeLaHoja("")).toBeNull();
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/ajustar-sobre-v2.tsx");
  const marco = leer("src/app/(mobile)/m/components/v2/flujo-sobre-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/gastos/sobre/[id]/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-sobre-datos.ts");

  it("guarda con la acción de siempre; la ventana la decide el servidor", () => {
    expect(hoja).toContain("setEnvelopeBudgetAction(paso)");
    expect(hoja).toContain("if (res.needsConfirmation) {");
    for (const casilla of CASILLAS_FUERA_DE_VENTANA) expect(casilla.length).toBeGreaterThan(20);
    expect(hoja).toContain("CASILLAS_FUERA_DE_VENTANA.map(");
    expect(hoja).toContain("disabled={pendiente || (fueraDeVentana !== null && !confirmado)}");
  });

  it("si el segundo paso falla, le devuelve al otro sobre lo que tenía", () => {
    expect(hoja).toMatch(/if \(!segundo\.ok\) \{[\s\S]*?await guardar\(deshacer\);/);
  });

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    expect(hoja).not.toMatch(/className="(?!mkv?-)/);
    expect(hoja).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });

  it("el botón del mockup abre la hoja; sin sobre de gasto, sigue el enlace de antes", () => {
    expect(marco).toContain("<AjustarSobreV2 ajuste={ajuste} pasado={vm.pasado} />");
    expect(marco).toContain('{vm.pasado ? "Balancear" : "Ajustar"}');
    expect(hoja).toContain('{pasado ? "Balancear" : "Ajustar"}');
    expect(pagina).toContain("ajuste={vm.ajuste}");
    // Los números del sobre son los del frasco, en la moneda propia de cada sobre.
    expect(datos).toContain("presupuesto: s.nativeBudget");
    expect(datos).toContain("gastado: s.nativeSpent");
  });
});
