/**
 * Flujo · Recurrentes — lo que se cobra y se paga solo, leído: ¿qué ya se pagó?, ¿qué falta? y
 * ¿qué subió contra el mes pasado? Puro: recibe los compromisos del mes (los MISMOS que descuenta
 * «libre para gastar») y los del mes anterior, y devuelve lo que una pantalla puede escribir.
 *
 * No decide qué es un compromiso: eso lo hace `imputarCompromisos` (`engine/free-to-spend`), y
 * por eso el total de acá es, por construcción, el «comprometido» del titular de Hoy.
 */

export type TipoDeCompromiso = "deuda" | "meta" | "poliza" | "recurrente";
export type EstadoDeCompromiso = "pagado" | "parcial" | "pendiente";
/** `sin_referencia`: el mes pasado no hay contra qué comparar NADA (cuenta nueva). */
export type CambioDeCompromiso = "subio" | "bajo" | "igual" | "nuevo" | "sin_referencia";

/** Un compromiso del mes en curso, como lo entrega «libre para gastar». */
export type CompromisoDelMesEnCurso = {
  id: string;
  nombre: string;
  monto: number;
  pagado: number;
  pendiente: number;
};

/** Un compromiso del mes anterior: solo importa cuánto era. */
export type CompromisoAnterior = { id: string; nombre: string; monto: number };

export type CompromisoLeido = CompromisoDelMesEnCurso & {
  tipo: TipoDeCompromiso;
  estado: EstadoDeCompromiso;
  cambio: CambioDeCompromiso;
  /** Lo que era el mes pasado, o `null` si no estaba. */
  anterior: number | null;
  /** Este mes − el mes pasado. 0 si no hay con qué comparar. */
  diferencia: number;
};

export type RecurrentesDelMes = {
  /** `YYYY-MM`. */
  mes: string;
  /** Primero lo que falta, de mayor a menor pendiente (parcial o no); al final lo pagado. */
  compromisos: CompromisoLeido[];
  total: number;
  pagado: number;
  falta: number;
  cuantos: { pagados: number; parciales: number; pendientes: number };
  /** El total comprometido del mes pasado, o `null` si no había ninguno. */
  totalAnterior: number | null;
  /** Total de este mes − total del mes pasado, o `null` si no hay referencia. */
  diferenciaTotal: number | null;
  /** Lo que estaba el mes pasado y este mes no: se terminó de pagar, se canceló o se pausó. */
  yaNoEstan: CompromisoAnterior[];
};

export const RECURRENTE = {
  /** Desde esta parte del monto se da por pagado: el redondeo de una conversión no deja deuda. */
  pagadoDesde: 0.995,
  /**
   * Por debajo de esta variación, «igual». Una cuota en dólares cambia unos colones de un mes al
   * otro solo por el tipo de cambio: avisar «subió» por eso sería ruido.
   */
  cambioMinimo: 0.02,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

const TIPO_POR_PREFIJO: Record<string, TipoDeCompromiso> = {
  debt: "deuda",
  goal: "meta",
  policy: "poliza",
};

/** El tipo sale del id que arma `imputarCompromisos`: `debt:…`, `goal:…`, `policy:…`, `sobre:…`. */
export function tipoDeCompromiso(id: string): TipoDeCompromiso {
  return TIPO_POR_PREFIJO[id.slice(0, Math.max(0, id.indexOf(":")))] ?? "recurrente";
}

export function estadoDeCompromiso(c: { monto: number; pagado: number }): EstadoDeCompromiso {
  if (c.monto > 0 && c.pagado >= c.monto * RECURRENTE.pagadoDesde) return "pagado";
  return c.pagado > 0 ? "parcial" : "pendiente";
}

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * La clave con la que un compromiso se reconoce de un mes al otro. Los que apuntan a una entidad
 * o a un sobre ya traen un id estable. Los `linea:<id>` no: la línea de presupuesto cambia de id
 * cada mes, así que esos se reconocen por su nombre.
 */
function claveEstable(c: { id: string; nombre: string }): string {
  return c.id.startsWith("linea:") ? `nombre:${normalizar(c.nombre)}` : c.id;
}

/** Lo pagado va al final; entre lo que falta manda CUÁNTO falta, no si ya se abonó algo. */
const alFinal = (c: { estado: EstadoDeCompromiso }) => (c.estado === "pagado" ? 1 : 0);

export function leerRecurrentes(entrada: {
  mes: string;
  compromisos: CompromisoDelMesEnCurso[];
  anteriores: CompromisoAnterior[];
}): RecurrentesDelMes {
  // Dos líneas sueltas con el mismo nombre el mes pasado son, para comparar, una sola.
  const antes = new Map<string, CompromisoAnterior>();
  for (const a of entrada.anteriores) {
    if (!(a.monto > 0)) continue;
    const clave = claveEstable(a);
    const previo = antes.get(clave);
    antes.set(clave, previo ? { ...previo, monto: previo.monto + a.monto } : { ...a });
  }
  const hayReferencia = antes.size > 0;
  const vistos = new Set<string>();

  const compromisos: CompromisoLeido[] = entrada.compromisos
    .filter((c) => c.monto > 0)
    .map((c) => {
      const clave = claveEstable(c);
      vistos.add(clave);
      const anterior = antes.get(clave)?.monto ?? null;
      const diferencia = anterior === null ? 0 : round2(c.monto - anterior);
      const cambio: CambioDeCompromiso = !hayReferencia
        ? "sin_referencia"
        : anterior === null
          ? "nuevo"
          : Math.abs(diferencia) < anterior * RECURRENTE.cambioMinimo
            ? "igual"
            : diferencia > 0
              ? "subio"
              : "bajo";
      return {
        id: c.id,
        nombre: c.nombre,
        monto: round2(c.monto),
        pagado: round2(Math.max(0, c.pagado)),
        pendiente: round2(Math.max(0, c.pendiente)),
        tipo: tipoDeCompromiso(c.id),
        estado: estadoDeCompromiso(c),
        cambio,
        anterior: anterior === null ? null : round2(anterior),
        diferencia: cambio === "igual" ? 0 : diferencia,
      };
    })
    .sort(
      (a, b) =>
        alFinal(a) - alFinal(b) ||
        b.pendiente - a.pendiente ||
        b.monto - a.monto ||
        a.nombre.localeCompare(b.nombre, "es"),
    );

  const total = round2(compromisos.reduce((s, c) => s + c.monto, 0));
  const falta = round2(compromisos.reduce((s, c) => s + c.pendiente, 0));
  // Lo pagado se topa en el monto de cada compromiso: un abono extraordinario a una deuda no
  // «paga» el seguro. Así `pagado + falta = total` siempre.
  const pagado = round2(total - falta);
  const totalAnterior = hayReferencia
    ? round2([...antes.values()].reduce((s, a) => s + a.monto, 0))
    : null;

  return {
    mes: entrada.mes,
    compromisos,
    total,
    pagado,
    falta,
    cuantos: {
      pagados: compromisos.filter((c) => c.estado === "pagado").length,
      parciales: compromisos.filter((c) => c.estado === "parcial").length,
      pendientes: compromisos.filter((c) => c.estado === "pendiente").length,
    },
    totalAnterior,
    diferenciaTotal: totalAnterior === null ? null : round2(total - totalAnterior),
    yaNoEstan: [...antes.entries()]
      .filter(([clave]) => !vistos.has(clave))
      .map(([, a]) => ({ id: a.id, nombre: a.nombre, monto: round2(a.monto) }))
      .sort((a, b) => b.monto - a.monto),
  };
}
