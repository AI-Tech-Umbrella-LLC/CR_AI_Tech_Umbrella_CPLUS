/**
 * Cómo se LEE la pantalla de Ingresos: el titular, la barra «de dónde viene», las filas de
 * fuentes y la estabilidad, ya en palabras. Puro: el componente no redacta ni calcula un ancho.
 */
import type {
  EstadoDeFuente,
  InteligenciaDeIngreso,
  NivelDeEstabilidad,
} from "@/modules/financial-base/engine/ingresos-inteligencia";
import { parteLegible } from "@/modules/financial-base/engine/parte-legible";

export type TonoIngreso = "pos" | "info" | "aviso" | "neutro";

export type TitularDeIngresos = {
  etiqueta: string;
  monto: number;
  frase: string;
  tono: TonoIngreso;
};

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

export function titularDeIngresos(
  i: InteligenciaDeIngreso,
  fmt: (n: number) => string,
): TitularDeIngresos {
  const etiqueta =
    i.esperado > 0 ? `Recibido este mes · de ${fmt(i.esperado)} esperados` : "Recibido este mes";
  const pendientes = i.fuentes.filter((f) => f.estado === "pendiente" || f.estado === "parcial");
  const falta = pendientes.reduce((s, f) => s + Math.max(0, f.esperado - f.real), 0);

  if (!(i.esperado > 0)) {
    return {
      etiqueta,
      monto: i.real,
      frase:
        i.real > 0
          ? "Este mes no tenía ingresos agendados: todo lo que entró es extra."
          : "Este mes no tiene ingresos agendados. Agregá tus fuentes y acá vas a ver qué falta por entrar.",
      tono: i.real > 0 ? "info" : "aviso",
    };
  }
  if (pendientes.length > 0) {
    const n = pendientes.length;
    return {
      etiqueta,
      monto: i.real,
      frase: `${plural(n, "Falta", "Faltan")} ${n} ${plural(n, "ingreso", "ingresos")} por entrar: ${fmt(falta)}.`,
      tono: "info",
    };
  }
  if (i.diferencia > 0 && i.real >= i.esperado * 1.005) {
    return {
      etiqueta,
      monto: i.real,
      frase: `Entró todo lo esperado y ${fmt(i.diferencia)} más.`,
      tono: "pos",
    };
  }
  return { etiqueta, monto: i.real, frase: "Entró todo lo esperado.", tono: "pos" };
}

export type SegmentoDeOrigen = {
  clave: string;
  nombre: string;
  /** Ancho de la barra, en % del total (recibido + por recibir). */
  ancho: number;
  /** Puesto de color (0…4) para lo recibido; `null` = neutro («otras» y «por recibir»). */
  puesto: number | null;
  porRecibir: boolean;
  /** «₡1.300.000 · 70 %». */
  detalle: string;
};

/** Cuántas fuentes llevan color propio antes de agruparse en «Otras». */
export const FUENTES_CON_COLOR = 4;

/**
 * La barra «de dónde viene»: un tramo por fuente que ya trajo plata (las más chicas, juntas en
 * «Otras»), y al final lo que falta por recibir. El 100 % es lo recibido más lo pendiente, así
 * que la barra también dice cuánto del mes ya entró.
 */
export function segmentosDeOrigen(
  i: InteligenciaDeIngreso,
  fmt: (n: number) => string,
): SegmentoDeOrigen[] {
  const porRecibir = i.fuentes.reduce(
    (s, f) => s + (f.esperado > 0 ? Math.max(0, f.esperado - f.real) : 0),
    0,
  );
  const total = i.real + porRecibir;
  if (!(total > 0)) return [];
  const pct = (v: number) => Math.round((v / total) * 1000) / 10;
  const detalle = (v: number) => `${fmt(v)} · ${parteLegible(v / total)}`;

  const conIngreso = i.fuentes.filter((f) => f.real > 0);
  const propias = conIngreso.slice(0, FUENTES_CON_COLOR);
  const resto = conIngreso.slice(FUENTES_CON_COLOR);
  const otras = resto.reduce((s, f) => s + f.real, 0) + i.sinFuente;

  const segmentos: SegmentoDeOrigen[] = propias.map((f, puesto) => ({
    clave: f.clave,
    nombre: f.nombre,
    ancho: pct(f.real),
    puesto,
    porRecibir: false,
    detalle: detalle(f.real),
  }));
  if (otras > 0)
    segmentos.push({
      clave: "__otras__",
      nombre: resto.length > 0 ? `Otras ${resto.length + (i.sinFuente > 0 ? 1 : 0)}` : "Sin fuente",
      ancho: pct(otras),
      puesto: null,
      porRecibir: false,
      detalle: detalle(otras),
    });
  if (porRecibir > 0)
    segmentos.push({
      clave: "__por_recibir__",
      nombre: "Por recibir",
      ancho: pct(porRecibir),
      puesto: null,
      porRecibir: true,
      detalle: detalle(porRecibir),
    });
  return segmentos;
}

