/**
 * «Basado en» del Asesor (mockup `Asesor.dc.html`): debajo de cada respuesta, de qué partes de la
 * app salieron los datos — «Basado en · Hoy · Sobres». Puro y sin efectos: lo arma la ruta del
 * chat con lo que el orquestador ya sabe del turno, y se guarda con el mensaje.
 *
 * La regla es decir solo lo que de verdad se leyó:
 *  - un carril determinista (patrón o Flash-Lite) responde UNA pregunta con un dato conocido: su
 *    intent dice de dónde salió;
 *  - el razonamiento lee siempre el resumen del mes (lo de Hoy) y, además, lo que le devolvieron
 *    las herramientas que corrió; si el turno nombró un sobre, ese sobre está en el foco;
 *  - una respuesta que no consultó datos (altas, plantillas, olvidar) no lleva etiqueta.
 *
 * Los nombres son los de las pantallas de la app, en el orden de la barra de abajo.
 */

/** Las partes de la app que puede citar, en el orden en que aparecen en la navegación. */
export const AREAS = [
  "Hoy",
  "Resumen",
  "Ingresos",
  "Gastos",
  "Sobres",
  "Transacciones",
  "Recurrentes",
  "Metas",
  "Deudas",
  "Fondos",
  "Patrimonio",
  "Inversiones",
  "Libertad",
  "Mercado",
] as const;
export type Area = (typeof AREAS)[number];

/** Cuántas etiquetas se muestran como mucho: el mockup trae dos y la fila no debe partirse. */
export const MAXIMO_DE_AREAS = 3;

/** De dónde sale cada intent del router (los nombres son los de `router.ts`). */
const POR_INTENT: Record<string, readonly Area[]> = {
  numero_seguridad: ["Libertad"],
  numero_independencia: ["Libertad"],
  numero_libertad: ["Libertad"],
  plan_independencia: ["Libertad"],
  metas: ["Metas"],
  metas_a_aportar: ["Metas"],
  falta_meta: ["Metas"],
  meta_cercana: ["Metas"],
  ahorro_mensual: ["Metas"],
  cuota_deuda: ["Deudas"],
  defensa_fondo: ["Fondos"],
  resumen_inversiones: ["Inversiones"],
  informe_inversion: ["Inversiones"],
  dca_mensual: ["Inversiones"],
  gasto_mes: ["Gastos"],
  ingreso_mes: ["Ingresos"],
  gasto_categoria: ["Sobres"],
  flujo_libre: ["Hoy"],
  saldo_liquidez: ["Hoy"],
  saldo_sobre: ["Sobres"],
  listar_sobres: ["Sobres"],
  puedo_gastar: ["Hoy", "Sobres"],
  ultimos_movimientos: ["Transacciones"],
  consulta_transacciones: ["Transacciones"],
  consulta_transacciones_varios: ["Transacciones"],
  conciliar_estado: ["Transacciones"],
  datos_mercado: ["Mercado"],
};

/**
 * El historial y el detalle dicen de dónde leen en un argumento (`metrica`, `dominio`): la clave es
 * `herramienta:argumento`. Sirve igual para el intent (`consulta_historial`) que para la
 * herramienta del razonamiento (`consultar_historial`).
 */
const POR_CONSULTA: Record<string, readonly Area[]> = {
  "historial:patrimonio": ["Patrimonio"],
  "historial:portafolio": ["Inversiones"],
  "historial:gasto": ["Gastos"],
  "historial:ingreso": ["Ingresos"],
  "historial:ahorro": ["Resumen"],
  "detalle:deudas": ["Deudas"],
  "detalle:metas": ["Metas"],
  "detalle:inversiones": ["Inversiones"],
  "detalle:dividendos": ["Inversiones"],
  "detalle:liquidez": ["Transacciones"],
};

/** La clave de `POR_CONSULTA` de una consulta de historial o de detalle; `null` si no es una. */
export function claveDeConsulta(nombre: string, args: unknown): string | null {
  const a = (args ?? {}) as Record<string, unknown>;
  if (nombre === "consultar_historial" || nombre === "consulta_historial")
    return typeof a.metrica === "string" ? `historial:${a.metrica}` : null;
  if (nombre === "consultar_detalle" || nombre === "consulta_detalle")
    return typeof a.dominio === "string" ? `detalle:${a.dominio}` : null;
  return null;
}

/** De dónde sale lo que devuelve cada herramienta del razonamiento (nombres de `tools.ts`). */
const POR_HERRAMIENTA: Record<string, readonly Area[]> = {
  simular_pago_deuda: ["Deudas"],
  comparar_estrategias_deuda: ["Deudas"],
  analizar_pago_minimo: ["Deudas"],
  proyectar_inversion: ["Inversiones"],
  proyectar_libertad_financiera: ["Libertad"],
  anios_para_libertad: ["Libertad"],
  proyectar_metas: ["Metas"],
  datos_de_mercado: ["Mercado"],
  comparar_abonar_vs_invertir: ["Deudas", "Inversiones"],
  consultar_transacciones: ["Transacciones"],
};

export type TurnoDelAsesor = {
  /** El intent que resolvió el turno en un carril determinista; ausente si razonó. */
  intent?: string | null;
  /** Los parámetros de ese intent (el historial y el detalle dicen ahí qué leyeron). */
  params?: Record<string, unknown> | null;
  /**
   * Lo que efectivamente corrió en el razonamiento: el nombre de cada herramienta y, para el
   * historial y el detalle, su clave de consulta (`historial:gasto`).
   */
  herramientas?: readonly string[] | null;
  /** El razonamiento leyó el contexto del mes (siempre que razona). */
  razono?: boolean;
  /** El turno nombró un sobre y su cifra estuvo en el foco. */
  sobreEnFoco?: boolean;
};

/** «Basado en»: las partes de la app de las que salió la respuesta, en el orden de la barra. */
export function basadoEn(t: TurnoDelAsesor): Area[] {
  const areas = new Set<Area>();
  if (t.intent) {
    for (const a of POR_INTENT[t.intent] ?? []) areas.add(a);
    const clave = claveDeConsulta(t.intent, t.params);
    for (const a of clave ? (POR_CONSULTA[clave] ?? []) : []) areas.add(a);
  }
  if (t.razono) {
    areas.add("Hoy");
    if (t.sobreEnFoco) areas.add("Sobres");
    for (const h of t.herramientas ?? [])
      for (const a of POR_HERRAMIENTA[h] ?? POR_CONSULTA[h] ?? []) areas.add(a);
  }
  return AREAS.filter((a) => areas.has(a)).slice(0, MAXIMO_DE_AREAS);
}

/** Lo que vuelve de la base: solo nombres conocidos, sin repetir, en orden y con el tope. */
export function areasGuardadas(valor: unknown): Area[] {
  if (!Array.isArray(valor)) return [];
  const conocidas = new Set<string>(valor.filter((v): v is string => typeof v === "string"));
  return AREAS.filter((a) => conocidas.has(a)).slice(0, MAXIMO_DE_AREAS);
}
