#!/usr/bin/env node
/**
 * Presupuesto de peso (F5 del rediseño): mide el JavaScript de arranque de cada ruta sobre el
 * build de producción y falla si alguna pasa de su tope (`qa/presupuesto-peso.json`).
 *
 *   node scripts/ci/presupuesto-peso.mjs            # comprueba
 *   node scripts/ci/presupuesto-peso.mjs --medir    # solo imprime la tabla (para proponer topes)
 *
 * Mide el ARTEFACTO, no el código: lee `.next` después de `next build`. Si `.next` no está, o una
 * ruta no se puede medir, falla diciéndolo — nunca pasa por ausencia.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { chunksDeEntrada, evaluarPresupuesto, rutaPublica } from "../qa/peso.mjs";

const RAIZ = process.cwd();
const NEXT = path.join(RAIZ, ".next");
const soloMedir = process.argv.includes("--medir");

function fallar(mensaje) {
  console.error(`::error::presupuesto de peso — ${mensaje}`);
  process.exit(1);
}

if (!existsSync(path.join(NEXT, "build-manifest.json")))
  fallar("no hay build de producción en .next (corré `npm run build` antes)");

const leerJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const arranque = leerJson(path.join(NEXT, "build-manifest.json")).rootMainFiles ?? [];
if (arranque.length === 0)
  fallar("el build no declara `rootMainFiles`: cambió el formato del manifiesto");

const paginas = Object.entries(leerJson(path.join(NEXT, "server", "app-paths-manifest.json")))
  .filter(([entrada]) => entrada.endsWith("/page"))
  .map(([entrada, archivo]) => ({ entrada, archivo }));
if (paginas.length === 0) fallar("el build no tiene páginas de `app/`");

const tamanos = new Map();
function gzip(chunk) {
  if (!tamanos.has(chunk)) {
    const p = path.join(NEXT, chunk);
    if (!existsSync(p)) fallar(`el manifiesto nombra ${chunk} y no está en .next`);
    tamanos.set(chunk, gzipSync(readFileSync(p), { level: 9 }).length);
  }
  return tamanos.get(chunk);
}

const medidas = {};
const sinMedir = [];
for (const { entrada, archivo } of paginas) {
  const manifiesto = path.join(
    NEXT,
    "server",
    archivo.replace(/\.js$/, "_client-reference-manifest.js"),
  );
  const chunks = existsSync(manifiesto) ? chunksDeEntrada(readFileSync(manifiesto, "utf8")) : null;
  if (!chunks) {
    sinMedir.push(entrada);
    continue;
  }
  const todos = new Set([...arranque, ...chunks]);
  medidas[rutaPublica(entrada)] = [...todos].reduce((s, c) => s + gzip(c), 0);
}
if (sinMedir.length > 0)
  fallar(`no se pudo medir ${sinMedir.length} ruta(s): ${sinMedir.slice(0, 5).join(", ")}`);

const archivoPresupuesto = path.join(RAIZ, "qa", "presupuesto-peso.json");
const presupuesto = existsSync(archivoPresupuesto)
  ? leerJson(archivoPresupuesto)
  : { porDefectoKb: Infinity, rutas: {} };
const r = evaluarPresupuesto(medidas, presupuesto);

const ancho = Math.max(...r.filas.map((f) => f.ruta.length));
console.log(`${"ruta".padEnd(ancho)}  ${"gzip".padStart(9)}  ${"tope".padStart(9)}  holgura`);
for (const f of r.filas) {
  console.log(
    `${f.ruta.padEnd(ancho)}  ${`${f.kb} kB`.padStart(9)}  ${`${f.topeKb} kB`.padStart(9)}${f.propio ? " " : "*"} ${f.excede ? `EXCEDE por ${-f.holguraKb} kB` : `${f.holguraKb} kB`}`,
  );
}
console.log("\n* tope por defecto. El peso es el JS de arranque de la ruta, en gzip.");

if (soloMedir) process.exit(0);
if (!existsSync(archivoPresupuesto)) fallar("falta qa/presupuesto-peso.json");
for (const f of r.excedidas)
  console.error(
    `::error::${f.ruta} pesa ${f.kb} kB y su tope es ${f.topeKb} kB. Si el aumento es intencionado, subí el tope en qa/presupuesto-peso.json en el mismo PR y decí por qué.`,
  );
for (const ruta of r.ausentes)
  console.error(
    `::error::qa/presupuesto-peso.json nombra ${ruta} y esa ruta no está en el build: ¿se renombró?`,
  );
process.exit(r.ok ? 0 : 1);
