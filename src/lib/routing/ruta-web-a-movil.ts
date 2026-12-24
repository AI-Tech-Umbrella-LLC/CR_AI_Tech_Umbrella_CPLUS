/**
 * De una ruta de la web anterior (escritorio) a su pantalla de `/m`. Puro y sin dependencias:
 * lo leen el borde (`middleware`, para la web v2) y `rutas-web-a-mobile.ts` (las acciones que
 * devuelven rutas web, en la app). Una sola tabla.
 *
 * Cuidado con los dos «patrimonio», que no son el mismo lugar:
 *  · web `/patrimonio` = portafolio de inversiones → `/m/inversiones`.
 *  · web `/mi-rich-life` = patrimonio neto        → `/m/patrimonio`.
 */
export const RUTA_WEB_A_MOBILE: Record<string, string> = {
  "/deudas": "/m/deudas",
  "/patrimonio": "/m/inversiones",
  "/patrimonio/proteccion": "/m/proteccion",
  "/patrimonio/indicadores": "/m/indicadores",
  // Los dos usos de `/control-financiero` en el motor son sobre METAS (pausar o bajar
  // el aporte de un objetivo), igual que el insight `meta_estancada`. El «fondo de paz»
  // no cae acá: sale por `/patrimonio/proteccion`.
  "/control-financiero": "/m/metas",
  "/gastos": "/m/gastos",
  "/ingresos": "/m/ingresos",
  "/transacciones": "/m/transacciones",
  "/mi-base-financiera": "/m/mi-base-financiera",
  "/mi-rich-life": "/m/patrimonio",
  "/mi-perfil-financiero": "/m/mi-perfil-financiero",
  "/dashboard": "/m",
  "/configuracion": "/m/perfil",
  // Sin el shell v2 no hay Asesor: `/m/asesor` manda solo a `/m/asistente`, con la consulta.
  "/asistente": "/m/asesor",
  "/mis-acciones": "/m/mis-acciones",
};

/**
 * Con la web v2 encendida, a dónde lleva una ruta de la web anterior; `null` si no se toca
 * (las públicas, `/suscripcion`, `/empezar`, lo que no tiene pantalla en `/m`). Conserva la
 * consulta: `/gastos?mes=2026-11` → `/m/gastos?mes=2026-11`.
 */
export function destinoWebV2(pathname: string, search = ""): string | null {
  const limpio = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const destino = RUTA_WEB_A_MOBILE[limpio] ?? destinoConSegmento(limpio);
  return destino ? `${destino}${search}` : null;
}

/**
 * Las rutas de la web anterior con un segmento variable. Van aparte de la tabla a propósito:
 * `aRutaMobile` (las acciones de la app) también la lee, y sumar `/configurar` ahí le cambiaría
 * su destino de hoy (`/m`).
 *  · `/configurar` y cada asistente (`/configurar/<asistente>`) tienen su par en `/m/configurar`.
 *  · `/deudas/<id>`: en `/m` no hay pantalla de detalle de una deuda; va a la lista.
 */
function destinoConSegmento(camino: string): string | null {
  if (camino === "/configurar") return "/m/configurar";
  const asistente = /^\/configurar\/([^/]+)$/.exec(camino);
  if (asistente) return `/m/configurar/${asistente[1]}`;
  if (/^\/deudas\/[^/]+$/.test(camino)) return "/m/deudas";
  return null;
}

/**
 * Las pantallas de entrada de la web anterior y su par en `/m`. `/signup` no está a propósito:
 * es la puerta de las invitaciones (`/signup?next=…`) y de la regla del firewall de las altas.
 * `/reset-password/nueva` tampoco: abre con una sesión de recuperación y ya no es «sin sesión».
 */
const ENTRADA_WEB_A_MOBILE: Record<string, string> = {
  "/login": "/m/login",
  "/reset-password": "/m/reset-password",
};

/**
 * Con la web v2 encendida y SIN sesión, a dónde lleva una pantalla de entrada de la web anterior;
 * `null` si no es una. Conserva la consulta (`/login?next=/invitacion/aceptar` sigue llevando a
 * la invitación después de entrar).
 */
export function entradaWebV2(pathname: string, search = ""): string | null {
  const limpio = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const destino = ENTRADA_WEB_A_MOBILE[limpio];
  return destino ? `${destino}${search}` : null;
}

/**
 * Con la web v2 encendida, el acceso para quien pide una pantalla con sesión sin tenerla: el
 * Acceso de `/m`, con `next` apuntando ya a la pantalla nueva (`/gastos` → `next=/m/gastos`).
 */
export function accesoWebV2(pathname: string, search = ""): string {
  const destino = destinoWebV2(pathname, search) ?? `${pathname}${search}`;
  return `/m/login?next=${encodeURIComponent(destino)}`;
}
