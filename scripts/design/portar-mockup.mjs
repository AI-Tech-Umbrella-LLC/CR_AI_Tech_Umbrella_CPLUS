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

/**
 * Experience 2.0 (M5 · paso 14): dos hojas más salen del mismo porte, con los mismos tres cambios.
 *  - La dirección C (E2-04 y E2-05): la capa aprobada en el lienzo. En el mockup se activa con
 *    `.ph.dirc`; en la app, con `data-direccion="c"` en `<html>` (bandera NEXT_PUBLIC_DIRECCION_C).
 *    Sin ese atributo no aplica nada: producción no cambia hasta que se porte cada pantalla.
 *  - Los tokens semánticos: nombres por función para lo que las hojas escriben suelto, con los
 *    valores de hoy.
 */
export const HOJAS = [
  {
    origen: "docs/cartera-plus-redesign/mockups/direccion-c.css",
    destino: "src/app/(mobile)/m/direccion-c-v2.css",
  },
  {
    origen: "docs/cartera-plus-redesign/mockups/tokens-semanticos.css",
    destino: "src/app/(mobile)/m/tokens-semanticos-v2.css",
  },
];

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

/**
 * La dirección C: `.ph.dirc` (y `.ph.dirc.dark`) en el mockup; en la app, el atributo de `<html>`.
 * Cada selector que dependa de la dirección gana sus formas de la app, sin perder la del mockup.
 */
export const DIRECCION_MOCKUP = `.${PREFIJO}ph.${PREFIJO}dirc`;
export const DIRECCION_OSCURA_MOCKUP = `.${PREFIJO}ph.${PREFIJO}dirc.${PREFIJO}dark`;
export const DIRECCION_APP = `[data-direccion="c"] .${PREFIJO}ph`;
export const DIRECCION_OSCURA_APP = [
  `[data-direccion="c"][data-theme="dark"] .${PREFIJO}ph`,
  `[data-direccion="c"] .${PREFIJO}ph[data-theme="dark"]`,
];

/**
 * «Reducir transparencia» del lado de la app (Experience 2.0, M5 · PR 5). WebKit no soporta
 * `prefers-reduced-transparency`, así que en el iPhone la media query no llega nunca. Las dos
 * marcas del `<html>` la reemplazan: el ajuste de la app (`data-reducir-transparencia`) y el
 * puente iOS, que lee la preferencia del sistema (`data-sistema-sin-transparencia`).
 */
export const SIN_TRANSPARENCIA_APP =
  ":is([data-reducir-transparencia], [data-sistema-sin-transparencia])";
export const MEDIA_SIN_TRANSPARENCIA =
  /^@media\s*\(\s*prefers-reduced-transparency\s*:\s*reduce\s*\)/;

/**
 * El mismo selector colgado de las marcas del `<html>`. Si ya empieza con atributos del `<html>`
 * (`[data-direccion="c"] .mk-ph`), la marca se suma a ese mismo elemento; si no, se antepone `html`.
 */
export function conTransparenciaDeLaApp(selectores) {
  return selectores
    .split(",")
    .map((sel) => {
      const limpio = sel.trim();
      const atributos = /^((?:\[[^\]]+\])+)/.exec(limpio);
      if (atributos)
        return `${atributos[1]}${SIN_TRANSPARENCIA_APP}${limpio.slice(atributos[1].length)}`;
      return `html${SIN_TRANSPARENCIA_APP} ${limpio}`;
    })
    .join(",\n");
}

function conDireccionDeLaApp(selectores) {
  if (!selectores.includes(DIRECCION_MOCKUP)) return selectores;
  return selectores
    .split(",")
    .flatMap((sel) => {
      if (sel.includes(DIRECCION_OSCURA_MOCKUP))
        return [sel, ...DIRECCION_OSCURA_APP.map((f) => sel.replace(DIRECCION_OSCURA_MOCKUP, f))];
      if (sel.includes(DIRECCION_MOCKUP))
        return [sel, sel.replace(DIRECCION_MOCKUP, DIRECCION_APP)];
      return [sel];
    })
    .join(",");
}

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
export function portarMockupCss(css, cabecera = CABECERA) {
  let salida = "";
  let preludio = "";
  let i = 0;
  // Los bloques `@…` abiertos y, para el de «sin transparencia», las reglas que se repiten afuera.
  const abiertos = [];
  let sinTransparencia = null;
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
        const selectores = conDireccionDeLaApp(conTemaDeLaApp(prefijarSelector(preludio)));
        salida += selectores + declaraciones;
        if (sinTransparencia)
          sinTransparencia.push(conTransparenciaDeLaApp(selectores) + declaraciones);
        preludio = "";
        i = fin + 1;
        continue;
      }
      // Un bloque `@…`: el preludio pasa igual y se sigue por dentro.
      const esSinTransparencia = MEDIA_SIN_TRANSPARENCIA.test(preludio.trim());
      abiertos.push(esSinTransparencia);
      if (esSinTransparencia) sinTransparencia = [];
      salida += preludio + "{";
      preludio = "";
      i += 1;
      continue;
    }
    if (c === "}") {
      salida += preludio + "}";
      // Al cerrar «sin transparencia», sus reglas se repiten afuera colgadas de las marcas del <html>.
      if (abiertos.pop() && sinTransparencia) {
        salida += "\n" + sinTransparencia.join("\n");
        sinTransparencia = null;
      }
      preludio = "";
      i += 1;
      continue;
    }
    preludio += c;
    i += 1;
  }
  return cabecera + salida + preludio;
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
  return generarHoja(ORIGEN, DESTINO, CABECERA);
}

/** La cabecera de una hoja generada que no es cartera.css: dice de dónde sale. */
export function cabeceraDe(origen) {
  return `/* GENERADO por scripts/design/portar-mockup.mjs — NO EDITAR A MANO.
   Es ${origen} con los mismos cambios mecánicos que cartera.css: prefijo «${PREFIJO}», tipografías
   por variable de next/font, tema oscuro también por data-theme y dirección C también por
   data-direccion="c". Para cambiar un estilo se cambia el mockup y se vuelve a generar. */
`;
}

async function generarHoja(origen, destino, cabecera) {
  const prettier = await import("prettier");
  const opciones = (await prettier.resolveConfig(destino)) ?? {};
  return prettier.format(portarMockupCss(readFileSync(origen, "utf8"), cabecera), {
    ...opciones,
    parser: "css",
  });
}

/** Una de las hojas de Experience 2.0, tal como se commitea. */
export async function generarHojaE2(origen, destino) {
  return generarHoja(origen, destino, cabeceraDe(origen));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(DESTINO, await generarMockupV2());
  console.log(`${DESTINO} generado desde ${ORIGEN}`);
  for (const { origen, destino } of HOJAS) {
    writeFileSync(destino, await generarHojaE2(origen, destino));
    console.log(`${destino} generado desde ${origen}`);
  }
}
