#!/usr/bin/env node
/**
 * PreToolUse · Guardián de secretos.
 * Niega leer o escribir `.env*` (salvo `.env.example`), llaves y certificados, y escribir
 * contenido con forma de secreto. Los datos personales los revisa el hook de edición.
 */
import { leerEntrada, responderPreToolUse } from "./entrada.mjs";
import { decidirSecretos } from "./reglas.mjs";

const e = leerEntrada();
responderPreToolUse(decidirSecretos(e.tool_name ?? "", e.tool_input ?? {}));
