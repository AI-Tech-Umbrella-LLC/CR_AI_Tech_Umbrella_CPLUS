/**
 * Flujo · Recurrentes de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`flujo-recurrentes-v2.tsx`) no decide un texto, un punto ni un color.
 *
 * La pantalla es la del mockup `Flujo-Recurrentes.dc.html`: lo comprometido del mes con lo que
 * falta dicho en palabras, «El mes de un vistazo» (un punto por pago, del tamaño de su monto, en
 * el día en que cae) y «Lo que falta».
 *
 * Nada se decide de nuevo: los compromisos, lo pagado y lo que falta son los de Recurrentes
 * (`getRecurrentesDelMes`, que los toma de «libre para gastar»), y el día de cada uno es el de
 * `fechasDeCompromisos`. Un pago sin día conocido no lleva punto ni fecha: no se inventa.
 */
import { rotuloDelDia } from "./flujo-transacciones-v2";
import { ejeDelRitmo } from "./hoy-panel-v2";

/** Cuántos pagos se listan en «Lo que falta»; el resto queda detrás de «Ver los N». */
export const PAGOS_A_LA_VISTA = 3;
/** El diámetro de un punto, en px: del pago más chico al más grande, como en el mockup. */
export const PUNTO = { minimo: 8, maximo: 22, curva: 0.7 } as const;

export type PagoQueFalta = {
  id: string;
  nombre: string;
  /** «Sáb 20 · en 2 días», «Lun 22 · hoy», «Mié 10 · hace 8 días»; sin día conocido, «Este mes». */
  cuando: string;
  /** Lo que falta pagar de ese compromiso. */
  monto: string;
};

