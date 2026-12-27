/**
 * Ningún barrel de módulo (`src/modules/<módulo>/index.ts`) puede alcanzar el núcleo de gráficos.
 *
 * Por qué existe: #1007 exportó `RitmoDelMes` —un componente con gráficos— desde el barrel de
 * `financial-base` para que `dashboard` pudiera importarlo sin romper la frontera entre módulos.
 * El barrel lo importan decenas de componentes de cliente que no dibujan nada, y con eso el
 * núcleo de gráficos (~107 kB gzip) pasó al arranque de TODAS esas rutas: `/deudas`, `/asistente`,
 * `/suscripcion`, `/bienvenida` y casi todo `/m`. Lo atrapó el presupuesto de peso de CI, ya en
 * `main`. Esta prueba avisa antes: en local y en segundos.
 *
 * Un componente con gráficos que comparten dos módulos va en `src/components/shared/`.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, it, expect } from "vitest";

const RAIZ = "src";
const GRAFICOS = normalize("src/components/charts") + "/";

/**
 * `charts/lazy.tsx` es la puerta barata: carga cada gráfico con `next/dynamic`, en su propio chunk.
 * Todo lo demás bajo `components/charts` (el núcleo, los marcos, los gráficos mismos) pesa.
 */
const PUERTA_BARATA = normalize("src/components/charts/lazy.tsx");
const esGraficoPesado = (archivo: string) =>
  archivo.startsWith(GRAFICOS) && archivo !== PUERTA_BARATA;

/** `import … from "x"` y `export … from "x"` que llegan al bundle (los `type` se borran). */
function dependencias(fuente: string): string[] {
  const salida: string[] = [];
  const re = /^\s*(import|export)\s+(type\s+)?[^;]*?\sfrom\s+["']([^"']+)["']/gm;
  for (const m of fuente.matchAll(re)) if (!m[2]) salida.push(m[3]!);
  // `import "x"` a secas (efectos) y `import("x")` dinámico: el dinámico NO cuenta, va en su chunk.
  for (const m of fuente.matchAll(/^\s*import\s+["']([^"']+)["']/gm)) salida.push(m[1]!);
  return salida;
}

function resolver(desde: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? join(RAIZ, spec.slice(2))
    : spec.startsWith(".")
      ? join(dirname(desde), spec)
      : null;
  if (!base) return null; // paquete de npm
  for (const cand of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]) {
    if (existsSync(cand) && /\.tsx?$/.test(cand)) return normalize(cand);
  }
  return null;
}

/** El camino de imports desde `entrada` hasta el primer archivo de gráficos, o `null`. */
function caminoAGraficos(entrada: string): string[] | null {
  const previo = new Map<string, string | null>([[normalize(entrada), null]]);
  const cola = [normalize(entrada)];
  while (cola.length > 0) {
    const actual = cola.shift()!;
    if (esGraficoPesado(actual)) {
      const camino: string[] = [];
      for (let n: string | null = actual; n; n = previo.get(n) ?? null) camino.unshift(n);
      return camino;
    }
    // Detrás de la puerta barata todo es dinámico: no se sigue.
    if (actual === PUERTA_BARATA) continue;
    for (const spec of dependencias(readFileSync(actual, "utf8"))) {
      const destino = resolver(actual, spec);
      if (destino && !previo.has(destino)) {
        previo.set(destino, actual);
        cola.push(destino);
      }
    }
  }
  return null;
}

/** ¿La primera instrucción, después de los comentarios, es `"use client"`? */
function esDeCliente(fuente: string): boolean {
  let resto = fuente.trimStart();
  while (resto.startsWith("//") || resto.startsWith("/*")) {
    const cierre = resto.startsWith("//") ? "\n" : "*/";
    const fin = resto.indexOf(cierre, 2);
    if (fin === -1) return false;
    resto = resto.slice(fin + cierre.length).trimStart();
  }
  return resto.startsWith('"use client"') || resto.startsWith("'use client'");
}

/**
 * Los componentes de cliente que una página trae desde el servidor: los que Next pone en el JS de
 * arranque de la ruta aunque la página no los pinte. No sigue adentro de cada uno, porque ahí una
 * acción de servidor es solo una referencia y no trae lo que importa.
 */
