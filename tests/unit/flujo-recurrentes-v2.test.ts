/**
 * Flujo · Recurrentes de `/m` v2 (`lib/flujo-recurrentes-v2`). Lo que hay que demostrar: que el
 * titular dice lo que falta con las palabras del mockup, que cada punto cae en su día y mide según
 * su monto, que un pago sin día conocido no lleva ni punto ni fecha, y que «Lo que falta» sale en
 * el orden en que se va a pagar.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  cuantoFalta,
  flujoRecurrentesV2,
  PAGOS_A_LA_VISTA,
  PUNTO,
} from "../../src/app/(mobile)/m/lib/flujo-recurrentes-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;

type Entrada = Parameters<typeof flujoRecurrentesV2>[0];
type Compromiso = Entrada["compromisos"][number];

const pagado = (id: string, monto: number): Compromiso => ({
  id,
  nombre: id,
  monto,
  pendiente: 0,
  estado: "pagado",
});
const falta = (id: string, nombre: string, monto: number, pendiente = monto): Compromiso => ({
  id,
  nombre,
  monto,
  pendiente,
  estado: pendiente < monto ? "parcial" : "pendiente",
});

/** Los nueve pagos del mockup: cinco hechos entre el 1 y el 10, cuatro pendientes del 20 al 28. */
const DEL_MOCKUP: Compromiso[] = [
  falta("debt:carro", "Préstamo del carro", 185_000),
  falta("goal:metas", "Aporte a metas", 150_000),
  falta("sobre:seguro", "Seguro del carro", 48_000),
  falta("sobre:internet", "Internet y móvil", 42_000),
  pagado("debt:casa", 420_000),
  pagado("sobre:luz", 90_000),
  pagado("sobre:agua", 50_000),
  pagado("sobre:musica", 15_000),
  pagado("sobre:nube", 12_000),
];
const FECHAS = new Map(
  Object.entries({
    "debt:carro": 22,
    "goal:metas": 25,
    "sobre:seguro": 28,
    "sobre:internet": 20,
    "debt:casa": 2,
  }).map(([id, dia]) => [id, { dia }]),
);
const PAGADO_EL = {
  "debt:casa": 1,
  "sobre:musica": 3,
  "sobre:luz": 5,
  "sobre:nube": 8,
  "sobre:agua": 10,
};

const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  // Diciembre de 2025: el 20 cae sábado, como en el mockup.
  mes: "2025-12",
  enCurso: true,
  hoy: 18,
  diasDelMes: 31,
  compromisos: DEL_MOCKUP,
  fechas: FECHAS,
  pagadoEl: PAGADO_EL,
  ...o,
});
const armar = (o: Partial<Entrada> = {}) => flujoRecurrentesV2(entrada(o), fmt);

