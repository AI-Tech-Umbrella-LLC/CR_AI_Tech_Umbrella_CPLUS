/**
 * Hoy · Acciones de `/m` v2 (`lib/hoy-acciones-v2`): la forma del mockup sobre las acciones del
 * motor de siempre. Lo que hay que demostrar: que no se inventa ni se reordena ninguna acción,
 * que cada familia tiene su color, su ícono y su verbo, y que «esta semana» es una semana.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import type { Action } from "@/modules/actions/types";

import {
  accionesDeHoy,
  buscarAccion,
  detalleDeAccion,
  familiaDe,
  hechasEstaSemana,
  hoyAccionesV2,
  hrefDeAccion,
  lunesDe,
  tonoDelChip,
} from "../../src/app/(mobile)/m/lib/hoy-acciones-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");

const accion = (o: Partial<Action> = {}): Action => ({
  key: "insight:orden:rest",
  kind: "orden",
  source: "insight",
  title: "Restaurantes pasó su sobre por ₡8.500",
  why: "En Ocio quedan ₡32.000 sin usar.",
  impact: { kind: "monto", value: 8_500, currency: "CRC", label: "₡8.500 por encima del sobre" },
  effort: "5 minutos",
  route: "/gastos",
  teach: "Un sobre pasado se arregla moviendo presupuesto desde un sobre con **holgura**.",
  weights: { deudas: 1, orden: 1, proteger: 1, crecer: 1 },
  ...o,
});

describe("cada familia de acción tiene su color, su ícono y su verbo", () => {
  it.each([
    [{ source: "surplus", kind: "deuda" }, "pos", "tendencia", "Programar", "Programar el abono"],
    [{ source: "control", kind: "deuda" }, "pos", "tendencia", "Pausar", "Pausar la meta"],
    [{ source: "control", kind: "orden" }, "warn", "rayo", "Ajustar", "Ajustar el aporte"],
    [{ source: "control", kind: "crecer" }, "pos", "tendencia", "Evaluar", "Evaluar la inversión"],
    [{ source: "insight", kind: "orden" }, "warn", "rayo", "Balancear", "Balancear los sobres"],
    [{ source: "insight", kind: "deuda" }, "info", "calendario", "Revisar", "Revisar la deuda"],
    [
      { source: "defense", kind: "proteger" },
      "info",
      "escudo",
      "Definir aporte",
      "Definir el aporte",
    ],
    [
      { source: "insight", kind: "proteger" },
      "info",
      "escudo",
      "Definir aporte",
      "Definir el aporte",
    ],
    [{ source: "insight", kind: "crecer" }, "pos", "tendencia", "Revisar", "Revisar el portafolio"],
    [{ source: "wealth", kind: "crecer" }, "pos", "tendencia", "Revisar", "Revisar el portafolio"],
  ] as const)("%o", (a, tono, icono, verbo, paso) => {
    expect(familiaDe(a)).toEqual({ tono, icono, verbo, paso });
  });

  it("el chip es verde solo cuando el impacto es lo que se gana al hacerla", () => {
    expect(tonoDelChip({ source: "surplus" })).toBe("pos");
    expect(tonoDelChip({ source: "control" })).toBe("pos");
    expect(tonoDelChip({ source: "insight" })).toBe("neu");
    expect(tonoDelChip({ source: "defense" })).toBe("neu");
    expect(tonoDelChip({ source: "wealth" })).toBe("neu");
  });
});

describe("qué acciones se proponen hoy", () => {
  const hero = accion({ key: "a" });
  const now = [accion({ key: "b" }), accion({ key: "c" })];

  it("la principal y las de «ahora», en el orden del motor", () => {
    expect(accionesDeHoy({ hero, now }).map((a) => a.key)).toEqual(["a", "b", "c"]);
  });

  it("sin principal siguen las demás, y una bloqueada no se propone", () => {
    expect(accionesDeHoy({ hero: null, now }).map((a) => a.key)).toEqual(["b", "c"]);
    const conBloqueada = [accion({ key: "b", locked: true }), accion({ key: "c" })];
    expect(accionesDeHoy({ hero, now: conBloqueada }).map((a) => a.key)).toEqual(["a", "c"]);
  });
});

describe("«esta semana» va de lunes a hoy", () => {
  it("el lunes de la semana, también si hoy es lunes o domingo", () => {
    expect(lunesDe("2026-12-18")).toBe("2026-12-14"); // viernes
    expect(lunesDe("2026-12-14")).toBe("2026-12-14"); // lunes
    expect(lunesDe("2026-12-20")).toBe("2026-12-14"); // domingo
  });

  it("cruza el mes y el año", () => {
    expect(lunesDe("2026-12-02")).toBe("2026-11-30");
    expect(lunesDe("2027-01-01")).toBe("2026-12-28");
  });

  it("cuenta lo hecho desde el lunes hasta hoy, con los dos bordes adentro", () => {
    const fechas = ["2026-12-13", "2026-12-14", "2026-12-16", "2026-12-18", "2026-12-19"];
    expect(hechasEstaSemana(fechas, "2026-12-18")).toBe(3);
    expect(hechasEstaSemana([], "2026-12-18")).toBe(0);
  });
});

describe("la pantalla", () => {
  const plan = {
    hero: accion({ key: "insight:orden:rest" }),
    now: [
      accion({ key: "surplus:deuda:2026-12", kind: "deuda", source: "surplus", route: "/deudas" }),
    ],
  };

  it("una tarjeta por acción, con lo que el motor escribió y nada más", () => {
    const vm = hoyAccionesV2(plan, [], "2026-12-18");
    expect(vm.ojo).toBe("Vie 18 dic");
    expect(vm.pendientes).toBe("2 pendientes");
    expect(vm.tarjetas).toHaveLength(2);
    expect(vm.tarjetas[0]).toEqual({
      clave: "insight:orden:rest",
      titulo: "Restaurantes pasó su sobre por ₡8.500",
      por: "En Ocio quedan ₡32.000 sin usar.",
      tono: "warn",
      icono: "rayo",
      chip: { texto: "₡8.500 por encima del sobre", tono: "neu" },
      verbo: "Balancear",
      principal: true,
      href: "/m/mis-acciones?accion=insight%3Aorden%3Arest",
    });
  });

  it("solo la primera lleva la píldora llena", () => {
    const vm = hoyAccionesV2(plan, [], "2026-12-18");
    expect(vm.tarjetas.map((t) => t.principal)).toEqual([true, false]);
  });

  it("el contador: plural, singular y al día", () => {
    expect(hoyAccionesV2({ hero: plan.hero, now: [] }, [], "2026-12-18").pendientes).toBe(
      "1 pendiente",
    );
    const vacio = hoyAccionesV2({ hero: null, now: [] }, [], "2026-12-18");
    expect(vacio.pendientes).toBe("Al día");
    expect(vacio.tarjetas).toEqual([]);
  });

  it("lo hecho esta semana: plural, singular, y nada si no hubo", () => {
    expect(hoyAccionesV2(plan, ["2026-12-15", "2026-12-17"], "2026-12-18").hechas).toBe(
      "2 acciones hechas esta semana",
    );
    expect(hoyAccionesV2(plan, ["2026-12-15"], "2026-12-18").hechas).toBe(
      "1 acción hecha esta semana",
    );
    expect(hoyAccionesV2(plan, ["2026-12-01"], "2026-12-18").hechas).toBeNull();
  });

  it("la clave viaja codificada: un nombre con comillas o espacios no rompe la dirección", () => {
    expect(hrefDeAccion('control:deuda:meta "viaje" & más')).toBe(
      "/m/mis-acciones?accion=control%3Adeuda%3Ameta%20%22viaje%22%20%26%20m%C3%A1s",
    );
  });
});

describe("el detalle de una acción", () => {
  const hero = accion({ key: "a" });
  const plan = {
    hero,
    now: [accion({ key: "b" })],
    later: [accion({ key: "c" }), accion({ key: "d", locked: true, lockReason: "Falta el fondo" })],
  };

  it("se busca entre las de hoy y las de más adelante", () => {
    expect(buscarAccion(plan, "a")?.key).toBe("a");
    expect(buscarAccion(plan, "b")?.key).toBe("b");
    expect(buscarAccion(plan, "c")?.key).toBe("c");
  });

  it("una que ya no está, o que está bloqueada, no tiene detalle", () => {
    expect(buscarAccion(plan, "z")).toBeNull();
    expect(buscarAccion(plan, "d")).toBeNull();
    expect(buscarAccion({ hero: null, now: [], later: [] }, "a")).toBeNull();
  });

  it("dice qué cambia, qué pide, por qué va primero y a dónde se hace", () => {
    const vm = detalleDeAccion(
      accion({ kind: "deuda", source: "surplus", route: "/deudas", effort: "Una transferencia" }),
    );
    expect(vm.filas).toEqual([
      { etiqueta: "Lo que cambia", dato: "₡8.500 por encima del sobre" },
      { etiqueta: "Lo que pide", dato: "Una transferencia" },
    ]);
    expect(vm.paso).toBe("Programar el abono");
    // La ruta del motor es web; el botón lleva a su pantalla de la app.
    expect(vm.href).toBe("/m/deudas");
  });

  it("la nota va en texto llano: sin los asteriscos del markdown del motor", () => {
    const vm = detalleDeAccion(accion({ teach: "**La regla del 12%.** Es *garantizado*." }));
    expect(vm.nota).toBe("La regla del 12%. Es garantizado.");
  });
});

describe("las pantallas son el mockup, y solo con el shell v2", () => {
  const lista = leer("src/app/(mobile)/m/components/v2/hoy-acciones-v2.tsx");
  const detalle = leer("src/app/(mobile)/m/components/v2/accion-v2.tsx");
  const botones = leer("src/app/(mobile)/m/components/v2/accion-v2-botones.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/mis-acciones/page.tsx");

  it("toda clase es del mockup portado (`mk-`)", () => {
    for (const src of [lista, detalle, botones]) {
      const clases = [...src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)]
        .flatMap((m) => (m[1] ?? m[2] ?? "").split(/\s+/))
        .filter((c) => c && !c.includes("$"));
      expect(clases.length).toBeGreaterThan(3);
      for (const c of clases) expect(c, `clase fuera del mockup: «${c}»`).toMatch(/^mk-/);
    }
  });

  it("la lista y el detalle son de servidor; solo los botones que deciden son de cliente", () => {
    expect(lista).not.toContain('"use client"');
    expect(detalle).not.toContain('"use client"');
    expect(botones.startsWith('"use client"')).toBe(true);
    // El barrel de acciones arrastra servicios de servidor: desde el cliente, rutas directas.
    expect(botones).not.toMatch(/from "@\/modules\/actions"/);
  });

  it("los textos del mockup están, tal cual", () => {
    expect(lista).toContain("Ordenadas por impacto");
    expect(detalle).toContain("Hoy · Acción");
    expect(botones).toContain("Ahora no");
  });

  it("con la bandera apagada la página es la de siempre, y «Progreso» todavía no cambia", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && tab !== "progreso"\) \{/);
    // La pantalla anterior sigue entera después de la rama nueva.
    expect(pagina).toContain("<AccionesManager");
    expect(pagina.indexOf("<HoyAccionesV2")).toBeLessThan(pagina.indexOf("<AccionesManager"));
  });

  it("una acción que ya no existe vuelve a la lista en vez de mostrar un detalle vacío", () => {
    expect(pagina).toMatch(/if \(!pedida\) redirect\("\/m\/mis-acciones"\);/);
  });
});
