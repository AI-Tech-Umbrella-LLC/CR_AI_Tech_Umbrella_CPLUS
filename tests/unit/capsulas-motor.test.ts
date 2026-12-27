/**
 * Cápsulas (H-09): el catálogo y el motor que decide cuál toca. Las reglas de atención son el
 * producto: una por día, nunca junto a otro aviso y sin repetir la que ya se abrió o se descartó.
 */
import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CAPSULAS, esCapsula, type Capsula, type CapsulaId } from "@/lib/capsulas/catalogo";
import {
  DIAS_SIN_RESPUESTA,
  elegirCapsula,
  hayCandidata,
  MINIMO_DE_MOVIMIENTOS,
  type ContextoDeCapsula,
  type HistoriaDeCapsulas,
} from "@/lib/capsulas/motor";

const plano = (s: string | null | undefined) => (s ?? "").replace(/[\u00a0\u202f]/g, " ");
const toca = (c: ContextoDeCapsula, hoy = "2026-12-15", historia: HistoriaDeCapsulas = []) =>
  elegirCapsula(c, historia, hoy);

const FONDO = { nombre: "Marchamo", aporteMensual: 25_000, moneda: "CRC" };
const fondos: ContextoDeCapsula = { lugar: "fondos", anuales: [FONDO], mesesCubiertos: "1,3" };
const deudas: ContextoDeCapsula = { lugar: "deudas", cara: { nombre: "Tarjeta", tasa: "38" } };
const ingresos: ContextoDeCapsula = {
  lugar: "ingresos",
  enCurso: true,
  recibido: 123_456_789,
  moneda: "CRC",
};