export const ETIQUETA_DE_ESTADO: Record<EstadoDeFuente, string> = {
  recibido: "Recibido",
  de_mas: "Recibido de más",
  parcial: "Parcial",
  pendiente: "Por recibir",
  no_esperado: "No agendado",
};

export type FilaDeFuente = {
  clave: string;
  nombre: string;
  estado: EstadoDeFuente;
  etiquetaEstado: string;
  /** «de ₡370.000 esperados», «fijo», «variable»… lo que califica al monto. */
  detalle: string;
  monto: string;
  extraordinario: boolean;
};

export function filasDeFuentes(
  i: InteligenciaDeIngreso,
  fmt: (n: number) => string,
): FilaDeFuente[] {
  const filas: FilaDeFuente[] = i.fuentes.map((f) => {
    const partes: string[] = [f.recurrente ? "Recurrente" : "Sin recurrencia"];
    if (f.estado === "parcial" || f.estado === "pendiente" || f.estado === "de_mas")
      partes.push(`de ${fmt(f.esperado)} esperados`);
    if (f.extraordinario && f.recurrente && f.promedio !== null)
      partes.push(`más del doble de su promedio (${fmt(f.promedio)})`);
    return {
      clave: f.clave,
      nombre: f.nombre,
      estado: f.estado,
      etiquetaEstado: ETIQUETA_DE_ESTADO[f.estado],
      detalle: partes.join(" · "),
      // De lo pendiente se muestra lo que se espera; del resto, lo que entró.
      monto: fmt(f.estado === "pendiente" ? f.esperado : f.real),
      extraordinario: f.extraordinario,
    };
  });
  if (i.sinFuente > 0)
    filas.push({
      clave: "__sin_fuente__",
      nombre: "Sin fuente asignada",
      estado: "no_esperado",
      etiquetaEstado: ETIQUETA_DE_ESTADO.no_esperado,
      detalle: "Ingresos registrados sin asociar a una fuente",
      monto: fmt(i.sinFuente),
      extraordinario: true,
    });
  return filas;
}

const NIVEL: Record<NivelDeEstabilidad, { etiqueta: string; tono: TonoIngreso }> = {
  estable: { etiqueta: "Estable", tono: "pos" },
  variable: { etiqueta: "Variable", tono: "info" },
  irregular: { etiqueta: "Irregular", tono: "aviso" },
  sin_historia: { etiqueta: "Sin historia todavía", tono: "neutro" },
};

export type LecturaDeEstabilidad = {
  etiqueta: string;
  tono: TonoIngreso;
  /** «Varía ±4 % en 6 meses», o por qué no se puede decir. */
  frase: string;
  /** Barras de la serie: alto 0…100 relativo al mayor; la última puede ser el mes en curso. */
  barras: { mes: string; etiqueta: string; alto: number; enCurso: boolean; valor: string }[];
  descripcion: string;
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesCorto = (m: string) => MESES[Number(m.slice(5, 7)) - 1] ?? m;

export function leerEstabilidad(
  i: InteligenciaDeIngreso,
  serie: { mes: string; total: number }[],
  enCurso: { mes: string; total: number },
  fmt: (n: number) => string,
): LecturaDeEstabilidad {
  const { nivel, cv, meses } = i.estabilidad;
  const frase =
    cv === null
      ? "Hacen falta al menos tres meses cerrados para decir qué tan parejo es tu ingreso."
      : `Varía ±${Math.round(cv * 100)} % en ${meses} ${plural(meses, "mes", "meses")}.`;
  const todos = [...serie.map((s) => ({ ...s, enCurso: false })), { ...enCurso, enCurso: true }];
  const mayor = Math.max(0, ...todos.map((t) => t.total));
  const barras = todos.map((t) => ({
    mes: t.mes,
    etiqueta: mesCorto(t.mes),
    // Un mes con ingreso nunca queda en una barra invisible.
    alto: mayor > 0 && t.total > 0 ? Math.max(3, Math.round((t.total / mayor) * 100)) : 0,
    enCurso: t.enCurso,
    valor: fmt(t.total),
  }));
  const lista = barras.map((b) => `${b.etiqueta}${b.enCurso ? " (en curso)" : ""} ${b.valor}`);
  return {
    ...NIVEL[nivel],
    frase,
    barras,
    descripcion: `Ingreso por mes: ${lista.join(", ")}. ${NIVEL[nivel].etiqueta}. ${frase}`,
  };
}

/** «₡1.120.000 = ₡1.000.000 agendados + ₡120.000 de lo variable (promedio de 3 meses)». */
export function leerProximoMes(i: InteligenciaDeIngreso, fmt: (n: number) => string): string {
  const p = i.proximoMes;
  if (!(p.estimado > 0)) return "Todavía no hay con qué estimar el mes que viene.";
  if (!(p.variable > 0))
    return `${fmt(p.recurrente)} agendados. No hay ingreso variable reciente que sumar.`;
  const n = p.mesesDeVariable;
  return `${fmt(p.recurrente)} agendados + ${fmt(p.variable)} de lo variable (promedio de ${n} ${plural(n, "mes", "meses")}).`;
}
