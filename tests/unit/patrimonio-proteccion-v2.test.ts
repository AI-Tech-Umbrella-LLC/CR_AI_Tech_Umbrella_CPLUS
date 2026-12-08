/**
 * Patrimonio · Protección de `/m` v2 (`lib/patrimonio-proteccion-v2`). Lo que hay que demostrar:
 * que cada uno de los cinco riesgos del mockup dice su estado según las pólizas que hay, que el
 * titular cuenta los cubiertos y nombra los expuestos concordando, y que nada se afirma sin dato.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  PREGUNTAS,
  patrimonioProteccionV2,
  type EntradaDeProteccion,
} from "../../src/app/(mobile)/m/lib/patrimonio-proteccion-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
const fmtCorto = (n: number) => `₡${Math.round(n / 1e6)} M`;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const fmtMes = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const fmtMeses = (n: number) => n.toFixed(1).replace(".", ",");

const pol = (
  tipo: string,
  renovacion: string | null = null,
  aseguradora: string | null = null,
) => ({
  tipo,
  aseguradora,
  renovacion,
});
/** Las pólizas del mockup: vida, salud y vehículo; la casa y los ingresos, sin póliza. */
const entrada = (o: Partial<EntradaDeProteccion> = {}): EntradaDeProteccion => ({
  hoyISO: "2026-12-03",
  polizas: [pol("vida"), pol("gastos_mayores", null, "INS"), pol("vehiculo", "2027-03-15")],
  sumas: [{ tipo: "vida", suma: 25_000_000 }],
  primaAnual: 576_000,
  mesesCubiertos: 3.9,
  ...o,
});
const armar = (o: Partial<EntradaDeProteccion> = {}) =>
  patrimonioProteccionV2(entrada(o), fmt, fmtCorto, fmtMes, fmtMeses);
const ficha = (vm: ReturnType<typeof armar>, id: string) => vm.fichas.find((f) => f.id === id)!;
const TODAS = ["vida", "gastos_mayores", "vehiculo", "hogar", "incapacidad"];

describe("patrimonioProteccionV2 · el titular", () => {
  it("cuenta las pólizas con lo que cuestan al mes, y los riesgos cubiertos de los cinco", () => {
    const vm = armar();
    expect(vm.ojo).toBe("3 pólizas · ₡48.000 al mes");
    expect(vm.cubiertos).toBe(3);
    expect(vm.deCuantos).toBe("de 5");
    expect(vm.veredicto).toEqual({ texto: "Tu casa y tus ingresos están expuestos", tono: "warn" });
  });

  it("una póliza va en singular; sin prima anotada no se inventa un costo; sin pólizas, lo dice", () => {
    expect(armar({ polizas: [pol("vida")], primaAnual: 120_000 }).ojo).toBe(
      "1 póliza · ₡10.000 al mes",
    );
    expect(armar({ primaAnual: 0 }).ojo).toBe("3 pólizas");
    expect(armar({ polizas: [pol("vida"), pol("hogar")], primaAnual: 0 }).ojo).toBe("2 pólizas");
    expect(armar({ polizas: [], sumas: [], primaAnual: 0 }).ojo).toBe("Sin pólizas");
  });

  it("una póliza de un tipo que no es de los cinco cuenta como póliza, no como riesgo cubierto", () => {
    const vm = armar({ polizas: [...entrada().polizas, pol("empresarial")] });
    expect(vm.ojo).toBe("4 pólizas · ₡48.000 al mes");
    expect(vm.cubiertos).toBe(3);
  });

  it("un solo riesgo expuesto concuerda en género y en número", () => {
    const sin = (tipo: string) =>
      armar({ polizas: TODAS.filter((t) => t !== tipo).map((t) => pol(t)) }).veredicto.texto;
    expect(sin("vida")).toBe("Tu vida está expuesta");
    expect(sin("gastos_mayores")).toBe("Tu salud está expuesta");
    expect(sin("vehiculo")).toBe("Tu vehículo está expuesto");
    expect(sin("hogar")).toBe("Tu casa está expuesta");
    expect(sin("incapacidad")).toBe("Tus ingresos están expuestos");
  });

  it("dos expuestos van en plural: en femenino solo si los dos lo son", () => {
    const sin = (...tipos: string[]) =>
      armar({ polizas: TODAS.filter((t) => !tipos.includes(t)).map((t) => pol(t)) }).veredicto
        .texto;
    expect(sin("vida", "gastos_mayores")).toBe("Tu vida y tu salud están expuestas");
    expect(sin("vida", "vehiculo")).toBe("Tu vida y tu vehículo están expuestos");
    expect(sin("vehiculo", "hogar")).toBe("Tu vehículo y tu casa están expuestos");
  });

  it("con tres o más se cuentan; con los cinco, se dice; sin ninguna póliza, que no hay", () => {
    expect(armar({ polizas: [pol("vida"), pol("hogar")] }).veredicto).toEqual({
      texto: "Tres de los cinco riesgos están expuestos",
      tono: "warn",
    });
    expect(armar({ polizas: [pol("vida")] }).veredicto.texto).toBe(
      "Cuatro de los cinco riesgos están expuestos",
    );
    // Hay pólizas, pero ninguna alcanza: salud a medias y nada más.
    const aMedias = armar({ polizas: [pol("medico")] });
    expect(aMedias.veredicto.texto).toBe("Los cinco riesgos están expuestos");
    // Y un riesgo a medias no cuenta como cubierto.
    expect(aMedias.cubiertos).toBe(0);
    expect(armar({ polizas: [], sumas: [] }).veredicto).toEqual({
      texto: "Todavía no hay pólizas registradas",
      tono: "warn",
    });
  });

  it("con los cinco cubiertos lo dice en positivo", () => {
    const vm = armar({ polizas: TODAS.map((t) => pol(t)) });
    expect(vm.cubiertos).toBe(5);
    expect(vm.veredicto).toEqual({ texto: "Los cinco riesgos tienen póliza", tono: "pos" });
  });
});

