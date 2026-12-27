/**
 * La parte PURA de la barra inferior de `/m`: qué núcleos se pintan, a dónde llevan y cuál está
 * activo. Aparte del componente por lo mismo que `components/layout/bottom-nav-items.ts`: sin
 * entorno DOM en vitest, lo que importa se prueba acá y el componente queda reducido a pintarlo.
 *
 * El activo lo decide `nucleoDeRuta`, el mismo juez del drawer y de las pestañas de núcleo: una
 * ruta profunda como `/m/gastos` marca Flujo en los tres sitios, sin una cuarta regla que se
 * desincronice.
 */
import type { IconName } from "@/components/ui/icon";
import { aWeb, BOTTOM_NAV_V2, nucleoDeRuta } from "@/lib/constants/nav-v2";
import { nucleoDeRutaSoloV2, RUTA_SOLO_V2 } from "./rutas-solo-v2";

export type ItemBarraMovil = {
  id: string;
  etiqueta: string;
  icon: IconName;
  hrefM: string;
  activo: boolean;
};

/**
 * Las rutas donde la barra NO se pinta. El muro de plan no deja navegar —toda ruta de `(app)`
 * redirige de vuelta a él—, así que una barra ahí serían cinco botones que no llevan a ningún lado.
 */
const SIN_BARRA = ["/m/sin-plan"];

/** `/m/gastos?x=1#y` → `/m/gastos`. */
function soloRuta(pathname: string): string {
  return pathname.split(/[?#]/)[0] ?? pathname;
}

export function itemsDeBarraMovil(pathname: string, search?: string | null): ItemBarraMovil[] {
  const ruta = soloRuta(pathname);
  if (SIN_BARRA.some((r) => ruta === r || ruta.startsWith(`${r}/`))) return [];

  // Primero por su par web, que es quien sabe desempatar por `?tab=`. Si la pantalla solo existe
  // en el móvil (`/m/libertad` no tiene ruta web propia), por su ruta móvil en el modelo.
  const nucleoDe = (r: string) => {
    // Una pantalla que solo existe en el shell v2 (Planes · Fondos) dice de quién es.
    const soloV2 = nucleoDeRutaSoloV2(r);
    if (soloV2) return BOTTOM_NAV_V2.find((n) => n.id === soloV2) ?? null;
    const web = aWeb(r);
    return (
      (web ? nucleoDeRuta(web, search) : null) ??
      BOTTOM_NAV_V2.find((n) => n.tabs.some((t) => t.hrefM && soloRuta(t.hrefM) === r)) ??
      null
    );
  };
  // Una página hija (el detalle de un sobre, bajo Gastos) marca el núcleo de su madre: se sube
  // por la ruta hasta dar con una pantalla del modelo. `/m` no cuenta como madre de nadie: una
  // ruta suelta como `/m/perfil` no es «Hoy».
  let activo = nucleoDe(ruta);
  for (let madre = ruta; !activo;) {
    madre = madre.slice(0, madre.lastIndexOf("/"));
    if (madre === "/m" || madre === "") break;
    activo = nucleoDe(madre);
  }
  return BOTTOM_NAV_V2.map((n) => ({
    id: n.id,
    etiqueta: n.name,
    icon: n.icon,
    // Si la pantalla de entrada del núcleo tiene su versión solo-v2 (el Asesor), la barra —que
    // solo existe en el shell v2— lleva directo ahí.
    hrefM: RUTA_SOLO_V2[`${n.id}:${n.tabs.find((t) => t.hrefM === n.hrefM)?.id ?? ""}`] ?? n.hrefM,
    activo: activo?.id === n.id,
  }));
}

/** Qué cuenta la insignia de cada núcleo (doc 22, PR 2), con su `badgeKey` de `nav-v2.ts`. */
const QUE_CUENTA: Record<string, [singular: string, plural: string]> = {
  acciones: ["acción pendiente", "acciones pendientes"],
  porRevisar: ["movimiento por revisar", "movimientos por revisar"],
  metasRiesgo: ["meta necesita más aporte", "metas necesitan más aporte"],
};

/** Hasta dónde se cuenta a la vista: más que eso es «9+» (el número exacto va en el texto accesible). */
export const TOPE_DE_INSIGNIA = 9;

/**
 * La insignia de un núcleo: lo que se ve («3», «9+») y lo que oye el lector de pantalla («3 acciones
 * pendientes»). `null` si no hay nada que contar (cero, sin dato o un núcleo sin insignia).
 */
export function insigniaDe(
  badgeKey: string | undefined,
  n: number | null | undefined,
): { visible: string; texto: string } | null {
  if (!badgeKey || n === null || n === undefined || !(n > 0)) return null;
  const nombres = QUE_CUENTA[badgeKey];
  if (!nombres) return null;
  return {
    visible: n > TOPE_DE_INSIGNIA ? `${TOPE_DE_INSIGNIA}+` : String(n),
    texto: `${n} ${n === 1 ? nombres[0] : nombres[1]}`,
  };
}
