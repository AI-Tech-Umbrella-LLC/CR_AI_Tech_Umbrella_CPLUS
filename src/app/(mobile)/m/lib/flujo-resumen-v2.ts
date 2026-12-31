/**
 * Flujo · Resumen de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`flujo-resumen-v2.tsx`) no decide un texto, un largo de barra ni un orden.
 *
 * La pantalla es la del mockup `Flujo-Resumen.dc.html`: el balance del mes a hoy, cuánto va de lo
 * esperado en ingresos y gastos (con la marca de hoy), los últimos seis meses y los compromisos
 * que faltan, con su fecha.
 *
 * No calcula nada nuevo sobre el dinero. En el mes en curso el ingreso es el de «libre para
 * gastar», el gasto y los compromisos también; los meses anteriores salen del histórico real de
 * los gráficos de Flujo. Lo único propio es el BALANCE (entró − salió), que es un hecho y no una
 * promesa: por eso no se llama «ahorro».
 */
import { ojoDeHoy } from "./hoy-panel-v2";
import { mesMenos } from "./hoy-progreso-v2";

/** El mes que se mira y los cinco anteriores: las seis columnas del mockup. */
export const MESES_DEL_RESUMEN = 6;
/** Cuántos compromisos se listan; el resto queda detrás de «Ver los N». */
export const COMPROMISOS_A_LA_VISTA = 2;
/** Hasta dónde se puede retroceder con el selector de mes. */
export const MESES_HACIA_ATRAS = 12;

export const MES_LARGO = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const MES_CORTO = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Oct",
  "Nov",
  "Dic",
];
const indice = (mes: string) => Math.min(11, Math.max(0, Number(mes.slice(5, 7)) - 1));
const largo = (mes: string) => MES_LARGO[indice(mes)]!;
const corto = (mes: string) => MES_CORTO[indice(mes)]!;

/**
 * El mes que pide la dirección (`?mes=2026-11`), si es un mes válido entre el más viejo permitido
 * y el que está en curso. Cualquier otra cosa —un texto roto, un mes futuro— es el mes en curso.
 */
export function mesPedido(pedido: string | undefined, enCurso: string): string {
  if (!pedido || !/^\d{4}-(0[1-9]|1[0-2])$/.test(pedido)) return enCurso;
  return pedido > enCurso || pedido < mesMenos(enCurso, MESES_HACIA_ATRAS) ? enCurso : pedido;
}

/** El día de pago de cada deuda, por id de compromiso: el guardado o, si no, el día en que empezó. */
export function diasDePagoDeDeudas(
  deudas: { id: string; payDay?: number | null; startDate?: string | null }[],
): Map<string, number> {
  const dias = new Map<string, number>();
  for (const d of deudas) {
    const dia =
      d.payDay && d.payDay >= 1 && d.payDay <= 31
        ? d.payDay
        : d.startDate
          ? Number(d.startDate.slice(8, 10))
          : 0;
    if (dia >= 1 && dia <= 31) dias.set(`debt:${d.id}`, dia);
  }
  return dias;
}

export type SelectorDeMes = {
  /** «Dic 2026». */
  etiqueta: string;
  /** A dónde lleva cada flecha; `null` = no se puede ir más allá. */
  anterior: string | null;
  siguiente: string | null;
};

/** El selector de mes de la cabecera de Flujo, para una ruta dada. */
export function selectorDeMes(mes: string, enCurso: string, ruta: string): SelectorDeMes {
  const a = (m: string) => (m === enCurso ? ruta : `${ruta}?mes=${m}`);
  const previo = mesMenos(mes, 1);
  return {
    etiqueta: `${corto(mes)} ${mes.slice(0, 4)}`,
    anterior: previo >= mesMenos(enCurso, MESES_HACIA_ATRAS) ? a(previo) : null,
    siguiente: mes < enCurso ? a(mesMenos(mes, -1)) : null,
  };
}