describe("el catálogo", () => {
  const todas = Object.entries(CAPSULAS) as [CapsulaId, Capsula][];

  it("son diez", () => expect(todas).toHaveLength(10));

  it.each(todas)("%s se lee en menos de un minuto y cabe en el teléfono", (_id, c) => {
    const palabras = c.cuerpo.split(/\s+/).length;
    expect(palabras).toBeGreaterThanOrEqual(60);
    expect(palabras).toBeLessThanOrEqual(90);
    expect(c.pregunta).toMatch(/^¿Por qué .+\?$/);
    // 27 letras a 13,5 px más la equis entran en los 280 px útiles de un teléfono de 320.
    expect(c.pregunta.length).toBeLessThanOrEqual(27);
  });

  it.each(todas)("%s no regaña, no promete y no decora", (_id, c) => {
    const texto = `${c.pregunta} ${c.cuerpo} ${c.accion.texto}`;
    expect(texto).not.toMatch(/[—·→!¡]|\p{Extended_Pictographic}/u);
    expect(texto).not.toMatch(/\b(tú|tienes|puedes|debes|debés|culpa|peligro|urgente|cuidado)\b/i);
    expect(texto).not.toMatch(/\b(S&P|Nasdaq|ETF|bitcoin|acciones de|te conviene comprar)\b/i);
  });

  it.each(todas)("%s lleva a una pantalla que existe", (_id, c) => {
    const ruta = c.accion.href.replace(/[?#].*$/, "").replace(/^\/m/, "");
    const base = "src/app/(mobile)/m";
    expect(
      existsSync(`${base}/(app)${ruta}/page.tsx`) || existsSync(`${base}${ruta}/page.tsx`),
    ).toBe(true);
  });

  it("solo reconoce las suyas", () => {
    expect(esCapsula("deuda_cara")).toBe(true);
    for (const x of ["toString", "otra", "", null, 3]) expect(esCapsula(x)).toBe(false);
  });
});

describe("cuándo toca cada una", () => {
  it("fondos: el primer fondo anual; después, el de emergencia", () => {
    const c = toca(fondos);
    expect(c?.id).toBe("primer_fondo_anual");
    expect(plano(c?.tuNumero)).toMatch(/^Aporte planeado para «Marchamo»: ₡\s?25[. ]000 por mes$/);
    const enDolares = { nombre: "Seguro", aporteMensual: 8.34, moneda: "USD" };
    expect(toca({ ...fondos, anuales: [enDolares] })?.tuNumero).toContain("8,34 por mes");
    expect(toca({ ...fondos, anuales: [FONDO, FONDO] })?.id).toBe("fondo_de_emergencia");
    expect(toca({ ...fondos, anuales: [] })?.tuNumero).toContain("de paz: 1,3");
    expect(toca({ ...fondos, anuales: [], mesesCubiertos: "0,0" })?.tuNumero).toBeNull();
    expect(toca({ ...fondos, anuales: [], mesesCubiertos: null })).toBeNull();
    expect(toca({ ...fondos, anuales: [{ ...FONDO, aporteMensual: 0 }] })).toMatchObject({
      id: "primer_fondo_anual",
      tuNumero: null,
    });
  });

  it("gastos: al terminar el mes, la del cierre, con una acción que no es la misma pantalla", () => {
    const c: ContextoDeCapsula = { lugar: "gastos", enCurso: true, gastado: 9_500, moneda: "CRC" };
    expect(toca(c, "2026-12-29")).toMatchObject({
      id: "cierre_de_mes",
      accion: { texto: "Administrar sobres", href: "/m/gastos?administrar=1" },
    });
    expect(toca({ ...c, gastado: 0 }, "2026-12-29")).toBeNull();
    expect(toca({ ...c, enCurso: false }, "2026-12-29")).toBeNull();
  });

  it("gastos: del 1 al 5, y solo en el mes en curso", () => {
    const c: ContextoDeCapsula = { lugar: "gastos", enCurso: true, gastado: 0, moneda: "CRC" };
    expect(toca(c, "2026-12-01")?.tuNumero).toBe("Hoy es día 1 y todavía no hay gastos este mes");
    expect(plano(toca({ ...c, gastado: 9_500 }, "2026-12-05")?.tuNumero)).toMatch(
      /^Hoy es día 5 y llevás ₡\s?9[. ]500 gastados$/,
    );
    expect(toca(c, "2026-12-06")).toBeNull();
    expect(toca({ ...c, enCurso: false }, "2026-12-01")).toBeNull();
  });

  it("progreso: del 28 al 5, sobre el mes que se cierra, y lleva a ese mes", () => {
    const c: ContextoDeCapsula = {
      lugar: "progreso",
      hayOtroAviso: false,
      meses: [
        { mes: "2026-12", texto: "Dic · cerró ₡175.000 a favor" },
        { mes: "2027-01", texto: "Ene · sin movimientos" },
      ],
    };
    const enero = toca(c, "2027-01-03");
    expect(enero).toMatchObject({
      id: "cierre_de_mes",
      tuNumero: "Diciembre: cerró ₡175.000 a favor",
      accion: { href: "/m/gastos?mes=2026-12" },
    });
    expect(toca(c, "2026-12-28")?.id).toBe("cierre_de_mes");
    expect(toca(c, "2026-12-15")).toBeNull();
    // Con «Cerrá tu mes» en la pantalla, se queda callada.
    expect(toca({ ...c, hayOtroAviso: true }, "2027-01-03")).toBeNull();
    // En contra, sin la cifra.
    const enContra = [{ mes: "2026-12", texto: "Dic · cerró ₡9.000 por encima" }];
    expect(toca({ ...c, meses: enContra }, "2027-01-03")?.tuNumero).toBeNull();
    // Un mes sin movimientos no tiene nada que mirar.
    expect(toca(c, "2027-01-30")).toBeNull();
  });

  it("deudas: solo con una que pase el umbral", () => {
    expect(toca(deudas)).toMatchObject({
      id: "deuda_cara",
      tuNumero: "Tu tasa más alta: 38 % anual, en «Tarjeta»",
    });
    expect(toca({ lugar: "deudas", cara: null })).toBeNull();
  });

  it("inversiones: con la primera posición", () => {
    const c: ContextoDeCapsula = {
      lugar: "inversiones",
      posiciones: 1,
      valor: 100,
      moneda: "USD",
    };
    expect(toca(c)?.id).toBe("primer_aporte");
    // Sin precio de hoy, el valor sería el costo: se calla.
    expect(toca({ ...c, valor: null })).toMatchObject({ id: "primer_aporte", tuNumero: null });
    expect(toca({ ...c, posiciones: 0 })).toBeNull();
    expect(toca({ ...c, posiciones: 2 })).toBeNull();
  });

  it("perfil, libertad e ingresos", () => {
    expect(toca({ lugar: "perfil", riesgo: "Moderado", arquetipo: "Arquitecto" })?.tuNumero).toBe(
      "Riesgo: Moderado. Arquetipo: Arquitecto",
    );
    expect(toca({ lugar: "libertad", anio: "2057" })?.tuNumero).toBe(
      "Proyección con tu aporte actual y un rendimiento supuesto: llegás a tu capital objetivo en 2057",
    );
    expect(toca({ lugar: "libertad", anio: null })).toBeNull();
    expect(plano(toca(ingresos)?.tuNumero)).toMatch(/₡\s?123[. ]456[. ]789$/);
    expect(toca({ ...ingresos, recibido: 0 })).toBeNull();
    expect(toca({ ...ingresos, enCurso: false })).toBeNull();
  });

  it("transacciones: con qué sumar, y nunca junto a otro aviso", () => {
    const c: ContextoDeCapsula = {
      lugar: "transacciones",
      enCurso: true,
      movimientos: MINIMO_DE_MOVIMIENTOS,
      hayOtroAviso: false,
    };
    expect(toca(c)?.id).toBe("gasto_chico");
    expect(toca({ ...c, movimientos: MINIMO_DE_MOVIMIENTOS - 1 })).toBeNull();
    expect(toca({ ...c, hayOtroAviso: true })).toBeNull();
    expect(hayCandidata({ ...c, hayOtroAviso: true }, "2026-12-15")).toBe(false);
  });
});

describe("las reglas de atención", () => {
  const vista = (capsula: string, dia: string) => ({ capsula, dia, que: "vista" as const });
  const respondida = (capsula: string, dia: string) => ({
    capsula,
    dia,
    que: "respondida" as const,
  });

  it("una sola por día: la que ya se vio hoy sigue en su lugar y ninguna otra aparece", () => {
    const historia = [vista("deuda_cara", "2026-12-15")];
    expect(toca(deudas, "2026-12-15", historia)?.id).toBe("deuda_cara");
    expect(toca(ingresos, "2026-12-15", historia)).toBeNull();
    expect(toca(ingresos, "2026-12-16", historia)?.id).toBe("repartir_ingreso");
  });

  it("la que se abrió o se descartó no vuelve, y ese día no la reemplaza otra", () => {
    const historia = [respondida("primer_fondo_anual", "2026-12-15")];
    expect(toca(fondos, "2026-12-15", historia)).toBeNull();
    expect(toca(fondos, "2026-12-16", historia)?.id).toBe("fondo_de_emergencia");
    expect(toca(fondos, "2027-12-16", historia)?.id).toBe("fondo_de_emergencia");
  });

  it("la que nadie toca se retira sola", () => {
    const dias = Array.from({ length: DIAS_SIN_RESPUESTA }, (_, i) =>
      vista("deuda_cara", `2026-12-0${i + 1}`),
    );
    expect(toca(deudas, "2026-12-03", dias)?.id).toBe("deuda_cara");
    expect(toca(deudas, "2026-12-04", dias)).toBeNull();
  });
});