describe("flujoRecurrentesV2 · el titular", () => {
  it("dice lo comprometido, cuántos pagos son y lo que falta, con las palabras del mockup", () => {
    const vm = armar();
    expect(vm.ojo).toBe("Día 18 de 31");
    expect(vm.etiqueta).toBe("Comprometido cada mes · 9 pagos");
    expect(vm.total).toBe(1_012_000);
    expect(vm.veredicto).toEqual({
      texto: "Faltan 4 pagos: ₡425.000 antes del 31",
      tono: "info",
      icono: "calendario",
    });
  });

  it("con un solo pago y uno solo pendiente, en singular; el final es el último día del mes", () => {
    const vm = armar({
      mes: "2026-02",
      diasDelMes: 28,
      compromisos: [falta("debt:a", "Cuota", 30_000)],
    });
    expect(vm.etiqueta).toBe("Comprometido cada mes · 1 pago");
    expect(vm.veredicto.texto).toBe("Falta 1 pago: ₡30.000 antes del 28");
  });

  it("de un pago a medias falta lo que falta, no el total", () => {
    const vm = armar({ compromisos: [falta("debt:a", "Cuota", 100_000, 40_000)] });
    expect(vm.veredicto.texto).toBe("Falta 1 pago: ₡40.000 antes del 31");
    expect(vm.falta?.filas[0]?.monto).toBe("₡40.000");
  });

  it("con todo pagado lo celebra, y no hay nada que falte", () => {
    const vm = armar({ compromisos: DEL_MOCKUP.filter((c) => c.estado === "pagado") });
    expect(vm.veredicto).toEqual({ texto: "Todo pagado este mes", tono: "pos", icono: "listo" });
    expect(vm.falta).toBeNull();
  });

  it("un mes cerrado no promete: dice qué quedó sin registrar, o que se pagó todo", () => {
    const vm = armar({ enCurso: false, hoy: 31 });
    expect(vm.ojo).toBe("Mes cerrado");
    expect(vm.etiqueta).toBe("Comprometido ese mes · 9 pagos");
    expect(vm.veredicto).toEqual({
      texto: "Quedaron 4 pagos sin registrar: ₡425.000",
      tono: "aviso",
      icono: "calendario",
    });
    expect(vm.falta?.titulo).toBe("Lo que quedó sin registrar");
    expect(
      armar({ enCurso: false, compromisos: [falta("debt:a", "Cuota", 9_000)] }).veredicto.texto,
    ).toBe("Quedó 1 pago sin registrar: ₡9.000");
    expect(armar({ enCurso: false, compromisos: [pagado("debt:a", 9_000)] }).veredicto.texto).toBe(
      "Todo pagado ese mes",
    );
  });

  it("sin compromisos lo dice, sin gráfico ni lista", () => {
    const vm = armar({ compromisos: [] });
    expect(vm).toMatchObject({
      etiqueta: "Comprometido cada mes · 0 pagos",
      total: 0,
      vistazo: null,
      falta: null,
    });
    expect(vm.veredicto).toMatchObject({ texto: "Sin pagos recurrentes", tono: "neutro" });
    expect(vm.vacio?.titulo).toBe("Todavía no hay pagos recurrentes");
    expect(armar({ compromisos: [], enCurso: false }).vacio?.titulo).toBe(
      "Ese mes no tuvo pagos recurrentes",
    );
    expect(armar().vacio).toBeNull();
  });
});

