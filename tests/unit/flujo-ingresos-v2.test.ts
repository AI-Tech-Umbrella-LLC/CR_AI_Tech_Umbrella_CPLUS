/**
 * Flujo · Ingresos de `/m` v2 (`lib/flujo-ingresos-v2`). Lo que hay que demostrar: que el titular
 * dice lo que falta sin inventar una fecha, que la barra suma lo recibido y lo pendiente, y que
 * cada fuente dice cuándo entró o cuándo se espera.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { FlujoIngresosV2 } from "../../src/app/(mobile)/m/components/v2/flujo-ingresos-v2";
import {
  diaYMes,
  flujoIngresosV2,
  type FuenteDeEntrada,
} from "../../src/app/(mobile)/m/lib/flujo-ingresos-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;

const fuente = (
  o: Partial<FuenteDeEntrada> & Pick<FuenteDeEntrada, "nombre">,
): FuenteDeEntrada => ({
  clave: o.nombre,
  esperado: 0,
  real: 0,
  recurrente: true,
  estado: "pendiente",
  recibidoEl: null,
  seEsperaEl: null,
  ...o,
});

/** Las tres fuentes del mockup: salario y trabajo independiente recibidos, alquiler pendiente. */
const DEL_MOCKUP: FuenteDeEntrada[] = [
  fuente({
    nombre: "Salario",
    esperado: 1_300_000,
    real: 1_300_000,
    estado: "recibido",
    recibidoEl: "2026-12-01",
  }),
  fuente({
    nombre: "Trabajo independiente",
    esperado: 180_000,
    real: 180_000,
    recurrente: false,
    estado: "recibido",
    recibidoEl: "2026-12-09",
  }),
  fuente({
    nombre: "Alquiler del apartamento",
    esperado: 370_000,
    estado: "pendiente",
    seEsperaEl: "2026-12-30",
  }),
];

type Entrada = Parameters<typeof flujoIngresosV2>[0];
const entrada = (o: Partial<Entrada> = {}): Entrada => ({
  mes: "2026-12",
  enCurso: true,
  hoy: 18,
  diasDelMes: 31,
  real: 1_480_000,
  esperado: 1_850_000,
  fuentes: DEL_MOCKUP,
  sinFuente: 0,
  estabilidad: { nivel: "estable", cv: 0.04, meses: 6 },
  meses: [
    { mes: "2026-07", total: 1_850_000 },
    { mes: "2026-08", total: 1_930_000 },
    { mes: "2026-09", total: 1_850_000 },
    { mes: "2026-10", total: 1_890_000 },
    { mes: "2026-11", total: 1_850_000 },
  ],
  ...o,
});
const pantalla = (o: Partial<Entrada> = {}) => flujoIngresosV2(entrada(o), fmt);

describe("el titular", () => {
  it("el del mockup: lo recibido, de lo esperado, y lo que falta con su día", () => {
    const vm = pantalla();
    expect(vm.ojo).toBe("Día 18 de 31");
    expect(vm.etiqueta).toBe("Recibido · de ₡1.850.000 esperados");
    expect(vm.recibido).toBe(1_480_000);
    expect(vm.veredicto).toEqual({ texto: "Falta 1 ingreso: ₡370.000 el 30 dic", tono: "info" });
  });

  it("si no se sabe el día, no lo dice", () => {
    const sinDia = DEL_MOCKUP.map((f) => ({ ...f, seEsperaEl: null }));
    expect(pantalla({ fuentes: sinDia }).veredicto.texto).toBe("Falta 1 ingreso: ₡370.000");
  });

  it("con varios pendientes dice cuántos y cuánto suman, sin una fecha", () => {
    const dos = DEL_MOCKUP.map((f, i) =>
      i === 1 ? { ...f, real: 80_000, estado: "parcial" as const } : f,
    );
    expect(pantalla({ fuentes: dos }).veredicto.texto).toBe("Faltan 2 ingresos: ₡470.000");
  });

  it("todo recibido, o recibido de más, es «entró todo»", () => {
    const todo = DEL_MOCKUP.map((f) => ({ ...f, real: f.esperado, estado: "recibido" as const }));
    expect(pantalla({ fuentes: todo, real: 1_850_000 }).veredicto).toEqual({
      texto: "Entró todo lo esperado",
      tono: "pos",
    });
  });

  it("sin nada esperado ni recibido no afirma nada, y el título no promete un «de»", () => {
    const vm = pantalla({ fuentes: [], real: 0, esperado: 0 });
    expect(vm.veredicto).toEqual({ texto: "Todavía no hay ingresos este mes", tono: "neutro" });
    expect(vm.etiqueta).toBe("Recibido este mes");
    expect(vm.avance).toBeNull();
  });

  it("en un mes cerrado lo que no entró «faltó», y ya no se espera", () => {
    const vm = pantalla({ mes: "2026-11", enCurso: false });
    expect(vm.ojo).toBe("Mes cerrado");
    expect(vm.veredicto).toEqual({ texto: "Faltó 1 ingreso: ₡370.000", tono: "aviso" });
    expect(vm.filas[2]!.detalle).toBe("No se recibió");
    // Y ninguna columna va atenuada: el mes ya cerró.
    expect(vm.meses.some((m) => m.enCurso)).toBe(false);
    expect(vm.meses.at(-1)!.mes).toBe("2026-11");
    const vacio = pantalla({ mes: "2026-03", enCurso: false, fuentes: [], real: 0, esperado: 0 });
    expect(vacio.veredicto.texto).toBe("Sin ingresos en marzo");
  });
});

