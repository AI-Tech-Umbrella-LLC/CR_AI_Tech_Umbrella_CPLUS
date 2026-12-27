/**
 * Banderas de producto leídas del entorno.
 *
 * `NEXT_PUBLIC_*` se inlinea en el bundle en tiempo de build, así que la lectura tiene que
 * ser `process.env.NEXT_PUBLIC_NAV_V2` literal: una indexación dinámica no la sustituye y
 * en el cliente saldría `undefined`.
 */

/**
 * Bandera de la fase 1; se consume a partir de sidebar-v2; en producción sigue apagada.
 *
 * Estricta a `"1"` a propósito: `"0"`, `"false"` o la cadena vacía no encienden nada, así
 * que dejar la variable declarada y vacía en `.env.example` es seguro.
 */
export function navV2Enabled(): boolean {
  return process.env.NEXT_PUBLIC_NAV_V2 === "1";
}

/**
 * Shell móvil v2 (pista M del rediseño): la barra inferior de cinco núcleos en `/m`.
 *
 * Bandera PROPIA, y no `NAV_V2`, a propósito: el binario de iOS es un WebView de `/m` de
 * producción, así que lo que se enciende acá se ve en el teléfono de quien tenga la app —y de
 * quien la esté revisando en la tienda—. Tiene que poder encenderse sola y en su momento.
 * Estricta a `"1"`, igual que `navV2Enabled`.
 */
export function mShellV2Enabled(): boolean {
  return process.env.NEXT_PUBLIC_M_SHELL_V2 === "1";
}

/**
 * Web v2 (rediseño, escritorio): desde 900 px de ancho, las pantallas de `/m` v2 llevan el
 * armazón de escritorio del prototipo (barra lateral, encabezado, columnas) y las rutas de la web
 * anterior (`/dashboard`, `/gastos`…) llevan a su pantalla de `/m`. Solo tiene efecto junto con
 * `mShellV2Enabled`: el escritorio es la misma app que el teléfono, con otro armazón.
 * Bandera PROPIA: se enciende primero en la vista previa y, en producción, cuando Memo lo decida.
 */
export function webV2Enabled(): boolean {
  return process.env.NEXT_PUBLIC_WEB_V2 === "1" && mShellV2Enabled();
}

/**
 * Planes nuevos (Essential, Essential+, Pro y Max): con la bandera encendida son los que se venden
 * (`planesEnVenta` en @/lib/plan). Apagada, se venden los tres planes de hoy. Estricta a `"1"`.
 */
export function tiersV2Enabled(): boolean {
  return process.env.NEXT_PUBLIC_TIERS_V2 === "1";
}

/**
 * ¿Se aceptan cuentas y suscripciones nuevas? Cerradas (decisión de Memo y David, dic-2026), a una
 * cuenta sin plan no se le muestran planes, precios ni «Suscribirme» en ningún lado: ve la pantalla
 * «Primera vez». Vale igual para todos, también para quien revisa la app en una tienda.
 *
 * Al revés que las demás: sin declarar está CERRADO, para que abrir sea siempre un acto explícito.
 * Antes de enviar la app a revisión hay que abrir (Apple 2.1: las compras se ven y funcionan).
 */
export function altasAbiertas(): boolean {
  return process.env.NEXT_PUBLIC_ALTAS_ABIERTAS === "1";
}

/**
 * Avisos push en la app (serie Hábito, D-7): pedir el permiso, registrar el teléfono y abrir la
 * pantalla del aviso al tocarlo. Apagada, en el navegador o en un binario sin el plugin no cambia
 * nada: ni un botón, ni una consulta, ni una llamada nativa.
 *
 * Se prende recién con el binario que trae `@capacitor/push-notifications` y las declaraciones de
 * privacidad al día (docs/push.md). En Android, `register()` se cae de forma nativa en un binario
 * sin `google-services.json` (el APK del CI): esta bandera también cubre eso. Estricta a `"1"`.
 */
export function pushEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PUSH === "1";
}

/**
 * Constancia («día al día», serie Hábito, H-04): el chip de Hoy con los días seguidos y su hoja del
 * mes. Apagada, Hoy es la de siempre: ni el chip, ni sus consultas, ni su JS. Las reglas (diaria,
 * dos comodines por mes) viven en `@/lib/constancia/reglas`. Estricta a `"1"`.
 */
export function constanciaEnabled(): boolean {
  return process.env.NEXT_PUBLIC_CONSTANCIA === "1";
}

/**
 * «Tu semana» (serie Hábito, H-06): la fila en Flujo · Resumen de `/m` v2 y su hoja con el resumen de
 * la semana. Apagada no hay fila ni consultas, y su API responde 404. Estricta a `"1"`.
 */
export function tuSemanaEnabled(): boolean {
  return process.env.NEXT_PUBLIC_TU_SEMANA === "1";
}

/**
 * El ritual de cierre de mes (serie Hábito, H-07): la fila «Cerrá tu mes» en Hoy · Progreso de
 * `/m` v2, del día 28 al 5, y su hoja de cuatro pasos. Apagada no hay fila, ni consulta, ni JS de
 * más. Solo tiene efecto junto con `mShellV2Enabled`. Estricta a `"1"`.
 */
export function ritualCierreEnabled(): boolean {
  return process.env.NEXT_PUBLIC_RITUAL_CIERRE === "1";
}

/**
 * Día de pago (serie Hábito, H-08): «Repartir este ingreso» después de guardar un ingreso y en
 * Flujo · Ingresos de `/m` v2. Apagada no cambia nada: ni un botón, ni una consulta, ni una captura.
 * Estricta a `"1"`.
 */
export function diaDePagoEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DIA_DE_PAGO === "1";
}

/**
 * Cápsulas (serie Hábito, H-09): el chip «¿Por qué…?» en nueve pantallas de `/m` v2 y su hoja con una
 * lección corta. Apagada no hay chip, ni consultas, ni JS. Solo tiene efecto junto con
 * `mShellV2Enabled`. Estricta a `"1"`.
 */
export function capsulasEnabled(): boolean {
  return process.env.NEXT_PUBLIC_CAPSULAS === "1";
}

/**
 * «Tu ruta» (serie Hábito, H-11): en Hoy · Progreso de `/m` v2, en qué etapa del camino está la
 * persona, qué le falta para la siguiente y una acción. Apagada no hay sección, ni consulta, ni JS
 * de más. Solo tiene efecto junto con `mShellV2Enabled`. Estricta a `"1"`.
 */
export function rutaEnabled(): boolean {
  return process.env.NEXT_PUBLIC_RUTA === "1";
}
