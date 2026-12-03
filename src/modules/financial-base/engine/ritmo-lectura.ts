/**
 * Cómo se LEE el ritmo del mes: la frase y el tono del veredicto de «libre para gastar».
 *
 * Vive acá, y no en el panel, porque la misma frase aparece en dos pantallas —el titular de Hoy y
 * la trayectoria de Flujo · Gastos— y dos redacciones del mismo veredicto son dos productos que no
 * se ponen de acuerdo. Puro: recibe el formato de moneda.
 */
import type { LibreParaGastar } from "@/modules/financial-base/engine/free-to-spend";

export type TonoRitmo = "pos" | "neg" | "aviso" | "neutro";

export type LecturaRitmo = { frase: string; tono: TonoRitmo };

export function lecturaDelRitmo(libre: LibreParaGastar, fmt: (n: number) => string): LecturaRitmo {
  if (libre.veredicto === "sin_presupuesto") {
    return {
      frase:
        "Este mes no tiene presupuesto de gasto. Repartilo y acá vas a ver cuánto te queda libre.",
      tono: "aviso",
    };
  }
  // Que ya no quede nada libre manda sobre el ritmo: es la noticia.
  if (libre.monto < 0) {
    return {
      frase: `Ya gastaste o comprometiste ${fmt(-libre.monto)} más de lo que entra este mes.`,
      tono: "neg",
    };
  }
  const abs = fmt(Math.abs(libre.desvio));
  switch (libre.veredicto) {
    case "mes_recien_abierto":
      return { frase: "Mes recién iniciado: todavía no hay ritmo que medir.", tono: "neutro" };
    case "por_encima":
      return { frase: `Vas ${abs} por encima del ritmo ideal.`, tono: "aviso" };
    case "por_debajo":
      return { frase: `Vas ${abs} por debajo del ritmo ideal.`, tono: "pos" };
    default:
      return { frase: "Vas al ritmo del mes.", tono: "pos" };
  }
}

/** Una fila por día para el gráfico: `Real` falta en los días que todavía no llegan. */
export type PuntoRitmoGrafico = { x: string; Ideal: number; Real?: number };

export function serieDelRitmo(libre: LibreParaGastar): PuntoRitmoGrafico[] {
  return libre.ritmo.map((p) =>
    p.real === null
      ? { x: String(p.dia), Ideal: p.ideal }
      : { x: String(p.dia), Ideal: p.ideal, Real: p.real },
  );
}
