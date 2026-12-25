#!/usr/bin/env node
/**
 * Corre los tres controles del diff: texto visible, tokens de diseño e información sensible.
 *
 *   node scripts/calidad/calidad.mjs                 # local: la rama contra main + lo sin commit
 *   node scripts/calidad/calidad.mjs --base HEAD^1   # CI de un PR (merge commit)
 *   node scripts/calidad/calidad.mjs --trabajo       # solo lo que está sin commit
 *   node scripts/calidad/calidad.mjs --todo          # informe del árbol entero (no bloquea)
 *
 * Sale con 1 si algún control bloquea.
 */
import { argumentos, imprimir } from "./lib.mjs";
import { revisarRepoSecretos } from "./revisar-secretos.mjs";
import { revisarRepoTexto } from "./revisar-texto.mjs";
import { revisarRepoTokens } from "./revisar-tokens.mjs";

const a = argumentos();
let salida = 0;
for (const [nombre, fn] of [
  ["Texto visible", revisarRepoTexto],
  ["Tokens de diseño", revisarRepoTokens],
  ["Información sensible", revisarRepoSecretos],
]) {
  salida = Math.max(salida, imprimir(nombre, fn(a), a));
}
process.exitCode = salida;
