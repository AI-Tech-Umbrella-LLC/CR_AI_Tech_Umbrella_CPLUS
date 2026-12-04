/**
 * Porta `docs/cartera-plus-redesign/mockups/cartera.css` —la hoja de estilos de los 22 mockups
 * aprobados— a la hoja que usa `/m` v2. Decisión 20: la app queda tal cual los mockups, así que
 * los estilos NO se reescriben a mano: se copian con tres cambios mecánicos, y una prueba
 * (`tests/unit/mockup-v2-css.test.ts`) exige que el archivo de la app sea exactamente la salida
 * de esta función. Si el mockup cambia, se vuelve a generar; si alguien edita el porte a mano,
 * la prueba lo dice.
 *
 * Los tres cambios, y por qué cada uno:
 *
 *  1. **Prefijo `mk-` en cada clase.** El mockup usa nombres cortos (`.card`, `.row`, `.chip`,
 *     `.btn`, `.seg`, `.r`) que chocan con `globals.css` y con las utilidades de Tailwind. Una
 *     hoja solo defiende lo que declara: sin prefijo, lo que el mockup deja por defecto lo
 *     rellenaría otra hoja (lección de la landing, pagada tres veces).
 *  2. **Tipografías por variable.** `next/font` no expone «Manrope» con ese nombre sino con una
 *     familia generada; el nombre literal caería en la fuente de respaldo.
 *  3. **Tema oscuro por `data-theme`.** El mockup lo activa con `.ph.dark`; la app, con
 *     `data-theme="dark"` en `<html>` o en el shell. Se conservan las dos formas.
 *
 * Nada más: ni un valor, ni una declaración, ni el orden.
 *
 *   node scripts/design/portar-mockup.mjs            # escribe el archivo de la app (ya formateado)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const ORIGEN = "docs/cartera-plus-redesign/mockups/cartera.css";
export const DESTINO = "src/app/(mobile)/m/mockup-v2.css";
export const PREFIJO = "mk-";

const FUENTES = [
  [/"Space Mono"/g, 'var(--font-space-mono), "Space Mono"'],
  [/\bManrope\b/g, "var(--font-manrope), Manrope"],
  [/\bSora\b/g, "var(--font-sora), Sora"],
];

const CABECERA = `/* GENERADO por scripts/design/portar-mockup.mjs — NO EDITAR A MANO.
   Es docs/cartera-plus-redesign/mockups/cartera.css (los mockups aprobados, decisión 20) con
   tres cambios mecánicos: prefijo «${PREFIJO}» en cada clase, tipografías por variable de next/font
   y tema oscuro también por data-theme. Para cambiar un estilo se cambia el mockup y se
   vuelve a generar. Lo que una pantalla viva necesita y un artboard no (ancho fluido,
   desplazamiento, áreas seguras) va en mockup-v2-vivo.css. */
`;

/** Prefija las clases de UN selector. Solo toca `.nombre` (letra después del punto). */
function prefijarSelector(selector) {
  return selector.replace(/\.([A-Za-z][\w-]*)/g, `.${PREFIJO}$1`);
}

/**
 * El tema oscuro: el mockup lo activa con `.ph.dark`; la app, con `data-theme="dark"` en `<html>`
 * o en el shell. Cada selector que dependa del tema gana sus dos formas de la app, sin perder la
 * del mockup.
 */
export const TEMA_MOCKUP = `.${PREFIJO}ph.${PREFIJO}dark`;
export const TEMAS_APP = [`[data-theme="dark"] .${PREFIJO}ph`, `.${PREFIJO}ph[data-theme="dark"]`];

function conTemaDeLaApp(selectores) {
  if (!selectores.includes(TEMA_MOCKUP)) return selectores;
  return selectores
    .split(",")
    .flatMap((sel) =>
      sel.includes(TEMA_MOCKUP)
        ? [sel, ...TEMAS_APP.map((forma) => sel.replace(TEMA_MOCKUP, forma))]
        : [sel],
    )
    .join(",");
}

/**
 * Recorre la hoja separando selectores de declaraciones. Un bloque cuyo preludio empieza con `@`
 * (`@media`, `@keyframes`) no es un selector: se copia tal cual y se sigue adentro. Dentro de
 * `@keyframes` los «selectores» son porcentajes y no llevan clases, así que el prefijado no los toca.
 */
export function portarMockupCss(css) {
  let salida = "";
  let preludio = "";
  let i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const fin = css.indexOf("*/", i + 2);
      const hasta = fin === -1 ? css.length : fin + 2;
      // Los comentarios pasan intactos, estén donde estén.
      if (preludio.trim() === "") {
        salida += preludio + css.slice(i, hasta);
        preludio = "";
      } else preludio += css.slice(i, hasta);
      i = hasta;
      continue;
    }
    if (c === "{") {
      const esRegla = !preludio.trim().startsWith("@");
      if (esRegla) {
        // Una regla: selector prefijado + declaraciones copiadas hasta su `}`.
        const fin = css.indexOf("}", i);
        if (fin === -1) throw new Error("llave sin cerrar en el mockup");
        let declaraciones = css.slice(i, fin + 1);
        for (const [de, a] of FUENTES) declaraciones = declaraciones.replace(de, a);
        salida += conTemaDeLaApp(prefijarSelector(preludio)) + declaraciones;
        preludio = "";
        i = fin + 1;
        continue;
      }
      // Un bloque `@…`: el preludio pasa igual y se sigue por dentro.
      salida += preludio + "{";
      preludio = "";
      i += 1;
      continue;
    }
    if (c === "}") {
      salida += preludio + "}";
      preludio = "";
      i += 1;
      continue;
    }
    preludio += c;
    i += 1;
  }
  return CABECERA + salida + preludio;
}

/** Las clases que define una hoja (para comprobar que el porte no perdió ninguna). */
export function clasesDe(css) {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const clases = new Set();
  // Solo lo que está en posición de selector: antes de una `{`.
  for (const m of sinComentarios.matchAll(/(^|[}{])([^{}]*)\{/g)) {
    if (m[2].trim().startsWith("@")) continue;
    for (const c of m[2].matchAll(/\.([A-Za-z][\w-]*)/g)) clases.add(c[1]);
  }
  return clases;
}

/**
 * El archivo de la app, tal como se commitea: el porte pasado por Prettier con la configuración
 * del repo (CI exige `prettier --check` sobre `src`). El formato no cambia ni un valor.
 */
export async function generarMockupV2() {
  const prettier = await import("prettier");
  const opciones = (await prettier.resolveConfig(DESTINO)) ?? {};
  return prettier.format(portarMockupCss(readFileSync(ORIGEN, "utf8")), {
    ...opciones,
    parser: "css",
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(DESTINO, await generarMockupV2());
  console.log(`${DESTINO} generado desde ${ORIGEN}`);
}