describe("patrimonioProteccionV2 · el seguro social y el vehículo", () => {
  it("con lo que dice el mockup (cotiza al seguro social), Ingresos está a medias: «Solo el seguro social»", () => {
    const vm = armar({ cotizaSeguroSocial: true });
    expect(ficha(vm, "ingresos")).toMatchObject({
      estado: "parcial",
      chip: "Parcial",
      nota: "Solo el seguro social",
      pregunta: "cotizaSeguroSocial",
    });
    // A medias no es cubierto: el titular del mockup sigue igual.
    expect(vm.cubiertos).toBe(3);
    expect(vm.deCuantos).toBe("de 5");
    expect(vm.veredicto.texto).toBe("Tu casa y tus ingresos están expuestos");
  });

  it("si no cotiza, sin póliza de incapacidad queda sin cubrir; si no lo dijo, se le pregunta", () => {
    expect(ficha(armar({ cotizaSeguroSocial: false }), "ingresos")).toMatchObject({
      estado: "sin_cubrir",
      nota: "Incapacidad o invalidez",
      pregunta: "cotizaSeguroSocial",
    });
    expect(ficha(armar({ cotizaSeguroSocial: null }), "ingresos").nota).toBe(
      "¿Cotizás al seguro social?",
    );
  });

  it("con póliza de incapacidad, el seguro social ya no importa: cubierto y sin pregunta", () => {
    const vm = armar({ polizas: [pol("incapacidad")], cotizaSeguroSocial: true });
    expect(ficha(vm, "ingresos")).toMatchObject({ estado: "cubierto", pregunta: null });
  });

  it("sin vehículo, ese riesgo no aplica: no cuenta entre los cinco", () => {
    const vm = armar({ polizas: [pol("vida"), pol("gastos_mayores")], tieneVehiculo: false });
    expect(ficha(vm, "vehiculo")).toMatchObject({
      estado: "no_aplica",
      chip: "No aplica",
      nota: "No tenés vehículo",
      pregunta: "tieneVehiculo",
    });
    expect(vm.cubiertos).toBe(2);
    expect(vm.deCuantos).toBe("de 4");
    expect(vm.veredicto.texto).toBe("Tu casa y tus ingresos están expuestos");
    const todo = armar({
      polizas: ["vida", "gastos_mayores", "hogar", "incapacidad"].map((t) => pol(t)),
      tieneVehiculo: false,
    });
    expect(todo.veredicto).toEqual({ texto: "Los cuatro riesgos tienen póliza", tono: "pos" });
    expect(armar({ polizas: [pol("vida")], tieneVehiculo: false }).veredicto.texto).toBe(
      "Tres de los cuatro riesgos están expuestos",
    );
  });

  it("si no se sabe si tiene vehículo, se le pregunta; si lo tiene, es un riesgo más", () => {
    expect(ficha(armar({ polizas: [], tieneVehiculo: null }), "vehiculo")).toMatchObject({
      estado: "sin_cubrir",
      nota: "¿Tenés vehículo?",
      pregunta: "tieneVehiculo",
    });
    expect(ficha(armar({ polizas: [], tieneVehiculo: true }), "vehiculo")).toMatchObject({
      estado: "sin_cubrir",
      nota: "Choque, robo, daños a terceros",
      pregunta: null,
    });
    // Con póliza de vehículo, lo tiene: no se pregunta aunque haya dicho que no.
    expect(ficha(armar({ tieneVehiculo: false }), "vehiculo")).toMatchObject({
      estado: "cubierto",
      pregunta: null,
    });
  });

  it("cada pregunta tiene su título, su porqué y sus dos respuestas", () => {
    for (const p of Object.values(PREGUNTAS)) {
      expect(p.titulo).toMatch(/^¿.+\?$/);
      expect(p.nota.length).toBeGreaterThan(20);
      expect(p.si).not.toBe(p.no);
    }
  });
});