function componentesDeCliente(pagina: string): string[] {
  const visto = new Set([normalize(pagina)]);
  const cola = [...visto];
  const salida: string[] = [];
  while (cola.length > 0) {
    const actual = cola.shift()!;
    const fuente = readFileSync(actual, "utf8");
    if (esDeCliente(fuente)) {
      salida.push(actual);
      continue;
    }
    for (const spec of dependencias(fuente)) {
      const destino = resolver(actual, spec);
      if (destino && !visto.has(destino)) {
        visto.add(destino);
        cola.push(destino);
      }
    }
  }
  return salida;
}

const BARRELS = readdirSync(join(RAIZ, "modules"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => join(RAIZ, "modules", d.name, "index.ts"))
  .filter((p) => existsSync(p));

describe("los barrels de módulo no arrastran el núcleo de gráficos", () => {
  it("hay barrels que revisar (si no, cambió la estructura y esta prueba no mira nada)", () => {
    expect(BARRELS.length).toBeGreaterThanOrEqual(5);
    expect(BARRELS).toContain(normalize("src/modules/financial-base/index.ts"));
  });

  it("financial-base no llega a gráficos: lo importan decenas de componentes de cliente", () => {
    const camino = caminoAGraficos("src/modules/financial-base/index.ts");
    expect(
      camino,
      camino
        ? `llega a gráficos por:\n  ${camino.join("\n  → ")}\nUn componente con gráficos compartido va en src/components/shared/, no en el barrel.`
        : "",
    ).toBeNull();
  });

  it("la lista de barrels que SÍ llegan no crece (trinquete)", () => {
    // Estos ya llegaban antes de #1007 (por `growth-view`, `dashboard-view`, `rich-life-dashboard`)
    // y su costo está medido en `qa/presupuesto-peso.json`. El recorrido es estático y no distingue
    // servidor de cliente, así que varios llegan solo por una acción de servidor: sobreestima, a
    // propósito. La regla es que la lista no crezca; si uno deja de llegar, se borra de acá.
    const CONOCIDOS = [
      "actions",
      "assistant",
      "control",
      "dashboard",
      "rich-life",
      "setup",
      "wealth",
    ];
    const llegan = BARRELS.filter((b) => caminoAGraficos(b) !== null)
      .map((b) => b.split(/[\\/]/).at(-2)!)
      .sort();
    expect(llegan).toEqual(CONOCIDOS);
  });

  it("el detector SÍ ve un componente con gráficos (no pasa en vacío)", () => {
    const camino = caminoAGraficos("src/components/shared/ritmo-del-mes.tsx");
    expect(camino).not.toBeNull();
    expect(esGraficoPesado(camino!.at(-1)!)).toBe(true);
  });

  it("los `import type` no cuentan: se borran al compilar", () => {
    expect(dependencias('import type { A } from "@/x";\nimport { b } from "@/y";')).toEqual([
      "@/y",
    ]);
    expect(dependencias('export type { A } from "./x";\nexport { b } from "./y";')).toEqual([
      "./y",
    ]);
  });
});

describe("/m/perfil no arrastra otros módulos", () => {
  const PAGINA = "src/app/(mobile)/m/(app)/perfil/page.tsx";
  const deModulos = (pagina: string) =>
    componentesDeCliente(pagina).filter((c) => c.startsWith(normalize("src/modules/")));

  it("del servidor solo le llegan componentes de la cuenta", () => {
    // Una lectura importada del barrel `assistant` sumaba unos 240 kB: sus acciones importan los
    // barrels de Control y Patrimonio. Los servicios se importan de su archivo.
    const ajenos = deModulos(PAGINA).filter(
      (c) => !c.startsWith(normalize("src/modules/account/")),
    );
    expect(ajenos).toEqual([]);
  });

  it("el recorrido ve los componentes de la página (no pasa en vacío)", () => {
    expect(componentesDeCliente(PAGINA)).toContain(
      normalize("src/app/(mobile)/m/(app)/perfil/configuracion-manager.tsx"),
    );
    // Una página de Patrimonio, que sí los trae.
    expect(deModulos("src/app/(mobile)/m/(app)/inversiones/page.tsx")).not.toEqual([]);
  });
});
