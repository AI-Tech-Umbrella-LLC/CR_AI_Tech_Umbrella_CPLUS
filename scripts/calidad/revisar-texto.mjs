#!/usr/bin/env node
/**
 * Revisión léxica del texto que ve la persona (anti-AI-slop y escritura de la casa).
 *
 * Qué mira: el texto JSX, los atributos de texto y las cadenas de los archivos de interfaz
 * (`src/**\/*.tsx`) y de los módulos de textos (motores v2 de `/m/lib`, avisos y correos).
 * Qué no mira: comentarios, `className`, imports, rutas, logs, errores de desarrollo, pruebas
 * ni los prompts de `src/lib/ai` (los lee el modelo, no la persona).
 *
 * Qué NO marca nunca: ₡, $, %, −, ≈, decimales, rangos (1–3), «—» como «sin dato», un «·»
 * suelto, «…», comillas latinas «».
 */
import ts from "typescript";
import { pathToFileURL } from "node:url";
import {
  AVISO,
  BLOQUEA,
  argumentos,
  imprimir,
  leer,
  lineasAgregadas,
  resolverBase,
  todasLasLineas,
} from "./lib.mjs";

const COPIA_TS = [
  /^src\/app\/\(mobile\)\/m\/lib\/.+-v2\.ts$/,
  /^src\/lib\/rhythm\/nudge-copy\.ts$/,
  /^src\/lib\/(email|push|notifications)\/.+\.(ts|tsx)$/,
  /(^|\/)(copy|textos|mensajes|plantillas?)[^/]*\.ts$/,
];

export function alcanceTexto(archivo) {
  if (!archivo.startsWith("src/")) return false;
  if (/\.(test|spec)\.(ts|tsx)$/.test(archivo)) return false;
  if (archivo.startsWith("src/lib/ai/")) return false;
  if (/^src\/app\/(\([^)]+\)\/)?dev\//.test(archivo)) return false;
  if (archivo.endsWith(".tsx")) return true;
  return COPIA_TS.some((r) => r.test(archivo));
}

/** Atributos JSX cuyo valor nunca es texto para la persona. */
const ATRIBUTOS_TECNICOS = new Set(
  (
    "className class style href src srcSet id key type name role rel target method action " +
    "inputMode autoComplete enterKeyHint htmlFor form pattern accept d viewBox fill stroke xmlns " +
    "transform points strokeWidth strokeLinecap strokeLinejoin fillRule clipRule gradientUnits " +
    "offset stopColor x y x1 x2 y1 y2 cx cy r rx ry width height sizes loading decoding " +
    "crossOrigin referrerPolicy sandbox allow lang dir tabIndex variant size tone as icon " +
    "aria-controls aria-labelledby aria-describedby aria-hidden aria-live aria-current " +
    "aria-haspopup aria-expanded aria-pressed aria-selected aria-modal aria-orientation " +
    "prefetch scroll replace mode layout objectFit priority"
  ).split(" "),
);

const LLAMADAS_TECNICAS = /^(cn|clsx|cva|twMerge|require|import|fetch|redirect|revalidatePath|revalidateTag|t\.has|console\.\w+|logger\.\w+|log|warn|error|debug|captureException|captureMessage|querySelector|querySelectorAll|getElementById|matchMedia|addEventListener|removeEventListener|setAttribute|getAttribute|startsWith|endsWith|includes|split|replace|replaceAll|join|padStart|padEnd|localeCompare|toLocaleString|toLocaleDateString|Intl\.\w+|new Intl\.\w+)$/;

function textoDeLlamada(expr) {
  if (!expr) return "";
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return `${textoDeLlamada(expr.expression)}.${expr.name.text}`;
  return "";
}

function esContextoTecnico(nodo) {
  let hijo = nodo;
  let p = nodo.parent;
  while (p) {
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isImportTypeNode?.(p)) return true;
    if (ts.isLiteralTypeNode(p) || ts.isTypeNode?.(p)) return true;
    if (ts.isExpressionStatement(p) && ts.isStringLiteral(p.expression)) return true; // "use client"
    if (ts.isPropertyAssignment(p) && p.name === hijo) return true;
    if (ts.isElementAccessExpression(p) && p.argumentExpression === hijo) return true;
    if (ts.isJsxAttribute(p)) {
      const n = p.name.getText();
      return ATRIBUTOS_TECNICOS.has(n) || n.startsWith("data-") || /^on[A-Z]/.test(n);
    }
    if (ts.isCallExpression(p) || ts.isNewExpression(p)) {
      const n = textoDeLlamada(p.expression);
      if (ts.isNewExpression(p) && /Error$/.test(n)) return true;
      if (LLAMADAS_TECNICAS.test(n)) return true;
      if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression)) {
        const metodo = p.expression.name.text;
        if (LLAMADAS_TECNICAS.test(metodo)) return true;
      }
    }
    if (ts.isBinaryExpression(p) && /^(===|!==|==|!=)$/.test(p.operatorToken.getText())) return true;
    if (ts.isCaseClause(p) && p.expression === hijo) return true;
    if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p) || ts.isBlock(p) || ts.isSourceFile(p))
      return false;
    hijo = p;
    p = p.parent;
  }
  return false;
}