describe("patrimonioProteccionV2 · una ficha por riesgo", () => {
  it("las cinco del mockup, en su orden, con su estado y su nota", () => {
    expect(armar().fichas).toEqual([
      {
        id: "vida",
        nombre: "Vida",
        estado: "cubierto",
        chip: "Cubierto",
        nota: "₡25 M de suma asegurada",
        pregunta: null,
      },
      {
        id: "salud",
        nombre: "Salud",
        estado: "cubierto",
        chip: "Cubierto",
        nota: "Con INS",
        pregunta: null,
      },
      {
        id: "vehiculo",
        nombre: "Vehículo",
        estado: "cubierto",
        chip: "Cubierto",
        nota: "Se renueva en mar 2027",
        pregunta: null,
      },
      {
        id: "hogar",
        nombre: "Hogar",
        estado: "sin_cubrir",
        chip: "Sin cubrir",
        nota: "Incendio, robo, terremoto",
        pregunta: null,
      },
      {
        id: "ingresos",
        nombre: "Ingresos",
        estado: "sin_cubrir",
        chip: "Sin cubrir",
        nota: "¿Cotizás al seguro social?",
        pregunta: "cotizaSeguroSocial",
      },
    ]);
  });

  it("sin póliza, cada ficha dice qué se arriesga", () => {
    const vm = armar({
      polizas: [],
      sumas: [],
      tieneVehiculo: true,
      cotizaSeguroSocial: false,
    });
    expect(vm.fichas.map((f) => [f.estado, f.nota])).toEqual([
      ["sin_cubrir", "Si faltás, quienes dependen de vos"],
      ["sin_cubrir", "Hospitalización, cirugías, consultas"],
      ["sin_cubrir", "Choque, robo, daños a terceros"],
      ["sin_cubrir", "Incendio, robo, terremoto"],
      ["sin_cubrir", "Incapacidad o invalidez"],
    ]);
    expect(vm.cubiertos).toBe(0);
  });

  it("salud sin gastos mayores está a medias; con gastos mayores, cubierta", () => {
    for (const tipo of ["medico", "gastos_menores"]) {
      const f = ficha(armar({ polizas: [pol(tipo, "2027-05-01")] }), "salud");
      expect(f).toMatchObject({
        estado: "parcial",
        chip: "Parcial",
        nota: "Falta el de gastos mayores",
      });
    }
    const completa = armar({ polizas: [pol("medico"), pol("gastos_mayores", "2027-05-01")] });
    expect(ficha(completa, "salud")).toMatchObject({
      estado: "cubierto",
      nota: "Se renueva en may 2027",
    });
  });

  it("si todas las pólizas de un riesgo tienen la renovación pasada, está a medias y dice desde cuándo", () => {
    const vm = armar({ polizas: [pol("vehiculo", "2026-01-10"), pol("vehiculo", "2026-03-01")] });
    expect(ficha(vm, "vehiculo")).toMatchObject({
      estado: "parcial",
      nota: "Se renovaba en mar 2026",
    });
    // La fecha que se dice es la última, vengan en el orden que vengan.
    const alReves = armar({
      polizas: [pol("vehiculo", "2026-03-01"), pol("vehiculo", "2026-01-10")],
    });
    expect(ficha(alReves, "vehiculo").nota).toBe("Se renovaba en mar 2026");
    // Si una sigue vigente, o una no tiene fecha, no se afirma que venció.
    const unaVigente = armar({
      polizas: [pol("vehiculo", "2026-01-10"), pol("vehiculo", "2027-02-01")],
    });
    expect(ficha(unaVigente, "vehiculo")).toMatchObject({
      estado: "cubierto",
      nota: "Se renueva en feb 2027",
    });
    const unaSinFecha = armar({ polizas: [pol("vehiculo", "2026-01-10"), pol("vehiculo")] });
    expect(ficha(unaSinFecha, "vehiculo")).toMatchObject({
      estado: "cubierto",
      nota: "Póliza registrada",
    });
    // La que se renueva hoy sigue vigente.
    expect(ficha(armar({ polizas: [pol("vehiculo", "2026-12-03")] }), "vehiculo").estado).toBe(
      "cubierto",
    );
  });

  it("la nota de una cubierta: en vida e ingresos manda la suma; en las demás, la renovación", () => {
    const conTodo = (tipo: string) =>
      armar({
        polizas: [pol(tipo, "2027-08-20", "INS")],
        sumas: [{ tipo, suma: 12_000_000 }],
      });
    expect(ficha(conTodo("vida"), "vida").nota).toBe("₡12 M de suma asegurada");
    expect(ficha(conTodo("incapacidad"), "ingresos").nota).toBe("₡12 M de suma asegurada");
    expect(ficha(conTodo("gastos_mayores"), "salud").nota).toBe("Se renueva en ago 2027");
    expect(ficha(conTodo("vehiculo"), "vehiculo").nota).toBe("Se renueva en ago 2027");
    expect(ficha(conTodo("hogar"), "hogar").nota).toBe("Se renueva en ago 2027");
  });

  it("si falta el dato que manda, usa el otro; después la aseguradora; y si no hay nada, lo dice", () => {
    const vida = (o: Partial<EntradaDeProteccion>) =>
      ficha(armar({ sumas: [], ...o }), "vida").nota;
    expect(vida({ polizas: [pol("vida", "2027-08-20", "INS")] })).toBe("Se renueva en ago 2027");
    expect(vida({ polizas: [pol("vida", null, "  INS  ")] })).toBe("Con INS");
    expect(vida({ polizas: [pol("vida", null, "   ")] })).toBe("Póliza registrada");
    const hogar = armar({ polizas: [pol("hogar")], sumas: [{ tipo: "hogar", suma: 80_000_000 }] });
    expect(ficha(hogar, "hogar").nota).toBe("₡80 M de suma asegurada");
  });

  it("la suma de un riesgo junta sus pólizas, y la renovación que se dice es la más cercana", () => {
    const vm = armar({
      polizas: [pol("medico", "2027-09-01"), pol("gastos_mayores", "2027-04-01")],
      sumas: [
        { tipo: "vida", suma: 10_000_000 },
        { tipo: "vida", suma: 15_000_000 },
        { tipo: "hogar", suma: 99_000_000 },
      ],
    });
    expect(ficha(vm, "salud").nota).toBe("Se renueva en abr 2027");
    const vida = armar({
      polizas: [pol("vida"), pol("vida")],
      sumas: [
        { tipo: "vida", suma: 10_000_000 },
        { tipo: "vida", suma: 15_000_000 },
        { tipo: "hogar", suma: 99_000_000 },
      ],
    });
    expect(ficha(vida, "vida").nota).toBe("₡25 M de suma asegurada");
  });
});

