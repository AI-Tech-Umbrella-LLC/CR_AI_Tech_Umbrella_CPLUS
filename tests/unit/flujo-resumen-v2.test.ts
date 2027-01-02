/**
 * Flujo · Resumen de `/m` v2 (`lib/flujo-resumen-v2`). Lo que hay que demostrar: que el balance
 * es un hecho (entró − salió), que el selector de mes no deja ir a donde no hay nada, que un mes
 * cerrado no habla de «hoy», y que los compromisos salen en orden de fecha sin inventar ninguna.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { vistasDe } from "../../src/app/(mobile)/m/components/v2/vistas-v2";
import {
  COMPROMISOS_A_LA_VISTA,
  diasDePagoDeDeudas,
  flujoResumenV2,
  mesPedido,
  selectorDeMes,
} from "../../src/app/(mobile)/m/lib/flujo-resumen-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const RUTA = "/m/mi-base-financiera";

type Entrada = Parameters<typeof flujoResumenV2>[0];
const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  mes: "2026-12",
  enCurso: true,
  ingresoReal: 1_480_000,
  ingresoEsperado: 1_850_000,
  gasto: 920_000,
  presupuestoGasto: 1_105_000,
  hoy: 18,
  diasDelMes: 31,
  historia: [
    { mes: "2026-07", entra: 1_850_000, sale: 1_470_000 },
    { mes: "2026-08", entra: 1_930_000, sale: 1_390_000 },
    { mes: "2026-09", entra: 1_850_000, sale: 1_560_000 },
    { mes: "2026-10", entra: 1_890_000, sale: 1_450_000 },
    { mes: "2026-11", entra: 1_850_000, sale: 1_910_000 },
  ],
  compromisos: [
    { id: "sobre:internet", nombre: "Internet y móvil", pendiente: 42_000 },
    { id: "debt:carro", nombre: "Préstamo del carro", pendiente: 185_000 },
    { id: "goal:viaje", nombre: "Viaje a Europa", pendiente: 150_000 },
    { id: "policy:seguro", nombre: "Seguro del carro", pendiente: 48_000 },
  ],
  fechas: new Map([
    ["sobre:internet", { fecha: "2026-12-20" }],
    ["debt:carro", { fecha: "2026-12-22" }],
    ["goal:viaje", { fecha: "2026-12-28" }],
  ]),
  ...o,
});
const pantalla = (o: Partial<Entrada> = {}) => flujoResumenV2(entrada(o), fmt);

describe("el balance del mes", () => {
  it("el del mockup: entró más de lo que salió", () => {
    const vm = pantalla();
    expect(vm.ojo).toBe("Día 18 de 31");
    expect(vm.etiqueta).toBe("Balance del mes a hoy");
    expect(vm.balance).toBe(560_000);
    expect(vm.veredicto).toEqual({ texto: "Entró más de lo que salió", tono: "pos" });
  });

  it("es entró − salió, no una promesa: puede ser negativo o cero", () => {
    const menos = pantalla({ gasto: 1_600_000 });
    expect(menos.balance).toBe(-120_000);
    expect(menos.veredicto).toEqual({ texto: "Salió más de lo que entró", tono: "neg" });
    const igual = pantalla({ gasto: 1_480_000 });
    expect(igual.balance).toBe(0);
    expect(igual.veredicto).toEqual({ texto: "Entró lo mismo que salió", tono: "neutro" });
  });

  it("sin movimientos no dice «entró lo mismo que salió»", () => {
    const vm = pantalla({ ingresoReal: 0, gasto: 0 });
    expect(vm.veredicto).toEqual({ texto: "Todavía no hay movimientos este mes", tono: "neutro" });
  });
});

describe("cuánto va de lo esperado", () => {
  it("ingresos y gastos, con su barra y la marca de hoy", () => {
    const vm = pantalla();
    expect(vm.ingresos).toEqual({
      real: "₡1.480.000",
      de: "₡1.850.000",
      barra: 80,
      desvio: { texto: "−20 %", tono: "mk-neg" },
    });
    expect(vm.gastos).toEqual({
      real: "₡920.000",
      de: "₡1.105.000",
      barra: 83,
      marcaHoy: 58,
      desvio: { texto: "−17 %", tono: "mk-pos" },
    });
  });

  it("el desvío del plan: ingresar de menos es malo, gastar de más también (ola 1 del doc 24)", () => {
    expect(pantalla({ ingresoReal: 2_035_000 }).ingresos.desvio).toEqual({
      texto: "+10 %",
      tono: "mk-pos",
    });
    expect(pantalla({ gasto: 1_326_000 }).gastos.desvio).toEqual({
      texto: "+20 %",
      tono: "mk-neg",
    });
    expect(pantalla({ presupuestoGasto: 0 }).gastos.desvio).toBeNull();
  });

  it("la barra se topa en 100: lo que se pasa lo dice el número", () => {
    expect(pantalla({ gasto: 1_500_000 }).gastos.barra).toBe(100);
    expect(pantalla({ ingresoReal: 2_500_000 }).ingresos.barra).toBe(100);
  });

  it("sin presupuesto o sin ingreso esperado no hay «de», ni barra", () => {
    const vm = pantalla({ presupuestoGasto: 0, ingresoEsperado: 0 });
    expect(vm.gastos).toMatchObject({ real: "₡920.000", de: null, barra: 0 });
    expect(vm.ingresos).toMatchObject({ real: "₡1.480.000", de: null, barra: 0 });
  });

  it("la marca de hoy va del primer día al último", () => {
    expect(pantalla({ hoy: 1 }).gastos.marcaHoy).toBe(3);
    expect(pantalla({ hoy: 31 }).gastos.marcaHoy).toBe(100);
  });
});

describe("los últimos seis meses", () => {
  it("de julio a diciembre, con el mes en curso atenuado", () => {
    const { meses } = pantalla();
    expect(meses.map((m) => m.etiqueta)).toEqual(["Jul", "Ago", "Set", "Oct", "Nov", "Dic"]);
    expect(meses.map((m) => m.enCurso)).toEqual([false, false, false, false, false, true]);
  });

  it("los altos son relativos al mayor valor de las seis columnas", () => {
    const { meses } = pantalla();
    // El mayor es lo que entró en agosto (1.930.000).
    expect(meses[1]).toMatchObject({ entra: 100, sale: 72 });
    expect(meses[4]).toMatchObject({ entra: 96, sale: 99 });
    // El mes en curso usa lo de hoy, no el histórico.
    expect(meses[5]).toMatchObject({ entra: 77, sale: 48 });
  });

  it("un mes sin dato queda vacío; un valor chico no desaparece", () => {
    const vm = pantalla({
      historia: [
        { mes: "2026-10", entra: 5_000, sale: 0 },
        { mes: "2026-11", entra: 1_850_000, sale: 1_910_000 },
      ],
    });
    expect(vm.meses[0]).toMatchObject({ entra: 0, sale: 0 });
    expect(vm.meses[3]).toMatchObject({ entra: 3, sale: 0 });
  });

  it("el gráfico se dice con palabras, mes por mes", () => {
    const d = pantalla().descripcion;
    expect(d.startsWith("Ingresos y gastos de julio a diciembre. Jul: entró ₡1.850.000")).toBe(
      true,
    );
    expect(d).toContain("Dic (en curso): entró ₡1.480.000, salió ₡920.000.");
  });
});

describe("los compromisos que faltan", () => {
  it("los del mockup: los dos más próximos, con su fecha", () => {
    const { compromisos } = pantalla();
    expect(COMPROMISOS_A_LA_VISTA).toBe(2);
    expect(compromisos).toEqual({
      filas: [
        {
          id: "sobre:internet",
          nombre: "Internet y móvil",
          cuando: "Dom 20 dic",
          monto: "₡42.000",
        },
        {
          id: "debt:carro",
          nombre: "Préstamo del carro",
          cuando: "Mar 22 dic",
          monto: "₡185.000",
        },
      ],
      cuantos: 4,
    });
  });

  it("van por fecha; los que no tienen fecha, al final y por lo que falta", () => {
    const vm = pantalla({
      fechas: new Map([["policy:seguro", { fecha: "2026-12-05" }]]),
    });
    expect(vm.compromisos!.filas.map((c) => c.nombre)).toEqual([
      "Seguro del carro",
      "Préstamo del carro",
    ]);
  });

  it("sin de dónde sacar el día no se inventa una fecha", () => {
    const vm = pantalla({ fechas: new Map() });
    expect(vm.compromisos!.filas.map((c) => c.cuando)).toEqual(["Este mes", "Este mes"]);
  });

  it("lo ya pagado no falta", () => {
    const vm = pantalla({
      compromisos: [
        { id: "debt:carro", nombre: "Préstamo del carro", pendiente: 0 },
        { id: "goal:viaje", nombre: "Viaje a Europa", pendiente: 150_000 },
      ],
    });
    expect(vm.compromisos).toMatchObject({ cuantos: 1 });
    expect(vm.compromisos!.filas.map((c) => c.id)).toEqual(["goal:viaje"]);
    expect(pantalla({ compromisos: [] }).compromisos).toEqual({ filas: [], cuantos: 0 });
  });
});

describe("un mes ya cerrado", () => {
  const cerrado = () =>
    pantalla({
      mes: "2026-11",
      enCurso: false,
      ingresoReal: 1_850_000,
      gasto: 1_910_000,
      hoy: 30,
      diasDelMes: 30,
      historia: entrada().historia.slice(0, 4),
    });

  it("no habla de «hoy»: ni en el ojo, ni en el título, ni en la barra", () => {
    const vm = cerrado();
    expect(vm.ojo).toBe("Mes cerrado");
    expect(vm.etiqueta).toBe("Balance de noviembre");
    expect(vm.gastos.marcaHoy).toBeNull();
    expect(vm.balance).toBe(-60_000);
  });

  it("no lista compromisos: de ese mes ya no falta nada por pagar", () => {
    expect(cerrado().compromisos).toBeNull();
  });

  it("las seis columnas terminan en ese mes, y ninguna va atenuada", () => {
    const { meses } = cerrado();
    expect(meses.map((m) => m.etiqueta)).toEqual(["Jun", "Jul", "Ago", "Set", "Oct", "Nov"]);
    expect(meses.some((m) => m.enCurso)).toBe(false);
  });

  it("sin movimientos lo dice con el nombre del mes", () => {
    const vm = pantalla({ mes: "2026-03", enCurso: false, ingresoReal: 0, gasto: 0 });
    expect(vm.veredicto.texto).toBe("Sin movimientos en marzo");
  });
});

describe("el selector de mes", () => {
  it("en el mes en curso: se puede ir atrás, no adelante", () => {
    expect(selectorDeMes("2026-12", "2026-12", RUTA)).toEqual({
      etiqueta: "Dic 2026",
      anterior: `${RUTA}?mes=2026-11`,
      siguiente: null,
    });
  });

  it("volver al mes en curso es volver a la ruta limpia", () => {
    expect(selectorDeMes("2026-11", "2026-12", RUTA)).toEqual({
      etiqueta: "Nov 2026",
      anterior: `${RUTA}?mes=2026-10`,
      siguiente: RUTA,
    });
  });

  it("cruza el año, y se detiene a los doce meses", () => {
    expect(selectorDeMes("2026-01", "2026-03", RUTA).anterior).toBe(`${RUTA}?mes=2025-12`);
    const tope = selectorDeMes("2025-12", "2026-12", RUTA);
    expect(tope).toMatchObject({ etiqueta: "Dic 2025", anterior: null });
    expect(tope.siguiente).toBe(`${RUTA}?mes=2026-01`);
  });

  it("un mes roto, futuro o demasiado viejo en la dirección es el mes en curso", () => {
    expect(mesPedido(undefined, "2026-12")).toBe("2026-12");
    expect(mesPedido("2026-11", "2026-12")).toBe("2026-11");
    expect(mesPedido("2025-12", "2026-12")).toBe("2025-12");
    expect(mesPedido("2025-11", "2026-12")).toBe("2026-12");
    expect(mesPedido("2027-01", "2026-12")).toBe("2026-12");
    expect(mesPedido("2026-13", "2026-12")).toBe("2026-12");
    expect(mesPedido("2026-1", "2026-12")).toBe("2026-12");
    expect(mesPedido("'; drop table", "2026-12")).toBe("2026-12");
  });
});

describe("el día de pago de las deudas", () => {
  it("el guardado; si no hay, el día en que empezó; si no hay ninguno, nada", () => {
    const dias = diasDePagoDeDeudas([
      { id: "a", payDay: 22, startDate: "2025-03-05" },
      { id: "b", payDay: null, startDate: "2025-03-05" },
      { id: "c", payDay: null, startDate: null },
      { id: "d" },
    ]);
    expect([...dias]).toEqual([
      ["debt:a", 22],
      ["debt:b", 5],
    ]);
  });

  it("un día guardado imposible cae al de inicio, no pasa como dato", () => {
    const dias = diasDePagoDeDeudas([
      { id: "a", payDay: 0, startDate: "2025-03-15" },
      { id: "b", payDay: 45, startDate: null },
    ]);
    expect([...dias]).toEqual([["debt:a", 15]]);
  });
});

describe("las vistas de Flujo", () => {
  it("llevan los nombres del mockup, con «Resumen» marcada", () => {
    const vistas = vistasDe("flujo", "resumen");
    // «Recurrentes» entra cuando exista su pantalla: una vista sin ruta no se ofrece.
    expect(vistas.map((v) => v.etiqueta)).toEqual(
      ["Resumen", "Ingresos", "Gastos", "Transacciones", "Recurrentes"].slice(0, vistas.length),
    );
    expect(vistas.length).toBeGreaterThanOrEqual(4);
    expect(vistas.filter((v) => v.activa).map((v) => v.etiqueta)).toEqual(["Resumen"]);
    expect(vistas.every((v) => v.href.startsWith("/m/"))).toBe(true);
  });
});

describe("la pantalla es el mockup, y solo con el shell v2", () => {
  const componente = leer("src/app/(mobile)/m/components/v2/flujo-resumen-v2.tsx");
  const selector = leer("src/app/(mobile)/m/components/v2/selector-de-mes-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/mi-base-financiera/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-resumen-datos.ts");

  it("toda clase es del mockup portado (`mk-`), y es de servidor sin librería de gráficos", () => {
    // `mkv-explorable` es la envoltura viva de las barras explorables (`mockup-v2-vivo.css`).
    for (const src of [componente, selector]) expect(src).not.toMatch(/className="(?!mkv?-)/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
    // Lo único de cliente es el selector: sus botones navegan.
    expect(selector.startsWith('"use client"')).toBe(true);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of [
      "Últimos 6 meses",
      "Compromisos que faltan",
      "La marca negra es el día de hoy dentro del mes.",
      "Entra",
      "Sale",
    ])
      expect(componente).toContain(texto);
    expect(selector).toContain('aria-label="Mes anterior"');
    expect(selector).toContain('aria-label="Mes siguiente"');
  });

  it("con la bandera apagada la página es la de siempre; y la carga que materializa el mes va primero", () => {
    expect(pagina).toMatch(
      /if \(mShellV2Enabled\(\) && !administrar && \(await materializarMes\(\)\)\) \{/,
    );
    // La lectura del mes ya está en la v2 y se lee sin escribir (ola 1 del doc 24): sin enlace a la
    // pantalla anterior y sin la vista completa, que materializa y guarda la foto otra vez.
    expect(componente).toContain("<LecturaDelMesV2 datos={lectura} />");
    expect(componente).not.toContain("Presupuesto y liquidez");
    expect(pagina).toContain("leerLecturaDelMes(mes)");
    expect(pagina.indexOf("loadBaseView(")).toBeGreaterThan(pagina.indexOf("getFlujoResumenV2("));
    expect(pagina).toContain("<LiquidityManager");
    const primero = pagina.indexOf("await materializarMes()");
    expect(primero).toBeGreaterThan(0);
    expect(primero).toBeLessThan(pagina.indexOf("getFlujoResumenV2("));
    expect(pagina.indexOf("<FlujoResumenV2")).toBeLessThan(pagina.indexOf("<MEmptyState"));
  });

  it("los datos se componen de los servicios de siempre; ninguno se recalcula acá", () => {
    for (const servicio of [
      "getLibreParaGastar()",
      "getInteligenciaDeIngreso()",
      "getRealHistory(",
      "fechasDeCompromisos(",
    ])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    // El barrel de control arrastra componentes con gráficos al teléfono (+185 kB medidos).
    expect(datos).not.toMatch(/from "@\/modules\/control"/);
  });
});
