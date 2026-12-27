/**
 * Flujo · Ingresos de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`flujo-ingresos-v2.tsx`) no decide un texto, un ancho ni un color.
 *
 * La pantalla es la del mockup `Flujo-Ingresos.dc.html`: lo recibido contra lo esperado, de dónde
 * viene, cada fuente con cuándo entró o cuándo se espera, y qué tan estable es el ingreso.
 *
 * Los datos son los de «Ingresos, leídos» (`getInteligenciaDeIngreso`): acá no se decide qué es
 * una fuente, qué es recurrente ni qué tan estable es. Solo se le da la forma del mockup.
 */
import { mesMenos } from "./hoy-progreso-v2";

/** El mes que se mira y los cinco anteriores. */
export const MESES_DE_INGRESO = 6;
/** Cuántas fuentes llevan color propio en la barra; el resto se junta en «Otros». */
export const FUENTES_CON_COLOR = 3;

const MES_LARGO = [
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
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "set",
  "oct",
  "nov",
  "dic",
];
const indice = (mes: string) => Math.min(11, Math.max(0, Number(mes.slice(5, 7)) - 1));

/** «30 dic» a partir de `2026-12-30`. */
export function diaYMes(fecha: string): string {
  return `${Number(fecha.slice(8, 10))} ${MES_CORTO[indice(fecha)]!}`;
}

