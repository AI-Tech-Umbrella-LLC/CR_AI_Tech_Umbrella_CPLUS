/**
 * Planes · Fondos de `/m` v2 (`lib/planes-fondos-v2`). Lo que hay que demostrar: que con los tres
 * fondos del mockup la pantalla dice lo que el mockup dice, que los meses cubiertos salen de lo
 * que hay entre lo que se gasta, y que un frasco avisa que vence solo cuando le falta y está cerca.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  DIAS_DE_AVISO,
  diasHasta,
  MESES_A_LA_VISTA,
  planesFondosV2,
} from "../../src/app/(mobile)/m/lib/planes-fondos-v2";
import { vistasDe } from "../../src/app/(mobile)/m/components/v2/vistas-v2";
import { itemsDeBarraMovil } from "../../src/app/(mobile)/m/lib/barra-inferior-movil";
import { nucleoDeRutaSoloV2, RUTA_SOLO_V2 } from "../../src/app/(mobile)/m/lib/rutas-solo-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmtMeses = (n: number) => n.toFixed(1).replace(".", ",");
const HOY = "2026-12-18";

type Entrada = Parameters<typeof planesFondosV2>[0];
const MARCHAMO = {
  id: "marchamo",
  nombre: "Marchamo",
  actual: 95_000,
  objetivo: 220_000,
  vence: "2026-12-31",
};
const MANTENIMIENTO = {
  id: "mant",
  nombre: "Mantenimiento del carro",
  actual: 180_000,
  objetivo: 300_000,
  vence: "2027-02-15",
};
/** Los tres fondos del mockup. */
const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  hoyISO: HOY,
  gastoMensual: 600_000,
  emergencia: { actual: 2_340_000, objetivo: 3_600_000, registrado: true },
  paz: { actual: 0, objetivo: 0, registrado: false },
  frascos: [MARCHAMO, MANTENIMIENTO],
  ...o,
});
const armar = (o: Partial<Entrada> = {}) => planesFondosV2(entrada(o), fmt, fmtMeses);

describe("planesFondosV2 · los tres fondos del mockup", () => {
  const vm = armar();

  it("la cabecera cuenta los fondos y lo que hay en ellos", () => {
    expect(vm.ojo).toBe("3 fondos · ₡2.615.000");
    expect(armar({ frascos: [] }).ojo).toBe("1 fondo · ₡2.340.000");
  });

  it("cubre 3,9 meses; el objetivo son 6 y falta la diferencia", () => {
    expect(vm.cubre).toBe("3,9");
    // Y el mismo número, sin formato, para la pantalla de Protección.
    expect(vm.cubreMeses).toBeCloseTo(3.9, 5);
    expect(vm.veredicto).toEqual({ texto: "Objetivo: 6 meses · faltan ₡1.260.000", tono: "info" });
  });

  it("una celda por mes del objetivo: tres completas, la cuarta al 90 % y dos vacías", () => {
    expect(vm.meses).toEqual({
      nota: "₡600.000 por mes",
      celdas: [100, 100, 100, 90, 0, 0],
      descripcion: "3 meses completos, el siguiente al 90 por ciento, 2 sin cubrir",
    });
  });

  it("cada fondo dice su avance; el que vence pronto y no llegó avisa", () => {
    expect(vm.fondos).toEqual([
      {
        id: "emergencia",
        nombre: "Fondo de emergencia",
        monto: "₡2.340.000",
        avance: 65,
        color: null,
        detalle: "65 % de ₡3.600.000",
        cuando: "Sin fecha límite",
        urgente: false,
      },
      {
        id: "marchamo",
        nombre: "Marchamo",
        monto: "₡95.000",
        avance: 43,
        color: "var(--c3)",
        detalle: "Faltan ₡125.000 de ₡220.000",
        cuando: "Vence en 13 días",
        urgente: true,
      },
      {
        id: "mant",
        nombre: "Mantenimiento del carro",
        monto: "₡180.000",
        avance: 60,
        color: "var(--c2)",
        detalle: "60 % de ₡300.000",
        cuando: "Próximo uso: feb 2027",
        urgente: false,
      },
    ]);
  });

  it("el «?» dice de dónde sale la cuenta, con sus dos números", () => {
    expect(vm.comoSeCalcula).toBe(
      "Lo que hay en tus fondos de emergencia y de paz (₡2.340.000) entre lo que gastás en lo esencial en un mes (₡600.000). El objetivo es el de los dos fondos sumados.",
    );
  });
});

