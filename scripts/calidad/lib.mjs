/**
 * Utilidades compartidas de los controles de calidad de CARTERA+ Experience 2.0.
 *
 * Los controles revisan por defecto solo las líneas que AGREGA un cambio: lo heredado no
 * bloquea (los mockups se refinan por E2-02), pero nada nuevo entra con el mismo defecto.
 * Con `--todo` se revisa el árbol entero como informe, sin bloquear.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const BLOQUEA = "BLOQUEA";
export const AVISO = "AVISO";

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** Lee un diff unificado con -U0 y devuelve Map<archivo, Map<línea, texto>> de lo agregado. */
export function parsearDiff(diff) {
  const agregadas = new Map();
  let archivo = null;
  let linea = 0;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+++ ")) {
      const ruta = l.slice(4).trim();
      archivo = ruta === "/dev/null" ? null : ruta.replace(/^b\//, "");
      if (archivo && !agregadas.has(archivo)) agregadas.set(archivo, new Map());
      continue;
    }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (h) {
      linea = Number(h[1]);
      continue;
    }
    if (!archivo) continue;
    if (l.startsWith("+")) {
      agregadas.get(archivo).set(linea, l.slice(1));
      linea += 1;
    } else if (l.startsWith(" ")) {
      linea += 1;
    }
  }
  return agregadas;
}

function fusionar(destino, origen) {
  for (const [archivo, lineas] of origen) {
    if (!destino.has(archivo)) destino.set(archivo, new Map());
    for (const [n, t] of lineas) destino.get(archivo).set(n, t);
  }
}

export function esBinario(ruta) {
  try {
    if (statSync(ruta).size > 2 * 1024 * 1024) return true;
    return readFileSync(ruta).subarray(0, 8000).includes(0);
  } catch {
    return true;
  }
}

/**
 * Las líneas agregadas.
 * - `base`: commit contra el que se compara lo comprometido (`HEAD^1` en el CI de un PR).
 * - `trabajo`: además, lo que está sin commit (y los archivos nuevos sin seguimiento).
 * - `rutas`: limita a esos archivos.
 */
export function lineasAgregadas({ cwd = process.cwd(), base = null, trabajo = false, rutas = [] } = {}) {
  const res = new Map();
  const filtro = rutas.length ? ["--", ...rutas] : [];
  const opts = ["diff", "-U0", "--no-color", "--no-ext-diff", "--diff-filter=ACMR"];
  if (base) fusionar(res, parsearDiff(git([...opts, `${base}`, "HEAD", ...filtro], cwd)));
  if (trabajo) {
    fusionar(res, parsearDiff(git([...opts, "HEAD", ...filtro], cwd)));
    const nuevos = git(["ls-files", "--others", "--exclude-standard", ...filtro], cwd)
      .split("\n")
      .filter(Boolean);
    for (const archivo of nuevos) {
      const abs = join(cwd, archivo);
      if (!existsSync(abs) || esBinario(abs)) continue;
      const m = new Map();
      readFileSync(abs, "utf8")
        .split("\n")
        .forEach((t, i) => m.set(i + 1, t));
      res.set(archivo, m);
    }
  }
  return res;
}

/** Todas las líneas de los archivos versionados (modo informe). */
export function todasLasLineas({ cwd = process.cwd() } = {}) {
  const res = new Map();
  for (const archivo of git(["ls-files"], cwd).split("\n").filter(Boolean)) {
    const abs = join(cwd, archivo);
    if (!existsSync(abs) || esBinario(abs)) continue;
    const m = new Map();
    readFileSync(abs, "utf8")
      .split("\n")
      .forEach((t, i) => m.set(i + 1, t));
    res.set(archivo, m);
  }
  return res;
}

export function leer(cwd, archivo) {
  try {
    return readFileSync(join(cwd, archivo), "utf8");
  } catch {
    return null;
  }
}

/** Argumentos comunes: --base X, --trabajo, --todo, --json, y rutas sueltas. */
export function argumentos(argv = process.argv.slice(2)) {
  const a = { base: null, trabajo: false, todo: false, json: false, rutas: [] };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--base") a.base = argv[++i];
    else if (x === "--trabajo") a.trabajo = true;
    else if (x === "--todo") a.todo = true;
    else if (x === "--json") a.json = true;
    else a.rutas.push(x);
  }
  if (!a.base && !a.trabajo && !a.todo) {
    // Por defecto, en local: la rama contra main más lo que está sin commit.
    a.base = process.env.CALIDAD_BASE || "origin/main";
    a.trabajo = true;
  }
  return a;
}

export function resolverBase(base, cwd = process.cwd()) {
  if (!base) return null;
  if (base.startsWith("HEAD")) return base;
  try {
    return git(["merge-base", base, "HEAD"], cwd).trim();
  } catch {
    return base;
  }
}

export function imprimir(nombre, hallazgos, { json = false, todo = false } = {}) {
  if (json) {
    process.stdout.write(JSON.stringify({ control: nombre, hallazgos }) + "\n");
  } else {
    const b = hallazgos.filter((h) => h.nivel === BLOQUEA).length;
    const av = hallazgos.length - b;
    for (const h of hallazgos) {
      console.log(`${h.archivo}:${h.linea}  [${h.nivel}] ${h.regla}: ${h.detalle}`);
    }
    console.log(`${nombre}: ${b} bloquean, ${av} avisos${todo ? " (informe: no bloquea)" : ""}.`);
  }
  const bloquea = hallazgos.some((h) => h.nivel === BLOQUEA);
  return todo ? 0 : bloquea ? 1 : 0;
}
