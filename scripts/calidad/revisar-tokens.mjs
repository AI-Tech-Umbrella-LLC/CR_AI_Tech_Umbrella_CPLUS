#!/usr/bin/env node
/**
 * Cumplimiento de tokens de diseño.
 *
 * Bloquea, en código v2, un color suelto (hex, rgb, hsl, oklch) o una fuente fija: el color y
 * la tipografía salen de los tokens (`cartera.css` → `mockup-v2.css`, `tokens.css`). Fuera de
 * v2 lo mismo es aviso. Definir un token (`--nombre: #…`) nunca se marca, ni los archivos que
 * los definen ni los que necesitan colores literales por plataforma (imágenes OG, correos).
 */
import { pathToFileURL } from "node:url";
import {
  AVISO,
  BLOQUEA,
  argumentos,
  imprimir,
  lineasAgregadas,
  resolverBase,
  todasLasLineas,
} from "./lib.mjs";

const DEFINEN_TOKENS = [
  /^src\/styles\/tokens\.css$/,
  /^src\/app\/globals\.css$/,
  /^src\/app\/\(mobile\)\/m\/mockup-v2(-vivo)?\.css$/,
  // Generadas desde los mockups (portar-mockup.mjs): definen tokens, no los usan sueltos.
  /^src\/app\/\(mobile\)\/m\/(direccion-c|tokens-semanticos)-v2\.css$/,
  /^src\/components\/charts\/core\/theme\.ts$/,
  /^src\/lib\/email\//,
  /(^|\/)(opengraph-image|twitter-image|icon|apple-icon)\.tsx$/,
  /^src\/app\/manifest\.(ts|json)$/,
];

const V2 = [
  /^src\/app\/\(mobile\)\/m\/components\/v2\//,
  /^src\/app\/\(mobile\)\/m\/lib\//,
  /^src\/app\/\(web-v2\)\//,
  /\/v2\//,
  /-v2\.(tsx|ts|css)$/,
];

export function alcanceTokens(archivo) {
  if (!archivo.startsWith("src/")) return false;
  if (!/\.(css|tsx|ts)$/.test(archivo)) return false;
  if (/\.(test|spec)\.(ts|tsx)$/.test(archivo)) return false;
  return !DEFINEN_TOKENS.some((r) => r.test(archivo));
}

export const esV2 = (archivo) => V2.some((r) => r.test(archivo));

function sinComentarios(linea) {
  return linea.replace(/\/\*.*?\*\//g, "").replace(/(^|\s)\/\/.*$/, "$1");
}

/** Reglas sobre una línea. */
export function revisarLineaTokens(linea, archivo) {
  const l = sinComentarios(linea);
  const css = archivo.endsWith(".css");
  const h = [];
  const defineToken = /^\s*--[\w-]+\s*:/.test(l);
  if (!defineToken) {
    const hex = css
      ? /:[^;{}]*?(?<![\w&-])(#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4}))(?![\w-])/.exec(l.replace(/url\([^)]*\)/g, ""))
      : /(["'`]\s*|:\s*)#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6})(?![\w-])/.exec(l) ??
        /(color|background|fill|stroke|border|shadow|outline)\w*["']?\s*[:=]\s*\{?\s*["'`][^"'`]*#[0-9a-fA-F]{3,4}(?![\w-])/i.exec(l);
    if (hex) h.push({ regla: "color-suelto", detalle: (/#[0-9a-fA-F]{3,8}/.exec(hex[0]) ?? [hex[0]])[0] });
    const fn = /\b(rgba?|hsla?|oklch|oklab|lab|lch)\(\s*[\d.]/.exec(l);
    if (fn) h.push({ regla: "color-suelto", detalle: `${fn[1]}(…) con valores fijos` });
    const fuente = css
      ? /font-family\s*:\s*(?!\s*(var\(|inherit|initial|unset|revert))[^;]+/.exec(l)
      : /fontFamily\s*:\s*["'`](?!var\()[^"'`]+/.exec(l);
    if (fuente) h.push({ regla: "fuente-fija", detalle: fuente[0].trim() });
  }
  const nivel = esV2(archivo) ? BLOQUEA : AVISO;
  const out = h.map((x) => ({ nivel, ...x }));
  if (/text-transform\s*:\s*uppercase|textTransform\s*:\s*["']uppercase/.test(l))
    out.push({ nivel: AVISO, regla: "ceja-mayusculas", detalle: "mayúsculas por CSS: confirmar que no es una ceja innecesaria" });
  return out;
}

export function revisarRepoTokens({ cwd = process.cwd(), base = null, trabajo = false, todo = false, rutas = [] } = {}) {
  const mapa = todo ? todasLasLineas({ cwd }) : lineasAgregadas({ cwd, base: resolverBase(base, cwd), trabajo, rutas });
  const out = [];
  for (const [archivo, lineas] of mapa) {
    if (!alcanceTokens(archivo)) continue;
    for (const [n, t] of lineas) for (const r of revisarLineaTokens(t, archivo)) out.push({ archivo, linea: n, ...r });
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const a = argumentos();
  process.exitCode = imprimir("Tokens de diseño", revisarRepoTokens(a), a);
}
