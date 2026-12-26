#!/usr/bin/env node
/**
 * Stop · Cierre.
 * Cuando Claude da la tarea por terminada y hay cambios sin commit en código, corre el
 * typecheck, ESLint de los archivos tocados y los tres controles del diff. Si algo falla, no
 * deja cerrar y devuelve el resumen. Una sola vez por cierre (`stop_hook_active`), para que
 * un fallo ajeno al cambio no deje a la sesión en un ciclo.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { leerEntrada } from "./entrada.mjs";

const CODIGO = /\.(ts|tsx|mjs|js|css)$/;

export function archivosCambiados(cwd) {
  const g = (args) => execFileSync("git", args, { cwd, encoding: "utf8" }).split("\n").filter(Boolean);
  const set = new Set([...g(["diff", "--name-only", "--diff-filter=ACMR", "HEAD"]), ...g(["ls-files", "--others", "--exclude-standard"])]);
  return [...set].filter((f) => CODIGO.test(f) && existsSync(join(cwd, f)));
}

/**
 * Los argumentos de Node de un script de package.json con la forma «node archivo.js …». Se lee de
 * ahí para no copiar el comando. Sin shell no hay quien interprete comillas ni `&&`: si algún día
 * el script los usa, se avisa en vez de adivinar.
 */
export function argumentosDeScript(cwd, nombre) {
  const script = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")).scripts?.[nombre];
  const [cmd, ...args] = (script ?? "").trim().split(/\s+/);
  if (cmd !== "node" || !args.length || /["'`$&|;<>\\%^]/.test(script))
    throw new Error(`el script «${nombre}» de package.json no tiene la forma «node archivo.js …»: ${script ?? "no existe"}`);
  return args;
}

/** El archivo JS de ESLint, según el `bin` de su propio package.json. */
function binDeEslint(cwd) {
  const pkg = createRequire(join(cwd, "package.json")).resolve("eslint/package.json");
  const { bin } = JSON.parse(readFileSync(pkg, "utf8"));
  return join(dirname(pkg), typeof bin === "string" ? bin : bin.eslint);
}

/**
 * Corre una herramienta sin shell. `motivo` viene solo si no llegó a terminar: no arrancó, la
 * cortó el tiempo o la mató una señal.
 */
export function ejecutar(cmd, args, { cwd, tope = 180_000 } = {}) {
  const p = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: tope });
  const salida = `${p.stdout ?? ""}${p.stderr ?? ""}`;
  if (p.error?.code === "ETIMEDOUT") return { ok: false, salida, motivo: `Se cortó por tiempo a los ${tope / 1000} s (ETIMEDOUT).` };
  if (p.error) return { ok: false, salida, motivo: `No se pudo correr: ${describir(p.error)}` };
  if (p.status === null) return { ok: false, salida, motivo: `Se cortó antes de terminar (señal ${p.signal}).` };
  return { ok: p.status === 0, salida, motivo: p.status && !salida.trim() ? `Salió con código ${p.status} sin decir por qué.` : undefined };
}

const describir = (err) => `${err.code ?? err.name}, ${err.message}`;

const bloquear = (fallas) => ({
  decision: "block",
  reason: `Antes de cerrar, CARTERA+ encontró fallas en lo que cambiaste:\n\n${fallas.join("\n\n")}`.slice(0, 6000),
});

/**
 * `correr(nombre, cmd, args)` → { ok, salida, motivo? }. Se inyecta para poder probarlo.
 *
 * Todo pasa por `process.execPath` con el archivo JS de la herramienta, nunca por npm ni npx: en
 * Windows son `.cmd`, y Node no los lanza sin shell (EINVAL, CVE-2024-27980). Con shell, una ruta
 * como `src/app/(mobile)` se rompe o abre una inyección.
 */
export function revisarCierre(cambiados, correr, cwd = process.cwd()) {
  if (!cambiados.length) return null;
  const pasos = [["typecheck", () => argumentosDeScript(cwd, "typecheck")]];
  const lint = cambiados.filter((f) => /\.(ts|tsx|mjs|js)$/.test(f));
  if (lint.length) pasos.push(["eslint", () => [binDeEslint(cwd), "--no-warn-ignored", ...lint]]);
  pasos.push(["calidad", () => ["scripts/calidad/calidad.mjs", "--trabajo"]]);
  const fallas = [];
  for (const [nombre, argumentos] of pasos) {
    let r;
    try {
      r = correr(nombre, process.execPath, argumentos());
    } catch (err) {
      // Una herramienta que no se encuentra no se saltea: bloquea y dice por qué.
      r = { ok: false, salida: "", motivo: `No se pudo correr: ${describir(err)}` };
    }
    if (r.ok) continue;
    const detalle = [r.motivo, r.salida.trim().split("\n").slice(-25).join("\n")].filter(Boolean).join("\n");
    fallas.push(`## ${nombre}\n${detalle || "Falló sin decir por qué."}`);
  }
  return fallas.length ? bloquear(fallas) : null;
}

const principal = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
const e = principal ? leerEntrada() : {};
if (principal && !e.stop_hook_active) {
  const cwd = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
  let r = null;
  try {
    r = revisarCierre(archivosCambiados(cwd), (_n, cmd, args) => ejecutar(cmd, args, { cwd }), cwd);
  } catch (err) {
    // Git respondió con error: fuera de un repo, el hook no opina. Si git ni arrancó, no se sabe
    // qué cambió: eso sí bloquea.
    if (typeof err.status !== "number") r = bloquear([`## git\nNo se pudo correr: ${describir(err)}`]);
  }
  if (r) process.stdout.write(JSON.stringify(r));
}