describe("de dónde viene", () => {
  it("la barra del mockup: 70 % salario, 10 % independiente, 20 % por recibir", () => {
    const vm = pantalla();
    expect(vm.avance).toBe("80 % recibido");
    expect(vm.tramos).toEqual([
      { nombre: "Salario", ancho: 70, color: "var(--c1)", pendiente: false },
      { nombre: "Trabajo independiente", ancho: 10, color: "var(--c2)", pendiente: false },
      { nombre: "Por recibir", ancho: 20, color: "var(--s3)", pendiente: true },
    ]);
    expect(vm.descripcionDeTramos).toBe(
      "Salario 70 %, Trabajo independiente 10 %, Por recibir 20 %",
    );
  });

  it("tres fuentes con color; las demás y lo sin fuente van juntos en «Otros»", () => {
    const cinco = ["A", "B", "C", "D"].map((n, i) =>
      fuente({ nombre: n, esperado: 100, real: 100 - i * 10, estado: "recibido" }),
    );
    const vm = pantalla({ fuentes: cinco, real: 370, esperado: 400, sinFuente: 30 });
    expect(vm.tramos.map((t) => t.nombre)).toEqual(["A", "B", "C", "Otros", "Por recibir"]);
    // 70 de D + 30 sin fuente, sobre 400.
    expect(vm.tramos[3]).toMatchObject({ ancho: 25, color: "var(--c4)" });
  });

  it("si entró más de lo esperado, la barra se mide contra lo que entró y nada queda pendiente", () => {
    const vm = pantalla({
      fuentes: [fuente({ nombre: "Salario", esperado: 1_000, real: 1_200, estado: "de_mas" })],
      real: 1_200,
      esperado: 1_000,
    });
    expect(vm.tramos).toEqual([
      { nombre: "Salario", ancho: 100, color: "var(--c1)", pendiente: false },
    ]);
    expect(vm.avance).toBe("120 % recibido");
  });
});

describe("cada fuente", () => {
  it("las tres filas del mockup, con cuándo entró o cuándo se espera", () => {
    expect(pantalla().filas).toEqual([
      {
        clave: "Salario",
        nombre: "Salario",
        detalle: "Recibido el 1 dic · fijo",
        monto: "₡1.300.000",
        icono: "maletin",
        tono: "pos",
      },
      {
        clave: "Trabajo independiente",
        nombre: "Trabajo independiente",
        detalle: "Recibido el 9 dic · variable",
        monto: "₡180.000",
        icono: "rayo",
        tono: "info",
      },
      {
        clave: "Alquiler del apartamento",
        nombre: "Alquiler del apartamento",
        detalle: "Se espera el 30 dic",
        monto: "₡370.000",
        icono: "casa",
        tono: null,
      },
    ]);
  });

  it("lo pendiente muestra lo que se espera; lo recibido, lo que entró", () => {
    const vm = pantalla({
      fuentes: [fuente({ nombre: "X", esperado: 500, real: 200, estado: "parcial" })],
    });
    expect(vm.filas[0]).toMatchObject({ detalle: "Recibido ₡200 de ₡500", monto: "₡200" });
  });

  it("sin fecha de cobro o de espera no se inventa una", () => {
    const vm = pantalla({
      fuentes: [
        fuente({ nombre: "A", esperado: 100, real: 100, estado: "recibido" }),
        fuente({ nombre: "B", esperado: 100 }),
      ],
    });
    expect(vm.filas.map((f) => f.detalle)).toEqual(["Recibido · fijo", "Por recibir"]);
  });

  it("lo que entró sin estar previsto, o de más, lo dice", () => {
    const vm = pantalla({
      fuentes: [
        fuente({ nombre: "Bono", real: 50, estado: "no_esperado", recibidoEl: "2026-12-05" }),
        fuente({
          nombre: "Sal",
          esperado: 10,
          real: 20,
          estado: "de_mas",
          recibidoEl: "2026-12-02",
        }),
      ],
    });
    expect(vm.filas.map((f) => f.detalle)).toEqual([
      "Recibido el 5 dic · no estaba previsto",
      "Recibido el 2 dic · más de lo esperado",
    ]);
  });

  it("lo sin fuente asignada va en su propia fila, al final", () => {
    const vm = pantalla({ sinFuente: 25_000 });
    expect(vm.filas.at(-1)).toMatchObject({
      nombre: "Otros ingresos",
      detalle: "Sin fuente asignada",
      monto: "₡25.000",
    });
    expect(pantalla().filas).toHaveLength(3);
  });

  it("el día se escribe corto, sin cero adelante y con «set»", () => {
    expect(diaYMes("2026-12-01")).toBe("1 dic");
    expect(diaYMes("2026-09-30")).toBe("30 set");
  });
});