export type AvanceDelMes = {
  /** «₡1.480.000». */
  real: string;
  /** «₡1.850.000», o `null` si no hay contra qué medir. */
  de: string | null;
  /** Largo de la barra, 0–100 (se topa: lo que se pasa lo dice el número). */
  barra: number;
  /**
   * Cuánto se aparta lo real del plan, «−20 %», con su tono (ola 1 del doc 24): ingresar de menos
   * es malo y gastar de menos es bueno. `null` sin plan o si coincide.
   */
  desvio: { texto: string; tono: "mk-pos" | "mk-neg" } | null;
};

export type MesDelResumen = {
  mes: string;
  /** «Jul». */
  etiqueta: string;
  /** Altos 0–100, relativos al mayor valor de las seis columnas. */
  entra: number;
  sale: number;
  /** El mes en curso va atenuado: todavía no cerró. */
  enCurso: boolean;
  /** Lo que dice la etiqueta al explorar el mes con el dedo: «Ago · entra ₡1.920.000 · sale ₡1.380.000». */
  texto: string;
};

export type CompromisoDelResumen = {
  id: string;
  nombre: string;
  /** «Sáb 20 dic», o «Este mes» si no hay de dónde sacar el día. */
  cuando: string;
  monto: string;
};

export type FlujoResumenV2 = {
  /** «Día 18 de 31» en el mes en curso; «Mes cerrado» en uno anterior. */
  ojo: string;
  /** «Balance del mes a hoy» / «Balance de noviembre». */
  etiqueta: string;
  balance: number;
  veredicto: { texto: string; tono: "pos" | "neg" | "neutro" };
  ingresos: AvanceDelMes;
  /** `marcaHoy`: dónde cae hoy en la barra, 0–100; `null` en un mes ya cerrado. */
  gastos: AvanceDelMes & { marcaHoy: number | null };
  meses: MesDelResumen[];
  /** El gráfico dicho con palabras. */
  descripcion: string;
  /** `null` en un mes cerrado: ya no falta nada por pagar de ese mes. */
  compromisos: {
    filas: CompromisoDelResumen[];
    /** Cuántos faltan en total, para «Ver los 4». */
    cuantos: number;
  } | null;
};

const ALTO_MINIMO = 3;

