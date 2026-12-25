#!/usr/bin/env node
/**
 * Stop · Cierre.
 * Cuando Claude da la tarea por terminada y hay cambios sin commit en código, corre el
 * typecheck, ESLint de los archivos tocados y los tres controles del diff. Si algo falla, no
 * deja cerrar y devuelve el resumen. Una sola vez por cierre (`stop_hook_active`), para que
 * un fallo ajeno al cambio no deje a la sesión en un ciclo.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { leerEntrada } from "./entrada.mjs";

const CODIGO = /\.(ts|tsx|mjs|js|css)$/;

export function archivosCambiados(cwd) {
  const g = (args) => execFileSync("git", args, { cwd, encoding: "utf8" }).split("\n").filter(Boolean);
  const set = new Set([...g(["diff", "--name-only", "--diff-filter=ACMR", "HEAD"]), ...g(["ls-files", "--others", "--exclude-standard"])]);
  return [...set].filter((f) => CODIGO.test(f) && existsSync(join(cwd, f)));
}

/** `correr(nombre, cmd, args)` → { ok, salida }. Se inyecta para poder probarlo. */
export function revisarCierre(cambiados, correr) {
  if (!cambiados.length) return null;
  const pasos = [["typecheck", "npm", ["run", "--silent", "typecheck"]]];
  const lint = cambiados.filter((f) => /\.(ts|tsx|mjs|js)$/.test(f));
  if (lint.length) pasos.push(["eslint", "npx", ["eslint", "--no-warn-ignored", ...lint]]);
  pasos.push(["calidad", "node", ["scripts/calidad/calidad.mjs", "--trabajo"]]);
  const fallas = [];
  for (const [nombre, cmd, args] of pasos) {
    const r = correr(nombre, cmd, args);
    if (!r.ok) fallas.push(`## ${nombre}\n${r.salida.trim().split("\n").slice(-25).join("\n")}`);
  }
  if (!fallas.length) return null;
  return {
    decision: "block",
    reason: `Antes de cerrar, CARTERA+ encontró fallas en lo que cambiaste:\n\n${fallas.join("\n\n")}`.slice(0, 6000),
  };
}

const principal = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
const e = principal ? leerEntrada() : {};
if (principal && !e.stop_hook_active) {
  const cwd = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
  try {
    const r = revisarCierre(archivosCambiados(cwd), (_n, cmd, args) => {
      const p = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 180_000 });
      return { ok: p.status === 0, salida: `${p.stdout ?? ""}${p.stderr ?? ""}` };
    });
    if (r) process.stdout.write(JSON.stringify(r));
  } catch {
    // Fuera de un repo git: el hook no opina.
  }
}