describe("flujoRecurrentesV2 · el mes de un vistazo", () => {
  const v = armar().vistazo!;
  const punto = (id: string) => v.puntos.find((p) => p.id === id)!;

  it("cada punto cae en su día: el 1 a la izquierda, el 31 a la derecha, como en el mockup", () => {
    // Los porcentajes del mockup: día 1 → 0, 3 → 6,7, 5 → 13,3, 8 → 23,3, 10 → 30…
    expect(
      ["debt:casa", "sobre:musica", "sobre:luz", "sobre:nube", "sobre:agua"].map(
        (id) => punto(id).izquierda,
      ),
    ).toEqual([0, 6.7, 13.3, 23.3, 30]);
    // …y 20 → 63,3, 22 → 70, 25 → 80, 28 → 90.
    expect(
      ["sobre:internet", "debt:carro", "goal:metas", "sobre:seguro"].map(
        (id) => punto(id).izquierda,
      ),
    ).toEqual([63.3, 70, 80, 90]);
    expect(v.hoy).toBe(56.7);
  });

  it("lo pagado va donde se pagó, aunque suela caer otro día; lo que falta, donde suele caer", () => {
    // La casa suele caer el 2 y este mes se pagó el 1.
    expect(punto("debt:casa")).toMatchObject({ izquierda: 0, pagado: true });
    expect(punto("debt:carro").pagado).toBe(false);
    // Un pago a medias todavía falta: va hueco, en el día en que suele caer.
    const medias = armar({
      compromisos: [falta("debt:carro", "Carro", 185_000, 85_000)],
      pagadoEl: { "debt:carro": 4 },
    }).vistazo!.puntos[0]!;
    expect(medias).toMatchObject({ izquierda: 70, pagado: false });
  });

  it("lo pagado sin día registrado usa el día en que suele caer", () => {
    const p = armar({ compromisos: [pagado("debt:casa", 420_000)], pagadoEl: {} }).vistazo!;
    expect(p.puntos[0]).toMatchObject({ izquierda: 3.3, pagado: true });
  });

  it("el punto mide según el monto: el mayor, 22 px, y los del mockup a 1 px de lo dibujado", () => {
    expect(punto("debt:casa").tamano).toBe(PUNTO.maximo);
    // El mockup dibuja 17, 15, 10 y 10 px para ₡185.000, ₡150.000, ₡42.000 y ₡48.000.
    expect(punto("debt:carro").tamano).toBe(16);
    expect(punto("goal:metas").tamano).toBe(15);
    expect(punto("sobre:internet").tamano).toBe(11);
    expect(punto("sobre:seguro").tamano).toBe(11);
    expect(punto("sobre:nube").tamano).toBe(9);
    for (const p of v.puntos) {
      expect(p.tamano).toBeGreaterThanOrEqual(PUNTO.minimo);
      expect(p.tamano).toBeLessThanOrEqual(PUNTO.maximo);
    }
  });

  it("el dibujo se dice con palabras, y el eje marca hoy", () => {
    expect(v.descripcion).toBe(
      "5 pagos hechos entre el 1 y el 10; 4 pendientes entre el 20 y el 28",
    );
    expect(v.eje).toEqual([
      { texto: "1", hoy: false },
      { texto: "10", hoy: false },
      { texto: "18 · hoy", hoy: true },
      { texto: "25", hoy: false },
      { texto: "31", hoy: false },
    ]);
  });

  it("un pago sin día conocido no lleva punto, y el dibujo lo dice", () => {
    const vm = armar({
      compromisos: [
        pagado("debt:casa", 420_000),
        falta("sobre:internet", "Internet", 42_000),
        falta("linea:x", "Gimnasio", 20_000),
      ],
    });
    expect(vm.vistazo!.puntos.map((p) => p.id)).toEqual(["debt:casa", "sobre:internet"]);
    expect(vm.vistazo!.descripcion).toBe(
      "1 pago hecho el 1; 1 pendiente el 20; 1 sin día conocido",
    );
    // Si ninguno tiene día, no hay gráfico: no se dibuja una línea vacía.
    expect(armar({ compromisos: [falta("linea:x", "Gimnasio", 20_000)] }).vistazo).toBeNull();
  });

  it("un día fuera del mes se recorta al mes; un mes cerrado no marca hoy", () => {
    const corto = armar({
      mes: "2026-02",
      diasDelMes: 28,
      hoy: 10,
      compromisos: [falta("debt:a", "Cuota", 10_000)],
      fechas: new Map([["debt:a", { dia: 31 }]]),
    }).vistazo!;
    expect(corto.puntos[0]!.izquierda).toBe(100);
    const cerrado = armar({ enCurso: false, hoy: 31 }).vistazo!;
    expect(cerrado.hoy).toBeNull();
    expect(cerrado.eje.map((d) => d.texto)).toEqual(["1", "10", "25", "31"]);
    expect(cerrado.eje.some((d) => d.hoy)).toBe(false);
  });
});