/** Los textos visibles de un archivo, con su línea inicial y final. */
export function extraerTextos(codigo, archivo = "x.tsx") {
  const kind = archivo.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(archivo, codigo, ts.ScriptTarget.Latest, true, kind);
  const res = [];
  const pos = (n) => ({
    linea: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1,
    lineaFin: sf.getLineAndCharacterOfPosition(n.getEnd()).line + 1,
  });
  const visitar = (n) => {
    if (ts.isJsxText(n)) {
      const t = n.text.replace(/\s+/g, " ").trim();
      if (t) res.push({ ...pos(n), texto: t });
    } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (n.text.trim() && !esContextoTecnico(n)) res.push({ ...pos(n), texto: n.text });
    } else if (ts.isTemplateExpression(n)) {
      if (!esContextoTecnico(n)) {
        const t = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(" {…} ");
        if (t.trim()) res.push({ ...pos(n), texto: t });
      }
    }
    ts.forEachChild(n, visitar);
  };
  visitar(sf);
  return res;
}

const PALABRA = (lista) =>
  new RegExp(`(?<![\\p{L}\\p{N}_])(${lista.join("|")})(?![\\p{L}\\p{N}_])`, "iu");

/** Formas de «tú» sin ambigüedad con la tercera persona ni con sustantivos. */
const TUTEO = PALABRA([
  "tienes", "puedes", "eres", "quieres", "sabes", "necesitas", "debes", "haces", "gastas",
  "ahorras", "usas", "prefieres", "piensas", "sientes", "tú", "contigo", "regístrate",
  "suscríbete", "inscríbete", "únete", "cuéntanos", "escríbenos", "contáctanos",
  "descúbrelo", "pruébalo", "conéctate", "olvídate", "anímate", "atrévete", "relájate",
  "organízate",
]);

const RELLENO = PALABRA(["lorem", "ipsum", "John Doe", "Jane Doe", "Fulano de Tal", "texto de ejemplo"]);
/** En mayúsculas exactas: «todo» en minúscula es español corriente. */
const MARCA_PENDIENTE = /(?<![\p{L}\p{N}_])(TODO|FIXME|TBD|XXX)(?![\p{L}\p{N}_])/u;

const FESTEJO = PALABRA([
  "increíble", "genial", "excelente", "felicidades", "felicitaciones", "bravo", "wow",
  "fantástico", "espectacular", "seguí así", "sigue así", "vas súper", "lo lograste",
  "sos lo máximo", "eres lo máximo", "brutal",
]);

const EMOJI = /\p{Extended_Pictographic}/u;
const NO_EMOJI = /[©®™↔-↙↩↪⌚⌛⏏⏩-⏳⏸-⏺]/u;
const FLECHA = /[→⟶➜➔➝➞↗↘⇢]/u;

/** Las reglas sobre un texto visible. */
export function revisarTexto(texto) {
  const h = [];
  const emojis = [...texto].filter((c) => EMOJI.test(c) && !NO_EMOJI.test(c));
  if (emojis.length) h.push({ nivel: BLOQUEA, regla: "emoji", detalle: emojis.join(" ") });
  const tu = TUTEO.exec(texto);
  if (tu) h.push({ nivel: BLOQUEA, regla: "tuteo", detalle: `«${tu[1]}»: la casa escribe con voseo` });
  const rel = RELLENO.exec(texto) ?? MARCA_PENDIENTE.exec(texto);
  if (rel) h.push({ nivel: BLOQUEA, regla: "relleno", detalle: `«${rel[1]}»` });
  const excl = texto.match(/¡[^!¡]*!/g) ?? [];
  const fest = excl.map((e) => FESTEJO.exec(e)).find(Boolean);
  if (fest) h.push({ nivel: BLOQUEA, regla: "festejo", detalle: `«${fest[1]}» con signos de exclamación` });
  if ((texto.match(/·/g) ?? []).length >= 2)
    h.push({ nivel: AVISO, regla: "separadores", detalle: "dos o más «·» en una cadena (E2-02)" });
  if (/\p{L}[\s\u00a0]+—[\s\u00a0]+\p{L}/u.test(texto))
    h.push({ nivel: AVISO, regla: "raya", detalle: "raya larga en medio de la prosa" });
  const fl = FLECHA.exec(texto);
  if (fl) h.push({ nivel: AVISO, regla: "flecha", detalle: `«${fl[0]}» decorativa` });
  return h;
}

/** Hallazgos de un archivo; `lineas` limita a las agregadas (null = todas). */
export function revisarArchivoTexto(archivo, codigo, lineas = null) {
  const out = [];
  for (const t of extraerTextos(codigo, archivo)) {
    if (lineas) {
      let toca = false;
      for (let n = t.linea; n <= t.lineaFin; n++) if (lineas.has(n)) toca = true;
      if (!toca) continue;
    }
    for (const r of revisarTexto(t.texto)) out.push({ archivo, linea: t.linea, ...r });
  }
  return out;
}

export function revisarRepoTexto({ cwd = process.cwd(), base = null, trabajo = false, todo = false, rutas = [] } = {}) {
  const mapa = todo ? todasLasLineas({ cwd }) : lineasAgregadas({ cwd, base: resolverBase(base, cwd), trabajo, rutas });
  const out = [];
  for (const [archivo, lineas] of mapa) {
    if (!alcanceTexto(archivo)) continue;
    const codigo = leer(cwd, archivo);
    if (codigo == null) continue;
    out.push(...revisarArchivoTexto(archivo, codigo, todo ? null : new Set(lineas.keys())));
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const a = argumentos();
  process.exitCode = imprimir("Texto visible", revisarRepoTexto(a), a);
}