export type FlujoRecurrentesV2 = {
  /** «Día 18 de 31» / «Mes cerrado». */
  ojo: string;
  /** «Comprometido cada mes · 9 pagos». */
  etiqueta: string;
  total: number;
  veredicto: {
    texto: string;
    tono: "pos" | "info" | "aviso" | "neutro";
    /** El calendario del mockup mientras falta algo; el visto cuando está todo pagado. */
    icono: "calendario" | "listo";
  };
  /** «El mes de un vistazo»; `null` si ningún pago tiene día conocido. */
  vistazo: {
    puntos: {
      id: string;
      /** Dónde cae en la línea, 0–100: el día 1 a la izquierda y el último a la derecha. */
      izquierda: number;
      /** Diámetro en px: crece con el monto. */
      tamano: number;
      pagado: boolean;
    }[];
    /** Dónde va la marca de hoy, 0–100; `null` en un mes cerrado. */
    hoy: number | null;
    /** El dibujo dicho con palabras. */
    descripcion: string;
    eje: { texto: string; hoy: boolean }[];
  } | null;
  /** «Lo que falta»; `null` si no falta nada. */
  falta: {
    titulo: string;
    /** Todos los que faltan, en orden; la tarjeta muestra los primeros `PAGOS_A_LA_VISTA`. */
    filas: PagoQueFalta[];
  } | null;
  /** Lo que se dice si el mes no tiene ningún compromiso; `null` si tiene. */
  vacio: { titulo: string; nota: string } | null;
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** «el 20» o «entre el 20 y el 28». */
function rango(dias: number[]): string {
  const min = Math.min(...dias);
  const max = Math.max(...dias);
  return min === max ? `el ${min}` : `entre el ${min} y el ${max}`;
}

/** Cuánto falta para un día del mes, o cuánto pasó: «hoy», «mañana», «en 4 días», «hace 8 días». */
export function cuantoFalta(dia: number, hoy: number): string {
  const d = dia - hoy;
  if (d === 0) return "hoy";
  if (d === 1) return "mañana";
  if (d === -1) return "ayer";
  return d > 0 ? `en ${d} días` : `hace ${-d} días`;
}

export function flujoRecurrentesV2(
  entrada: {
    /** `YYYY-MM`. */
    mes: string;
    enCurso: boolean;
    hoy: number;
    diasDelMes: number;
    /** Los compromisos del mes, como los entrega Recurrentes. */
    compromisos: {
      id: string;
      nombre: string;
      monto: number;
      pendiente: number;
      estado: "pagado" | "parcial" | "pendiente";
    }[];
    /** El día en que cae cada compromiso, por id (de `fechasDeCompromisos`). */
    fechas: ReadonlyMap<string, { dia: number }>;
    /** El día en que se pagó cada uno este mes, por id. */
    pagadoEl: Readonly<Record<string, number>>;
  },
  fmt: (n: number) => string,
): FlujoRecurrentesV2 {
  const e = entrada;
  const n = e.compromisos.length;
  const sinPagar = e.compromisos.filter((c) => c.estado !== "pagado");
  const cuantoFaltaPagar = sinPagar.reduce((s, c) => s + c.pendiente, 0);
  const k = sinPagar.length;

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  let veredicto: FlujoRecurrentesV2["veredicto"];
  if (n === 0) veredicto = { texto: "Sin pagos recurrentes", tono: "neutro", icono: "calendario" };
  else if (k === 0)
    veredicto = {
      texto: e.enCurso ? "Todo pagado este mes" : "Todo pagado ese mes",
      tono: "pos",
      icono: "listo",
    };
  else if (e.enCurso)
    veredicto = {
      texto: `${plural(k, "Falta 1 pago", `Faltan ${k} pagos`)}: ${fmt(cuantoFaltaPagar)} antes del ${e.diasDelMes}`,
      tono: "info",
      icono: "calendario",
    };
  else
    // De un mes cerrado no se sabe si no se pagó o si no se anotó: se dice lo que se sabe.
    veredicto = {
      texto: `${plural(k, "Quedó 1 pago sin registrar", `Quedaron ${k} pagos sin registrar`)}: ${fmt(cuantoFaltaPagar)}`,
      tono: "aviso",
      icono: "calendario",
    };

  // ── El mes de un vistazo ────────────────────────────────────────────────────────────────
  const mayor = Math.max(0, ...e.compromisos.map((c) => c.monto));
  const ancho = Math.max(1, e.diasDelMes - 1);
  const puntos: NonNullable<FlujoRecurrentesV2["vistazo"]>["puntos"] = [];
  const diasPagados: number[] = [];
  const diasPendientes: number[] = [];
  let sinDia = 0;
  for (const c of e.compromisos) {
    const pagado = c.estado === "pagado";
    // Lo pagado va donde se pagó; lo que falta, donde suele caer.
    const dia = (pagado ? e.pagadoEl[c.id] : undefined) ?? e.fechas.get(c.id)?.dia;
    if (dia === undefined) {
      sinDia += 1;
      continue;
    }
    const enElMes = Math.min(Math.max(1, dia), e.diasDelMes);
    (pagado ? diasPagados : diasPendientes).push(enElMes);
    puntos.push({
      id: c.id,
      izquierda: r1(((enElMes - 1) / ancho) * 100),
      // El punto crece con el monto entre el mínimo y el máximo, con la curva que mejor calza
      // con los puntos dibujados en el mockup (a 1 px o menos de los cuatro que llevan monto).
      tamano: Math.round(
        PUNTO.minimo +
          (PUNTO.maximo - PUNTO.minimo) *
            Math.pow(mayor > 0 ? Math.max(0, c.monto) / mayor : 0, PUNTO.curva),
      ),
      pagado,
    });
  }
  const partes = [
    diasPagados.length > 0
      ? `${plural(diasPagados.length, "1 pago hecho", `${diasPagados.length} pagos hechos`)} ${rango(diasPagados)}`
      : null,
    diasPendientes.length > 0
      ? `${plural(diasPendientes.length, "1 pendiente", `${diasPendientes.length} pendientes`)} ${rango(diasPendientes)}`
      : null,
    sinDia > 0 ? `${sinDia} sin día conocido` : null,
  ].filter(Boolean);

  // ── Lo que falta: primero lo que tiene día, por día; después lo demás, de mayor a menor ──
  const filas: PagoQueFalta[] = sinPagar
    .map((c) => ({ c, dia: e.fechas.get(c.id)?.dia ?? null }))
    .sort(
      (a, b) =>
        (a.dia ?? Infinity) - (b.dia ?? Infinity) ||
        b.c.pendiente - a.c.pendiente ||
        a.c.nombre.localeCompare(b.c.nombre, "es"),
    )
    .map(({ c, dia }) => {
      const fecha = dia === null ? null : `${e.mes}-${String(dia).padStart(2, "0")}`;
      return {
        id: c.id,
        nombre: c.nombre,
        cuando:
          fecha === null
            ? e.enCurso
              ? "Este mes"
              : "Ese mes"
            : e.enCurso
              ? `${rotuloDelDia(fecha, "")} · ${cuantoFalta(dia!, e.hoy)}`
              : rotuloDelDia(fecha, ""),
        monto: fmt(c.pendiente),
      };
    });

  return {
    ojo: e.enCurso ? `Día ${e.hoy} de ${e.diasDelMes}` : "Mes cerrado",
    etiqueta: `${e.enCurso ? "Comprometido cada mes" : "Comprometido ese mes"} · ${plural(n, "1 pago", `${n} pagos`)}`,
    total: e.compromisos.reduce((s, c) => s + c.monto, 0),
    veredicto,
    vistazo:
      puntos.length > 0
        ? {
            puntos,
            hoy: e.enCurso ? r1(((e.hoy - 1) / ancho) * 100) : null,
            descripcion: partes.join("; "),
            eje: e.enCurso
              ? ejeDelRitmo(e.hoy, e.diasDelMes)
              : [1, 10, 25, e.diasDelMes].map((d) => ({ texto: String(d), hoy: false })),
          }
        : null,
    falta:
      filas.length > 0
        ? { titulo: e.enCurso ? "Lo que falta" : "Lo que quedó sin registrar", filas }
        : null,
    vacio:
      n > 0
        ? null
        : {
            titulo: e.enCurso
              ? "Todavía no hay pagos recurrentes"
              : "Ese mes no tuvo pagos recurrentes",
            nota: "La cuota de una deuda, el aporte a una meta y la prima de un seguro aparecen acá solos.",
          },
  };
}