export function flujoResumenV2(
  entrada: {
    /** El mes que se mira, `YYYY-MM`, y si es el que está en curso. */
    mes: string;
    enCurso: boolean;
    ingresoReal: number;
    ingresoEsperado: number;
    gasto: number;
    presupuestoGasto: number;
    /** Día de hoy dentro del mes y días del mes (solo cuentan en el mes en curso). */
    hoy: number;
    diasDelMes: number;
    /** Los meses ANTERIORES al que se mira, en cualquier orden. */
    historia: { mes: string; entra: number; sale: number }[];
    /** Los compromisos del mes en curso, con lo que les falta. */
    compromisos: { id: string; nombre: string; pendiente: number }[];
    /** El día en que se paga cada uno, si se sabe (`YYYY-MM-DD`). */
    fechas: ReadonlyMap<string, { fecha: string }>;
  },
  fmt: (n: number) => string,
): FlujoResumenV2 {
  const e = entrada;
  const balance = Math.round((e.ingresoReal - e.gasto) * 100) / 100;
  const sinMovimientos = !(e.ingresoReal > 0) && !(e.gasto > 0);
  const veredicto: FlujoResumenV2["veredicto"] = sinMovimientos
    ? {
        texto: e.enCurso
          ? "Todavía no hay movimientos este mes"
          : `Sin movimientos en ${largo(e.mes)}`,
        tono: "neutro",
      }
    : balance > 0
      ? { texto: "Entró más de lo que salió", tono: "pos" }
      : balance < 0
        ? { texto: "Salió más de lo que entró", tono: "neg" }
        : { texto: "Entró lo mismo que salió", tono: "neutro" };

  const avance = (real: number, de: number, subirEsBueno: boolean): AvanceDelMes => {
    const pct = de > 0 ? Math.round((real / de - 1) * 100) : 0;
    return {
      real: fmt(Math.max(0, real)),
      de: de > 0 ? fmt(de) : null,
      barra: de > 0 ? Math.min(100, Math.max(0, Math.round((real / de) * 100))) : 0,
      desvio:
        de > 0 && pct !== 0
          ? {
              texto: `${pct > 0 ? "+" : "−"}${Math.abs(pct)} %`,
              tono: pct > 0 === subirEsBueno ? "mk-pos" : "mk-neg",
            }
          : null,
    };
  };

  // ── Los seis meses ──────────────────────────────────────────────────────────────────────
  const anteriores = new Map(e.historia.map((h) => [h.mes, h]));
  const columnas = Array.from({ length: MESES_DEL_RESUMEN }, (_, i) => {
    const mes = mesMenos(e.mes, MESES_DEL_RESUMEN - 1 - i);
    const esEste = mes === e.mes;
    const h = anteriores.get(mes);
    return {
      mes,
      entra: esEste ? e.ingresoReal : (h?.entra ?? 0),
      sale: esEste ? e.gasto : (h?.sale ?? 0),
      enCurso: esEste && e.enCurso,
    };
  });
  const mayor = Math.max(0, ...columnas.flatMap((c) => [c.entra, c.sale]));
  const alto = (v: number) =>
    mayor > 0 && v > 0 ? Math.max(ALTO_MINIMO, Math.round((v / mayor) * 100)) : 0;

  // ── Los compromisos que faltan: primero los que tienen fecha, por fecha ──────────────────
  const pendientes = e.compromisos
    .filter((c) => c.pendiente > 0)
    .map((c) => ({ ...c, fecha: e.fechas.get(c.id)?.fecha ?? null }))
    .sort((a, b) => {
      if (a.fecha && b.fecha && a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
      if (Boolean(a.fecha) !== Boolean(b.fecha)) return a.fecha ? -1 : 1;
      return b.pendiente - a.pendiente || a.nombre.localeCompare(b.nombre, "es");
    });

  return {
    ojo: e.enCurso ? `Día ${e.hoy} de ${e.diasDelMes}` : "Mes cerrado",
    etiqueta: e.enCurso ? "Balance del mes a hoy" : `Balance de ${largo(e.mes)}`,
    balance,
    veredicto,
    ingresos: avance(e.ingresoReal, e.ingresoEsperado, true),
    gastos: {
      ...avance(e.gasto, e.presupuestoGasto, false),
      marcaHoy:
        e.enCurso && e.diasDelMes > 0
          ? Math.min(100, Math.max(0, Math.round((e.hoy / e.diasDelMes) * 100)))
          : null,
    },
    meses: columnas.map((c) => ({
      mes: c.mes,
      etiqueta: corto(c.mes),
      entra: alto(c.entra),
      sale: alto(c.sale),
      enCurso: c.enCurso,
      texto: `${corto(c.mes)} · entra ${fmt(c.entra)} · sale ${fmt(c.sale)}`,
    })),
    descripcion:
      `Ingresos y gastos de ${largo(columnas[0]!.mes)} a ${largo(e.mes)}. ` +
      columnas
        .map(
          (c) =>
            `${corto(c.mes)}${c.enCurso ? " (en curso)" : ""}: entró ${fmt(c.entra)}, salió ${fmt(c.sale)}`,
        )
        .join("; ") +
      ".",
    compromisos: e.enCurso
      ? {
          filas: pendientes.slice(0, COMPROMISOS_A_LA_VISTA).map((c) => ({
            id: c.id,
            nombre: c.nombre,
            cuando: c.fecha ? ojoDeHoy(c.fecha) : "Este mes",
            monto: fmt(c.pendiente),
          })),
          cuantos: pendientes.length,
        }
      : null,
  };
}