describe("qué tan estable es", () => {
  it("el chip del mockup, con el tono que le toca a cada nivel", () => {
    expect(pantalla().estabilidad).toEqual({ texto: "Varía ±4 % en 6 meses", tono: "pos" });
    expect(
      pantalla({ estabilidad: { nivel: "variable", cv: 0.18, meses: 8 } }).estabilidad,
    ).toEqual({ texto: "Varía ±18 % en 8 meses", tono: "neu" });
    expect(
      pantalla({ estabilidad: { nivel: "irregular", cv: 0.42, meses: 12 } }).estabilidad,
    ).toEqual({ texto: "Varía ±42 % en 12 meses", tono: "warn" });
  });

  it("sin historia suficiente no opina", () => {
    expect(
      pantalla({ estabilidad: { nivel: "sin_historia", cv: null, meses: 2 } }).estabilidad,
    ).toEqual({ texto: "Todavía sin historia", tono: "neu" });
  });

  it("seis columnas hasta el mes que se mira; la del mes en curso, atenuada y con lo de hoy", () => {
    const { meses } = pantalla();
    expect(meses.map((m) => m.mes.slice(5))).toEqual(["07", "08", "09", "10", "11", "12"]);
    expect(meses.map((m) => m.enCurso)).toEqual([false, false, false, false, false, true]);
    // El mayor es agosto (1.930.000); diciembre va con lo recibido a hoy (1.480.000).
    expect(meses[1]!.alto).toBe(100);
    expect(meses[5]!.alto).toBe(77);
  });

  it("un mes sin dato queda vacío, y el gráfico se dice con palabras", () => {
    const vm = pantalla({ meses: [{ mes: "2026-11", total: 1_850_000 }] });
    expect(vm.meses.slice(0, 4).map((m) => m.alto)).toEqual([0, 0, 0, 0]);
    expect(vm.descripcionDeMeses).toContain("Ingresos de julio a diciembre.");
    expect(vm.descripcionDeMeses).toContain("diciembre (en curso): ₡1.480.000.");
  });
});

describe("el «?» de la tarjeta", () => {
  it("dice qué es cada barra y qué quiere decir el porcentaje del chip", () => {
    expect(pantalla().queEsEstabilidad).toBe(
      "Cada barra es lo que recibiste ese mes; la de diciembre va más tenue porque sigue en curso. " +
        "«Varía ±4\u00a0%» es cuánto cambian tus ingresos de un mes a otro, sin contar diciembre: " +
        "cuanto más bajo, más parejos. Si varían mucho, conviene planear con el más bajo de los meses con ingresos.",
    );
  });

  it("no habla de una barra tenue si el mes cerró o si todavía no entró nada", () => {
    const cerrado = pantalla({ mes: "2026-11", enCurso: false }).queEsEstabilidad;
    expect(cerrado).toMatch(/^Cada barra es lo que recibiste ese mes\. /);
    expect(cerrado).toContain("sin contar noviembre");
    expect(pantalla({ real: 0 }).queEsEstabilidad).not.toContain("tenue");
  });

  it("sin historia no explica un porcentaje que no está: dice cuándo va a estar", () => {
    const { queEsEstabilidad } = pantalla({
      estabilidad: { nivel: "sin_historia", cv: null, meses: 2 },
    });
    expect(queEsEstabilidad).not.toContain("±");
    expect(queEsEstabilidad).toContain("hacen falta tres meses cerrados antes de diciembre");
  });
});