describe("patrimonioProteccionV2 · sin ingresos, cuánto se aguanta", () => {
  it("dice los meses del mockup, con su decimal", () => {
    expect(armar().aguante).toEqual({
      titulo: "Sin ingresos, aguantás 3,9 meses",
      nota: "Es lo que cubre tu fondo de emergencia.",
    });
  });

  it("un número entero (o casi) va sin decimal, y uno solo en singular", () => {
    expect(armar({ mesesCubiertos: 6.02 }).aguante.titulo).toBe("Sin ingresos, aguantás 6 meses");
    expect(armar({ mesesCubiertos: 0.97 }).aguante.titulo).toBe("Sin ingresos, aguantás 1 mes");
    expect(armar({ mesesCubiertos: 6.06 }).aguante.titulo).toBe("Sin ingresos, aguantás 6,1 meses");
  });

  it("en cero dice que no hay colchón; sin saber el gasto, invita a mirarlo", () => {
    expect(armar({ mesesCubiertos: 0 }).aguante).toEqual({
      titulo: "Sin ingresos, hoy no hay colchón",
      nota: "Tu fondo de emergencia todavía está en cero.",
    });
    expect(armar({ mesesCubiertos: 0.04 }).aguante.titulo).toBe("Sin ingresos, hoy no hay colchón");
    expect(armar({ mesesCubiertos: 0.06 }).aguante.titulo).toBe("Sin ingresos, aguantás 0,1 meses");
    expect(armar({ mesesCubiertos: null }).aguante).toEqual({
      titulo: "¿Cuánto aguantás sin ingresos?",
      nota: "Lo dice tu fondo de emergencia.",
    });
  });
});