describe("planesFondosV2 · los fondos de defensa", () => {
  it("emergencia y paz suman para los meses cubiertos y para el objetivo", () => {
    const vm = armar({
      emergencia: { actual: 600_000, objetivo: 600_000, registrado: true },
      paz: { actual: 900_000, objetivo: 1_800_000, registrado: true },
      frascos: [],
    });
    expect(vm.cubre).toBe("2,5");
    expect(vm.veredicto.texto).toBe("Objetivo: 4 meses · faltan ₡900.000");
    expect(vm.meses!.celdas).toEqual([100, 100, 50, 0]);
    expect(vm.fondos.map((f) => [f.nombre, f.detalle])).toEqual([
      ["Fondo de emergencia", "100 % de ₡600.000"],
      ["Fondo de paz", "50 % de ₡1.800.000"],
    ]);
    expect(vm.ojo).toBe("2 fondos · ₡1.500.000");
  });

  it("un objetivo que no es de meses enteros se dice con su decimal, y lleva su celda", () => {
    const vm = armar({ emergencia: { actual: 0, objetivo: 2_100_000, registrado: true } });
    expect(vm.veredicto.texto).toBe("Objetivo: 3,5 meses · faltan ₡2.100.000");
    expect(vm.meses).toMatchObject({ celdas: [0, 0, 0, 0], descripcion: "4 sin cubrir" });
    expect(
      armar({ emergencia: { actual: 0, objetivo: 600_000, registrado: true } }).veredicto.texto,
    ).toBe("Objetivo: 1 mes · faltan ₡600.000");
  });

  it("con el objetivo cumplido lo celebra, y las celdas no pasan de llenas", () => {
    const vm = armar({ emergencia: { actual: 4_000_000, objetivo: 3_600_000, registrado: true } });
    expect(vm.veredicto).toEqual({ texto: "Objetivo cumplido: 6 meses", tono: "pos" });
    expect(vm.meses).toMatchObject({
      celdas: [100, 100, 100, 100, 100, 100],
      descripcion: "6 meses completos",
    });
    expect(vm.fondos[0]).toMatchObject({ avance: 100, detalle: "100 % de ₡3.600.000" });
    expect(
      armar({ emergencia: { actual: 600_000, objetivo: 600_000, registrado: true } }).meses!
        .descripcion,
    ).toBe("1 mes completo");
  });

  it("un objetivo de muchos meses no dibuja más celdas que el tope", () => {
    const vm = armar({ emergencia: { actual: 0, objetivo: 600_000 * 40, registrado: true } });
    expect(vm.meses!.celdas).toHaveLength(MESES_A_LA_VISTA);
  });

  it("sin saber el gasto esencial no hay meses que contar, y se dice", () => {
    const vm = armar({ gastoMensual: 0 });
    expect(vm).toMatchObject({ cubre: null, cubreMeses: null, meses: null });
    expect(vm.veredicto).toEqual({
      texto: "Falta saber cuánto gastás en lo esencial",
      tono: "neutro",
    });
    expect(vm.comoSeCalcula).toContain("Todavía no hay gastos esenciales");
    // Los fondos igual se listan.
    expect(vm.fondos).toHaveLength(3);
  });

  it("un fondo que no existe y está vacío no se lista; uno sin objetivo lo dice", () => {
    const sinPaz = armar({ frascos: [] });
    expect(sinPaz.fondos.map((f) => f.id)).toEqual(["emergencia"]);
    const soloPlata = armar({
      emergencia: { actual: 0, objetivo: 0, registrado: false },
      paz: { actual: 50_000, objetivo: 0, registrado: false },
      frascos: [],
    });
    expect(soloPlata.fondos).toMatchObject([{ id: "paz", avance: 0, detalle: "Sin objetivo" }]);
    expect(soloPlata.veredicto.texto).toBe("Todavía no hay un objetivo");
    expect(soloPlata.meses).toBeNull();
  });

  it("sin ningún fondo lo dice", () => {
    const vm = armar({
      emergencia: { actual: 0, objetivo: 3_600_000, registrado: false },
      frascos: [],
    });
    expect(vm).toMatchObject({ ojo: "Sin fondos", fondos: [] });
    expect(vm.vacio?.titulo).toBe("Todavía no hay fondos");
    expect(armar().vacio).toBeNull();
  });
});