describe("la tarjeta pintada", () => {
  const tarjeta = (o: Partial<Entrada> = {}) => {
    const html = renderToStaticMarkup(
      createElement(FlujoIngresosV2, {
        vm: pantalla(o),
        selector: { etiqueta: "Dic 2026", anterior: null, siguiente: null },
        fmt,
        hrefAdministrar: "/m/ingresos?administrar=1",
      }),
    );
    return html.slice(
      html.indexOf("data-estabilidad"),
      html.indexOf("Frecuencia y copiar del mes"),
    );
  };
  /** Tres meses con ingresos y tres sin nada: antes solo se veían tres barras sueltas. */
  const CON_HUECOS = {
    real: 0,
    meses: [
      { mes: "2026-08", total: 900_000 },
      { mes: "2026-10", total: 123_456_789 },
      { mes: "2026-11", total: 1_500_000.5 },
    ],
  };

  it("los seis meses llevan su nombre debajo, aunque no haya entrado nada", () => {
    const nombres = [...tarjeta(CON_HUECOS).matchAll(/<span>([A-Z][a-z]{2})<\/span>/g)];
    expect(nombres.map((n) => n[1])).toEqual(["Jul", "Ago", "Set", "Oct", "Nov", "Dic"]);
  });

  it("un mes sin ingresos deja una línea de base; uno con muy poco sigue siendo barra", () => {
    const html = tarjeta(CON_HUECOS);
    expect(html.match(/height:2px;background:var\(--dim\)/g)).toHaveLength(3);
    // 900.000 contra 123 millones: 3 % de alto, y aun así más alta que la línea de base.
    expect(html.match(/min-height:5px;background:var\(--accent\)/g)).toHaveLength(3);
    expect(tarjeta()).not.toContain("var(--dim)");
  });

  it("solo el mes en curso va atenuado", () => {
    expect(tarjeta().match(/opacity:0\.5/g)).toHaveLength(1);
    expect(tarjeta({ mes: "2026-11", enCurso: false })).not.toContain("opacity");
  });

  it("el gráfico dice los seis meses con palabras, y el «?» tiene nombre", () => {
    const html = tarjeta(CON_HUECOS);
    expect(html).toContain(
      'aria-label="Ingresos de julio a diciembre. julio: ₡0; agosto: ₡900.000; setiembre: ₡0; ' +
        'octubre: ₡123.456.789; noviembre: ₡1.500.001; diciembre (en curso): ₡0."',
    );
    expect(html).toContain('aria-label="Qué tan estable es tu ingreso" aria-haspopup="dialog"');
  });
});

describe("la pantalla es el mockup, y solo con el shell v2", () => {
  const componente = leer("src/app/(mobile)/m/components/v2/flujo-ingresos-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/ingresos/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-ingresos-datos.ts");

  it("toda clase es del mockup portado (`mk-`), y es de servidor sin librería de gráficos", () => {
    // `mkv-explorable` es la envoltura viva de las barras explorables (`mockup-v2-vivo.css`).
    expect(componente).not.toMatch(/className="(?!mkv?-)/);
    expect(componente).not.toMatch(/: "(?!mk-)[a-z-]+ ?[a-z-]*",?\n/);
    expect(componente).not.toContain('"use client"');
    expect(componente).not.toMatch(/recharts|components\/charts/);
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of ["De dónde viene", "Qué tan estable es"])
      expect(componente).toContain(texto);
  });

  it("con la bandera apagada la página es la de siempre; y administrar las fuentes sigue a un toque", () => {
    expect(pagina).toMatch(/if \(view && mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina.indexOf("await loadBaseView()")).toBeLessThan(
      pagina.indexOf("getFlujoIngresosV2("),
    );
    expect(pagina).toContain("<IncomeManager");
    expect(componente).toContain("Frecuencia y copiar del mes");
    expect(componente).toContain("<AgregarFuenteV2 incomeTree={incomeTree} />");
    expect(pagina).toContain("incomeTree={enCurso ? view.incomeTree : undefined}");
  });

  it("los datos son los de «Ingresos, leídos»: no se recalcula nada acá", () => {
    expect(datos).toContain("getInteligenciaDeIngreso(");
    expect(datos).not.toMatch(/\.from\("/);
  });
});