describe("la pantalla y su cableado", () => {
  const leer = (ruta: string) => {
    try {
      return readFileSync(ruta, "utf8");
    } catch {
      return "";
    }
  };
  const componente = leer("src/app/(mobile)/m/components/v2/patrimonio-proteccion-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/proteccion/page.tsx");
  const gestor = leer("src/app/(mobile)/m/(app)/proteccion/proteccion-manager.tsx");
  const datos = leer("src/app/(mobile)/m/lib/patrimonio-proteccion-datos.ts");
  const fondos = leer("src/app/(mobile)/m/(app)/fondos/page.tsx");
  const progreso = leer("src/app/(mobile)/m/lib/hoy-progreso-v2.ts");

  it("toda clase es del mockup portado (`mk-`), y la pantalla es de servidor", () => {
    expect(componente).not.toBe("");
    expect(componente).not.toMatch(/className="(?!mk-)/);
    expect(componente).not.toContain('"use client"');
  });

  it("los textos, los dibujos y los bordes fijos del mockup están, tal cual", () => {
    // «Agregar póliza» vive en su propio componente (es de cliente: abre la hoja de escanear).
    const agregar = readFileSync("src/app/(mobile)/m/components/v2/agregar-poliza-v2.tsx", "utf8");
    expect(componente).toContain("<AgregarPolizaV2 hrefAgregar={hrefAgregar} />");
    expect(agregar).toContain("O escaneá el documento");
    for (const texto of ["Agregar póliza", 'border: "1.5px dashed var(--dim)"'])
      expect(agregar).toContain(texto);
    for (const texto of [
      "Riesgos cubiertos",
      'd="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"',
      'd="M5 16l1.5-6h11L19 16M3 16h18v3H3z"',
      'd="M3 11l9-8 9 8M5 10v10h14V10"',
      "M12 3l10 18H2zM12 10v5M12 18v.4",
      'd="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"',
      '"inset 0 0 0 1.5px var(--c5)"',
      '"inset 0 0 0 1.5px var(--c3)"',
    ])
      expect(componente).toContain(texto);
  });

  it("la ficha de los meses lleva a Planes · Fondos, y desde ahí los fondos se administran en la pantalla anterior", () => {
    expect(componente).toContain('href="/m/fondos"');
    expect(fondos).toContain('hrefAdministrar="/m/proteccion?administrar=1#fondos"');
    // Hoy · Progreso también manda a la pantalla de los fondos, no a Protección.
    expect(progreso).not.toContain("/m/proteccion#fondos");
  });

  it("con la bandera apagada la página es la de siempre; «Agregar póliza» abre el alta de una vez", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !administrar\) \{/);
    expect(pagina).toContain("hrefAgregar={`${RUTA}?administrar=1&nueva=1`}");
    expect(pagina).toContain("hrefAdministrar={`${RUTA}?administrar=1`}");
    expect(pagina).toContain("abrirAlta={Boolean(nueva)}");
    expect(gestor).toContain("useState(abrirAlta)");
    expect(gestor).toContain("abrirAlta = false");
    expect(componente).toContain("Administrar pólizas");
  });

  it("los datos se componen de lo que ya calcula la app; los meses son los de Planes · Fondos", () => {
    for (const servicio of [
      "getWealthSummary()",
      "coverageByType",
      "annualPremium",
      "getPlanesFondosV2()",
      "cubreMeses",
    ])
      expect(datos).toContain(servicio);
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