describe("planesFondosV2 · los frascos que se reinician", () => {
  const cuando = (o: Partial<Omit<typeof MARCHAMO, "vence"> & { vence: string | null }>) => {
    const f = armar({ frascos: [{ ...MARCHAMO, ...o }] }).fondos[1]!;
    return [f.detalle, f.cuando, f.urgente];
  };

  it("avisa hasta treinta días antes, y solo si todavía le falta", () => {
    expect(DIAS_DE_AVISO).toBe(30);
    expect(cuando({ vence: "2027-01-17" })).toEqual([
      "Faltan ₡125.000 de ₡220.000",
      "Vence en 30 días",
      true,
    ]);
    expect(cuando({ vence: "2027-01-18" })).toEqual([
      "43 % de ₡220.000",
      "Próximo uso: ene 2027",
      false,
    ]);
    // Ya juntó lo que necesita: no hay nada que avisar.
    expect(cuando({ actual: 220_000 })).toEqual([
      "100 % de ₡220.000",
      "Próximo uso: dic 2026",
      false,
    ]);
  });

  it("mañana es «1 día»; hoy o ya pasado, «Vence hoy»", () => {
    expect(cuando({ vence: "2026-12-19" })[1]).toBe("Vence en 1 día");
    expect(cuando({ vence: "2026-12-18" })[1]).toBe("Vence hoy");
    expect(cuando({ vence: "2026-12-10" })[1]).toBe("Vence hoy");
  });

  it("sin fecha no hay cuándo; sin objetivo no hay avance", () => {
    expect(cuando({ vence: null })).toEqual(["43 % de ₡220.000", "Sin fecha límite", false]);
    expect(cuando({ objetivo: 0 })).toEqual(["Sin objetivo", "Próximo uso: dic 2026", false]);
  });

  it("los colores siguen la paleta y vuelven a empezar; un saldo negativo no resta", () => {
    const seis = Array.from({ length: 6 }, (_, i) => ({ ...MANTENIMIENTO, id: `f${i}` }));
    expect(
      armar({ frascos: seis })
        .fondos.slice(1)
        .map((f) => f.color),
    ).toEqual(["var(--c3)", "var(--c2)", "var(--c4)", "var(--c6)", "var(--c5)", "var(--c3)"]);
    const negativo = armar({ frascos: [{ ...MARCHAMO, actual: -5_000 }] });
    expect(negativo.ojo).toBe("2 fondos · ₡2.340.000");
    expect(negativo.fondos[1]).toMatchObject({ monto: "₡0", avance: 0 });
  });

  it("diasHasta cuenta días de calendario y cruza el año", () => {
    expect(diasHasta("2026-12-18", "2026-12-31")).toBe(13);
    expect(diasHasta("2026-12-31", "2027-01-01")).toBe(1);
    expect(diasHasta("2026-12-18", "2026-12-10")).toBe(-8);
  });
});

describe("la pantalla y su cableado", () => {
  const existe = (ruta: string) => {
    try {
      return readFileSync(ruta, "utf8");
    } catch {
      return "";
    }
  };
  const componente = existe("src/app/(mobile)/m/components/v2/planes-fondos-v2.tsx");
  const pagina = existe("src/app/(mobile)/m/(app)/fondos/page.tsx");
  const datos = existe("src/app/(mobile)/m/lib/planes-fondos-datos.ts");
  const metas = existe("src/app/(mobile)/m/lib/planes-metas-datos.ts");
  const nav = existe("src/lib/constants/nav-v2.ts");

  it("toda clase es del mockup portado (`mk-`), y la pantalla es de servidor", () => {
    expect(componente).not.toBe("");
    expect(componente).not.toMatch(/className="(?!mk-)/);
    expect(componente).not.toContain('"use client"');
  });

  it("los textos y las medidas fijas del mockup están, tal cual", () => {
    for (const texto of ["Tu fondo de emergencia cubre", "Meses de gastos cubiertos", "meses"])
      expect(componente).toContain(texto);
    expect(componente).toContain("height: 36");
    expect(componente).toContain("borderRadius: 10");
    expect(componente).toContain("gap: 6");
  });

  it("sin el shell v2 la ruta lleva a donde estaban los fondos; con él, es la vista de Planes", () => {
    expect(pagina).toContain('if (!mShellV2Enabled()) redirect("/m/proteccion#fondos");');
    // El modelo de navegación no cambia (la navegación anterior sigue llevando a Protección):
    // la pantalla propia se anota aparte, solo para el shell v2.
    expect(nav).toMatch(/id: "fondos",[\s\S]{0,400}hrefM: "\/m\/proteccion#fondos",/);
    expect(RUTA_SOLO_V2).toEqual({ "planes:fondos": "/m/fondos" });
    expect(vistasDe("planes", "fondos")).toEqual([
      { href: "/m/metas", etiqueta: "Metas", activa: false },
      { href: "/m/deudas", etiqueta: "Deudas", activa: false },
      { href: "/m/fondos", etiqueta: "Fondos", activa: true },
    ]);
    expect(nucleoDeRutaSoloV2("/m/fondos")).toBe("planes");
    expect(nucleoDeRutaSoloV2("/m/proteccion")).toBeNull();
    // La barra de abajo marca Planes en la pantalla de Fondos.
    expect(itemsDeBarraMovil("/m/fondos").find((i) => i.activo)?.id).toBe("planes");
    expect(itemsDeBarraMovil("/m/proteccion").find((i) => i.activo)?.id).toBe("patrimonio");
  });

  it("un fondo no sale dos veces: Metas deja afuera lo que es de Fondos", () => {
    expect(metas).toContain("esUnFondo(");
    expect(datos).toContain("esUnFondo(");
  });

  it("los datos se componen de lo que ya calcula la app; nada se dimensiona de nuevo", () => {
    for (const servicio of ["getDefenseFundsReport()", "getControlSummary()"])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
