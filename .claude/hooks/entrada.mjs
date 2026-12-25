/** Lectura de la entrada de un hook (JSON por stdin) y salida en el formato de Claude Code. */
import { readFileSync } from "node:fs";

export function leerEntrada() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

export function responderPreToolUse(d) {
  if (!d) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: d.decision,
        permissionDecisionReason: `CARTERA+ · ${d.motivo}`,
      },
    }),
  );
}
