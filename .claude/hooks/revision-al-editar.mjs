#!/usr/bin/env node
/**
 * PostToolUse · Revisión al editar.
 * Después de que Claude edita un archivo, revisa solo las líneas nuevas de ese archivo
 * (contra HEAD): texto visible, tokens e información sensible. Lo que bloquea vuelve a Claude
 * como hallazgo para que lo corrija; los avisos vuelven como contexto. No deshace la edición.
 */
import { relative } from "node:path";
import { pathToFileURL } from "node:url";
import { lineasAgregadas } from "../../scripts/calidad/lib.mjs";
import { revisarRepoSecretos } from "../../scripts/calidad/revisar-secretos.mjs";
import { revisarRepoTexto } from "../../scripts/calidad/revisar-texto.mjs";
import { revisarRepoTokens } from "../../scripts/calidad/revisar-tokens.mjs";
import { leerEntrada } from "./entrada.mjs";

export function revisarEdicion(cwd, archivo) {
  const opts = { cwd, trabajo: true, rutas: [archivo] };
  return [...revisarRepoTexto(opts), ...revisarRepoTokens(opts), ...revisarRepoSecretos(opts)];
}

export function respuestaEdicion(hallazgos) {
  if (!hallazgos.length) return null;
  const linea = (h) => `- ${h.archivo}:${h.linea} [${h.nivel}] ${h.regla}: ${h.detalle}`;
  const bloquean = hallazgos.filter((h) => h.nivel === "BLOQUEA");
  if (bloquean.length) {
    return {
      decision: "block",
      reason: `Controles de CARTERA+: corregí esto antes de seguir (doc 16).\n${hallazgos.map(linea).join("\n")}`,
    };
  }
  return {
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext: `Avisos de CARTERA+ (no bloquean; revisalos):\n${hallazgos.map(linea).join("\n")}`,
    },
  };
}

const principal = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
const e = principal ? leerEntrada() : {};
const cwd = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
const ruta = e.tool_input?.file_path ?? "";
if (principal && ruta) {
  const archivo = relative(cwd, ruta);
  if (!archivo.startsWith("..")) {
    try {
      lineasAgregadas({ cwd, trabajo: true, rutas: [archivo] }); // valida que sea un repo
      const r = respuestaEdicion(revisarEdicion(cwd, archivo));
      if (r) process.stdout.write(JSON.stringify(r));
    } catch {
      // Fuera de un repo git o archivo ilegible: el hook no opina.
    }
  }
}