describe("flujoRecurrentesV2 · lo que falta", () => {
  it("sale en el orden en que se va a pagar, con el día y cuánto falta para ese día", () => {
    const { falta: f } = armar();
    expect(f!.titulo).toBe("Lo que falta");
    expect(f!.filas).toEqual([
      {
        id: "sobre:internet",
        nombre: "Internet y móvil",
        cuando: "Sáb 20 · en 2 días",
        monto: "₡42.000",
      },
      {
        id: "debt:carro",
        nombre: "Préstamo del carro",
        cuando: "Lun 22 · en 4 días",
        monto: "₡185.000",
      },
      {
        id: "goal:metas",
        nombre: "Aporte a metas",
        cuando: "Jue 25 · en 7 días",
        monto: "₡150.000",
      },
      {
        id: "sobre:seguro",
        nombre: "Seguro del carro",
        cuando: "Dom 28 · en 10 días",
        monto: "₡48.000",
      },
    ]);
    expect(f!.filas.length).toBeGreaterThan(PAGOS_A_LA_VISTA);
  });

  it("lo que no tiene día va al final, de mayor a menor, y dice «Este mes»", () => {
    const filas = armar({
      compromisos: [
        falta("linea:a", "Gimnasio", 20_000),
        falta("linea:b", "Colegio", 160_000),
        falta("sobre:internet", "Internet", 42_000),
      ],
    }).falta!.filas;
    expect(filas.map((f) => [f.nombre, f.cuando])).toEqual([
      ["Internet", "Sáb 20 · en 2 días"],
      ["Colegio", "Este mes"],
      ["Gimnasio", "Este mes"],
    ]);
  });

  it("lo que ya debió pagarse dice hace cuánto; hoy y mañana se dicen así", () => {
    const cuando = (dia: number) =>
      armar({
        compromisos: [falta("debt:a", "Cuota", 10_000)],
        fechas: new Map([["debt:a", { dia }]]),
      }).falta!.filas[0]!.cuando;
    expect(cuando(10)).toBe("Mié 10 · hace 8 días");
    expect(cuando(17)).toBe("Mié 17 · ayer");
    expect(cuando(18)).toBe("Jue 18 · hoy");
    expect(cuando(19)).toBe("Vie 19 · mañana");
  });

  it("en un mes cerrado la fecha va sola, sin «en N días»", () => {
    const filas = armar({ enCurso: false, hoy: 31 }).falta!.filas;
    expect(filas[0]!.cuando).toBe("Sáb 20");
    expect(
      armar({ enCurso: false, compromisos: [falta("linea:a", "Gimnasio", 1)] }).falta!.filas[0]!
        .cuando,
    ).toBe("Ese mes");
  });

  it("cuantoFalta", () => {
    expect([0, 1, -1, 2, -2].map((d) => cuantoFalta(18 + d, 18))).toEqual([
      "hoy",
      "mañana",
      "ayer",
      "en 2 días",
      "hace 2 días",
    ]);
  });
});

describe("la pantalla y su cableado", () => {
  const componente = leer("src/app/(mobile)/m/components/v2/flujo-recurrentes-v2.tsx");
  const verLos = leer("src/app/(mobile)/m/components/v2/ver-los-pagos-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/recurrentes/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-recurrentes-datos.ts");
  const nav = leer("src/lib/constants/nav-v2.ts");

  it("toda clase es del mockup portado (`mk-`), y la pantalla es de servidor", () => {
    for (const fuente of [componente, verLos]) expect(fuente).not.toMatch(/className="(?!mk-)/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of ["El mes de un vistazo", "Pagado", "Falta"])
      expect(componente).toContain(texto);
    expect(verLos).toContain("Ver los {filas.length}");
  });

  it("la línea del mes usa las medidas del mockup", () => {
    expect(componente).toContain('style={{ position: "relative", height: 30, margin: "0 12px" }}');
    expect(componente).toContain("top: 15,");
    expect(componente).toContain("margin: -p.tamano / 2,");
    expect(componente).toContain('boxShadow: "inset 0 0 0 2px var(--c2)"');
  });

  it("sin el shell v2 la ruta no existe: vuelve al resumen; con él, primero materializa el mes", () => {
    expect(pagina).toContain('if (!mShellV2Enabled()) redirect("/m/mi-base-financiera");');
    const primero = pagina.indexOf("await materializarMes()");
    expect(primero).toBeGreaterThan(0);
    expect(primero).toBeLessThan(pagina.indexOf("getFlujoRecurrentesV2("));
  });

  it("la vista existe solo en el shell v2: tiene ruta de teléfono y sigue «nueva»", () => {
    expect(nav).toMatch(
      /id: "recurrentes",\s*name: "Recurrentes",\s*href: null,[\s\S]{0,220}hrefM: "\/m\/recurrentes",\s*status: "nueva",/,
    );
  });

  it("los datos se componen de lo que ya calcula la app; nada se decide de nuevo", () => {
    for (const servicio of ["getRecurrentesDelMes(", "fechasDeCompromisos(", "diasDePagoDeDeudas("])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    // Rutas directas: un barrel con gráficos le sumaría peso al teléfono.
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