const MES_CORTO_DE_LA_ETIQUETA = [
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

export type FuenteDeEntrada = {
  clave: string;
  nombre: string;
  esperado: number;
  real: number;
  recurrente: boolean;
  estado: "recibido" | "de_mas" | "parcial" | "pendiente" | "no_esperado";
  recibidoEl?: string | null;
  seEsperaEl?: string | null;
};

export type TramoDeIngreso = {
  /** «Salario», «Otros», «Por recibir». */
  nombre: string;
  /** Ancho en la barra, 0–100. */
  ancho: number;
  /** El color del tramo: una variable de la hoja del mockup. */
  color: string;
  /** Lo que falta por entrar: va en gris y con borde en la leyenda. */
  pendiente: boolean;
};

export type FilaDeIngreso = {
  clave: string;
  nombre: string;
  /** «Recibido el 1 dic · fijo», «Se espera el 30 dic». */
  detalle: string;
  monto: string;
  /** `maletin`: fuente fija; `rayo`: variable; `casa`: todavía no entró. */
  icono: "maletin" | "rayo" | "casa";
  /** `pos`: entró y es fija; `info`: entró y es variable; `null`: todavía no entró. */
  tono: "pos" | "info" | null;
};

export type FlujoIngresosV2 = {
  /** «Día 18 de 31» / «Mes cerrado». */
  ojo: string;
  /** «Recibido · de ₡1.850.000 esperados». */
  etiqueta: string;
  recibido: number;
  veredicto: { texto: string; tono: "pos" | "info" | "aviso" | "neutro" };
  /** «80 % recibido»; `null` si no había nada esperado. */
  avance: string | null;
  tramos: TramoDeIngreso[];
  /** La barra dicha con palabras. */
  descripcionDeTramos: string;
  filas: FilaDeIngreso[];
  estabilidad: { texto: string; tono: "pos" | "warn" | "neu" };
  /** Lo que explica el «?» de la tarjeta: qué es cada barra y qué quiere decir el porcentaje. */
  queEsEstabilidad: string;
  /** Seis columnas; el alto es 0–100 y la del mes en curso va atenuada. */
  meses: {
    mes: string;
    /** «Jul», debajo de su barra. */
    etiqueta: string;
    alto: number;
    enCurso: boolean;
    /** Lo que dice la etiqueta al explorar el mes con el dedo: «Ago · ₡1.870.000». */
    texto: string;
  }[];
  descripcionDeMeses: string;
};

const COLORES = ["var(--c1)", "var(--c2)", "var(--c3)"];
const ALTO_MINIMO = 3;

export function flujoIngresosV2(
  entrada: {
    mes: string;
    enCurso: boolean;
    /** Día de hoy dentro del mes y días del mes (solo cuentan en el mes en curso). */
    hoy: number;
    diasDelMes: number;
    real: number;
    esperado: number;
    fuentes: FuenteDeEntrada[];
    /** Lo que entró sin fuente asignada. */
    sinFuente: number;
    estabilidad: {
      nivel: "estable" | "variable" | "irregular" | "sin_historia";
      cv: number | null;
      meses: number;
    };
    /** El ingreso total de los meses cerrados, en cualquier orden. */
    meses: { mes: string; total: number }[];
  },
  fmt: (n: number) => string,
): FlujoIngresosV2 {
  const e = entrada;

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  const faltan = e.fuentes
    .filter((f) => (f.estado === "pendiente" || f.estado === "parcial") && f.esperado > f.real)
    .map((f) => ({ ...f, falta: f.esperado - f.real }));
  // Lo que entró sin fuente puede ser justo lo que falta: no se cuenta dos veces.
  const sinFuente = Math.max(0, e.sinFuente);
  const totalQueFalta = Math.max(0, faltan.reduce((s, f) => s + f.falta, 0) - sinFuente);
  const una = faltan[0];
  let veredicto: FlujoIngresosV2["veredicto"];
  if (!(e.real > 0) && !(e.esperado > 0)) {
    veredicto = {
      texto: e.enCurso
        ? "Todavía no hay ingresos este mes"
        : `Sin ingresos en ${MES_LARGO[indice(e.mes)]!}`,
      tono: "neutro",
    };
  } else if (faltan.length === 0) {
    veredicto = { texto: "Entró todo lo esperado", tono: "pos" };
  } else if (!(totalQueFalta > 0)) {
    veredicto = { texto: `Asigná la fuente de ${fmt(sinFuente)}`, tono: "info" };
  } else if (sinFuente > 0) {
    veredicto = {
      texto: `${e.enCurso ? "Faltan" : "Faltaron"} ${fmt(totalQueFalta)}`,
      tono: e.enCurso ? "info" : "aviso",
    };
  } else if (!e.enCurso) {
    veredicto = {
      texto:
        faltan.length === 1
          ? `Faltó 1 ingreso: ${fmt(totalQueFalta)}`
          : `Faltaron ${faltan.length} ingresos: ${fmt(totalQueFalta)}`,
      tono: "aviso",
    };
  } else {
    veredicto = {
      texto:
        faltan.length === 1
          ? `Falta 1 ingreso: ${fmt(totalQueFalta)}${
              una?.seEsperaEl ? ` el ${diaYMes(una.seEsperaEl)}` : ""
            }`
          : `Faltan ${faltan.length} ingresos: ${fmt(totalQueFalta)}`,
      tono: "info",
    };
  }

  // ── De dónde viene: lo recibido por fuente, y lo que falta en gris ───────────────────────
  const base = Math.max(e.esperado, e.real);
  const pct = (v: number) => (base > 0 ? Math.round((v / base) * 100) : 0);
  const conIngreso = e.fuentes.filter((f) => f.real > 0).sort((a, b) => b.real - a.real);
  const conColor = conIngreso.slice(0, FUENTES_CON_COLOR);
  const otros =
    conIngreso.slice(FUENTES_CON_COLOR).reduce((s, f) => s + f.real, 0) + Math.max(0, e.sinFuente);
  const porRecibir = e.esperado - e.real;
  const tramos: TramoDeIngreso[] = [
    ...conColor.map((f, i) => ({
      nombre: f.nombre,
      ancho: pct(f.real),
      color: COLORES[i]!,
      pendiente: false,
    })),
    ...(otros > 0
      ? [{ nombre: "Otros", ancho: pct(otros), color: "var(--c4)", pendiente: false }]
      : []),
    ...(porRecibir > 0
      ? [{ nombre: "Por recibir", ancho: pct(porRecibir), color: "var(--s3)", pendiente: true }]
      : []),
  ].filter((t) => t.ancho > 0);

  // ── Cada fuente ─────────────────────────────────────────────────────────────────────────
  const tipo = (f: FuenteDeEntrada) => (f.recurrente ? "fijo" : "variable");
  const filas: FilaDeIngreso[] = e.fuentes.map((f) => {
    const entro = f.real > 0;
    const cuando = f.recibidoEl ? `Recibido el ${diaYMes(f.recibidoEl)}` : "Recibido";
    const detalle =
      f.estado === "parcial"
        ? `Recibido ${fmt(f.real)} de ${fmt(f.esperado)}`
        : f.estado === "no_esperado"
          ? `${cuando} · no estaba previsto`
          : f.estado === "de_mas"
            ? `${cuando} · más de lo esperado`
            : entro
              ? `${cuando} · ${tipo(f)}`
              : !e.enCurso
                ? "No se recibió"
                : f.seEsperaEl
                  ? `Se espera el ${diaYMes(f.seEsperaEl)}`
                  : "Por recibir";
    return {
      clave: f.clave,
      nombre: f.nombre,
      detalle,
      monto: fmt(entro ? f.real : f.esperado),
      icono: !entro ? "casa" : f.recurrente ? "maletin" : "rayo",
      tono: !entro ? null : f.recurrente ? "pos" : "info",
    };
  });
  if (e.sinFuente > 0)
    filas.push({
      clave: "sin-fuente",
      nombre: "Otros ingresos",
      detalle: "Sin fuente asignada",
      monto: fmt(e.sinFuente),
      icono: "rayo",
      tono: "info",
    });

  // ── Qué tan estable es ──────────────────────────────────────────────────────────────────
  const { nivel, cv, meses: mesesMedidos } = e.estabilidad;
  const porcentaje = `Varía ±${Math.round((cv ?? 0) * 100)} %`;
  const varia = `${porcentaje} en ${mesesMedidos} meses`;
  const estabilidad: FlujoIngresosV2["estabilidad"] =
    nivel === "sin_historia" || cv === null
      ? { texto: "Todavía sin historia", tono: "neu" }
      : { texto: varia, tono: nivel === "estable" ? "pos" : nivel === "variable" ? "neu" : "warn" };

  const cerrados = new Map(e.meses.map((m) => [m.mes, m.total]));
  const columnas = Array.from({ length: MESES_DE_INGRESO }, (_, i) => {
    const mes = mesMenos(e.mes, MESES_DE_INGRESO - 1 - i);
    return {
      mes,
      total: mes === e.mes ? e.real : (cerrados.get(mes) ?? 0),
      enCurso: mes === e.mes && e.enCurso,
    };
  });
  const mayor = Math.max(0, ...columnas.map((c) => c.total));
  const largo = (mes: string) => MES_LARGO[indice(mes)]!;
  const etiquetaDe = (mes: string) => MES_CORTO_DE_LA_ETIQUETA[indice(mes)]!;

  // El porcentaje sale de los meses cerrados ANTERIORES al que se mira: el «?» lo dice.
  const queEsEstabilidad = [
    // Sin nada recibido todavía, el mes en curso no tiene barra que señalar.
    e.enCurso && e.real > 0
      ? `Cada barra es lo que recibiste ese mes; la de ${largo(e.mes)} va más tenue porque sigue en curso.`
      : "Cada barra es lo que recibiste ese mes.",
    ...(nivel === "sin_historia" || cv === null
      ? [
          `Para decirte cuánto varían tus ingresos hacen falta tres meses cerrados antes de ${largo(e.mes)}.`,
        ]
      : [
          `«${porcentaje.replace(" %", "\u00a0%")}» es cuánto cambian tus ingresos de un mes a otro, sin contar ${largo(e.mes)}: cuanto más bajo, más parejos.`,
          "Si varían mucho, conviene planear con el más bajo de los meses con ingresos.",
        ]),
  ].join(" ");

  return {
    ojo: e.enCurso ? `Día ${e.hoy} de ${e.diasDelMes}` : "Mes cerrado",
    etiqueta: e.esperado > 0 ? `Recibido · de ${fmt(e.esperado)} esperados` : "Recibido este mes",
    recibido: e.real,
    veredicto,
    avance: e.esperado > 0 ? `${Math.round((e.real / e.esperado) * 100)} % recibido` : null,
    tramos,
    descripcionDeTramos: tramos.map((t) => `${t.nombre} ${t.ancho} %`).join(", "),
    filas,
    estabilidad,
    queEsEstabilidad,
    meses: columnas.map((c) => ({
      mes: c.mes,
      etiqueta: etiquetaDe(c.mes),
      alto:
        mayor > 0 && c.total > 0 ? Math.max(ALTO_MINIMO, Math.round((c.total / mayor) * 100)) : 0,
      enCurso: c.enCurso,
      texto: `${etiquetaDe(c.mes)} · ${fmt(c.total)}${c.enCurso ? " a hoy" : ""}`,
    })),
    descripcionDeMeses:
      `Ingresos de ${largo(columnas[0]!.mes)} a ${largo(e.mes)}. ` +
      columnas
        .map((c) => `${largo(c.mes)}${c.enCurso ? " (en curso)" : ""}: ${fmt(c.total)}`)
        .join("; ") +
      ".",
  };
}
