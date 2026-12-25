#!/usr/bin/env node
/**
 * PreToolUse · Guardián de producción.
 * Niega lo que cambia producción o salta la protección de main; pide confirmación para
 * commits, pushes, merges, dependencias, líneas base visuales, archivos protegidos y
 * escrituras por MCP en Supabase, Vercel, Stripe o GitHub.
 */
import { leerEntrada, responderPreToolUse } from "./entrada.mjs";
import { decidirComando, decidirEscritura, decidirMcp } from "./reglas.mjs";

const e = leerEntrada();
const h = e.tool_name ?? "";
const i = e.tool_input ?? {};
let d = null;
if (h === "Bash") d = decidirComando(i.command ?? "");
else if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(h)) d = decidirEscritura(i.file_path ?? i.notebook_path ?? "");
else if (h.startsWith("mcp__")) d = decidirMcp(h);
responderPreToolUse(d);
