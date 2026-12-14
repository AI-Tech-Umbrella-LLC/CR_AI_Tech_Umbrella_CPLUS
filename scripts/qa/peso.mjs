/**
 * El peso de cada ruta: cuánto JavaScript descarga el navegador ANTES de poder usar la pantalla.
 *
 * Qué se cuenta: los chunks de entrada de la ruta (los de sus layouts y su página, que Next
 * declara en `entryJSFiles`) más los del arranque de la app (`rootMainFiles`), comprimidos con
 * gzip, que es como viajan. Lo que se carga DESPUÉS —un gráfico diferido, una hoja que se abre— no
 * cuenta: es justamente lo que el presupuesto quiere empujar fuera del arranque.
 *
 * Este archivo es la parte pura (qué chunks, y el veredicto); leer `.next` y comprimir lo hace
 * `scripts/ci/presupuesto-peso.mjs`.
 */

import vm from "node:vm";

/** `/(dashboard)/gastos/page` → `/gastos`; `/(mobile)/m/(app)/page` → `/m`; `/page` → `/`. */
export function rutaPublica(entrada) {
  const partes = entrada
    .replace(/\/page$/, "")
    .split("/")
    .filter((p) => p && !/^\(.*\)$/.test(p) && !p.startsWith("@"));
  return `/${partes.join("/")}`;
}

/**
 * Los chunks de entrada de una ruta, sin repetir, a partir del texto de su
 * `page_client-reference-manifest.js`. Devuelve `null` si el manifiesto no trae `entryJSFiles`:
 * «no se pudo medir» no puede confundirse con «pesa cero».
 *
 * Dos formatos: hasta Next 16.4 `entryJSFiles` es JSON literal; desde 16.5 el manifiesto es un
 * script que arma las rutas con constantes (`[s[24],s[25]]`). Si el JSON no se puede leer, se
 * ejecuta el manifiesto (es salida de nuestro propio build) en un contexto aislado y se lee lo
 * que deja en `__RSC_MANIFEST`.
 */
export function chunksDeEntrada(textoManifiesto) {
  const inicio = textoManifiesto.indexOf('"entryJSFiles":');
  if (inicio < 0) return null;
  const entradas = entradasJson(textoManifiesto, inicio) ?? entradasEjecutando(textoManifiesto);
  if (!entradas || typeof entradas !== "object") return null;
  const chunks = new Set();
  for (const lista of Object.values(entradas)) {
    if (!Array.isArray(lista)) continue;
    for (const c of lista) if (typeof c === "string" && c.endsWith(".js")) chunks.add(c);
  }
  return [...chunks].sort();
}

/** Formato literal (Next ≤ 16.4): el objeto se recorta por llaves balanceadas y se lee como JSON. */
function entradasJson(textoManifiesto, inicio) {
  // El valor es un objeto JSON plano { segmento: [chunks] }: se recorta por llaves balanceadas.
  const abre = textoManifiesto.indexOf("{", inicio);
  let nivel = 0;
  let fin = -1;
  for (let i = abre; i < textoManifiesto.length; i++) {
    const c = textoManifiesto[i];
    if (c === "{") nivel++;
    else if (c === "}" && --nivel === 0) {
      fin = i;
      break;
    }
  }
  if (abre < 0 || fin < 0) return null;
  try {
    return JSON.parse(textoManifiesto.slice(abre, fin + 1));
  } catch {
    return null;
  }
}

/**
 * Formato con constantes (Next ≥ 16.5): se ejecuta el manifiesto en un contexto vacío, sin acceso
 * a nada del proceso, y se toma el `entryJSFiles` de la única ruta que registra.
 */
function entradasEjecutando(textoManifiesto) {
  const contexto = vm.createContext({});
  try {
    vm.runInContext(`globalThis.__RSC_MANIFEST ??= {};\n${textoManifiesto}`, contexto, {
      timeout: 1000,
    });
  } catch {
    return null;
  }
  const rutas = Object.values(contexto.__RSC_MANIFEST ?? {});
  if (rutas.length !== 1) return null;
  return rutas[0]?.entryJSFiles ?? null;
}

/**
 * El veredicto. `medidas`: { ruta: bytes gzip }. `presupuesto`:
 * { porDefectoKb, rutas: { ruta: { kb } } }.
 *
 * Tres formas de fallar, y las tres se dicen distinto:
 *  - `excedidas`: la ruta pesa más que su presupuesto.
 *  - `ausentes`: el presupuesto nombra una ruta que no se midió. Pasar por ausencia es el peor
 *    modo de fallo de una guarda: se renombró la ruta y el control dejó de mirar.
 *  - sin medidas: no hay nada que comparar.
 */
export function evaluarPresupuesto(medidas, presupuesto) {
  const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
  const filas = Object.entries(medidas)
    .map(([ruta, bytes]) => {
      const propio = presupuesto.rutas?.[ruta]?.kb;
      const tope = propio ?? presupuesto.porDefectoKb;
      return {
        ruta,
        kb: kb(bytes),
        topeKb: tope,
        propio: propio !== undefined,
        holguraKb: Math.round((tope - kb(bytes)) * 10) / 10,
        excede: kb(bytes) > tope,
      };
    })
    .sort((a, b) => b.kb - a.kb || a.ruta.localeCompare(b.ruta));
  const ausentes = Object.keys(presupuesto.rutas ?? {}).filter((r) => !(r in medidas));
  const excedidas = filas.filter((f) => f.excede);
  return {
    filas,
    excedidas,
    ausentes,
    ok: filas.length > 0 && excedidas.length === 0 && ausentes.length === 0,
  };
}
