/**
 * Patrimonio · Indicadores de `/m` v2 — todo lo que la pantalla escribe. Puro: los componentes
 * (`patrimonio-indicadores-v2.tsx` y `serie-del-dolar-v2.tsx`) no deciden un texto ni un trazo.
 *
 * La pantalla es la del mockup `Patrimonio-Indicadores.dc.html`: el dólar de venta con lo que
 * cambió, su serie (30 D · 1 A · 5 A), cuatro indicadores con lo que significan y «Qué significa
 * para vos».
 *
 * Nada se decide de nuevo: los valores y la serie son los indicadores que la app ya guarda del
 * BCCR; las deudas atadas a la tasa básica, las del resumen de deudas.
 */

import { diaDeLaEtiqueta, puntoEnLienzo, type PuntoExplorable } from "./explorar-v2";

/** El lienzo del gráfico del mockup: 318 × 90, con la cuadrícula en 10, 45 y 80. El trazo del
 * mockup se mueve entre 26 y 55: esa es la franja que ocupa acá, del máximo al mínimo. */
export const LIENZO_DE_INDICADORES = { x0: 6, x1: 312, tope: 26, base: 55 } as const;
/** Cuántos puntos lleva un trazo como mucho: de una serie diaria de cinco años se toma uno cada tanto. */
export const PUNTOS_DEL_TRAZO = 60;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const DIA = 86_400_000;

const r1 = (n: number) => Math.round(n * 10) / 10;
const aDias = (iso: string) => Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DIA);

export type RangoDelDolar = {
  id: "30d" | "1a" | "5a";
  /** «30 D», «1 A», «5 A». */
  etiqueta: string;
  /** «Últimos 30 días». */
  titulo: string;
  /** El trazo de ese rango; `null` si no hay al menos dos datos que unir. */
  trazo: {
    linea: string;
    punto: { x: number; y: number };
    descripcion: string;
    /** Cada dato, para explorarlo con el dedo: «12 dic · ₡512,34». */
    explorar: PuntoExplorable[];
  } | null;
};

export type PatrimonioIndicadoresV2 = {
  /** «Fuente: BCCR · actualizado hoy». */
  ojo: string;
  /** «512,34», sin el símbolo; `null` si todavía no hay dato. */
  venta: string | null;
  /** «+₡1,20 frente a ayer». */
  variacion: string;
  rangos: RangoDelDolar[];
  fichas: { etiqueta: string; valor: string; nota: string }[];
  /** «Qué significa para vos»: lo que le cuesta a la persona un punto más de tasa básica. */
  paraVos: string;
};

export type EntradaDeIndicadores = {
  hoyISO: string;
  /** El dólar de venta, del dato más viejo al más nuevo (hasta cinco años). */
  venta: { fecha: string; valor: number }[];
  /** El último valor de cada indicador; `null` si todavía no se ingirió. */
  compra: number | null;
  tasaBasica: number | null;
  inflacion: number | null;
  politicaMonetaria: number | null;
  /** Las deudas con saldo atadas a la tasa básica, en la moneda de la persona. */
  deudasATasaBasica: { nombre: string; saldo: number }[];
};

/** Cuántos días mira cada rango. */
const DIAS_DEL_RANGO = { "30d": 30, "1a": 365, "5a": 365 * 5 } as const;

function trazoDe(
  serie: EntradaDeIndicadores["venta"],
  fmt2: (n: number) => string,
): RangoDelDolar["trazo"] {
  if (serie.length < 2) return null;
  // De una serie larga, uno cada tanto, contando desde el último para que el último siempre esté.
  const paso = Math.ceil(serie.length / PUNTOS_DEL_TRAZO);
  const puntos = serie.filter((_, i) => (serie.length - 1 - i) % paso === 0);
  const { x0, x1, tope, base } = LIENZO_DE_INDICADORES;
  const valores = puntos.map((p) => p.valor);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const desde = aDias(puntos[0]!.fecha);
  const dias = aDias(puntos[puntos.length - 1]!.fecha) - desde;
  // El eje es el tiempo: un fin de semana sin dato no acerca los puntos.
  const x = (p: (typeof puntos)[number]) =>
    r1(x0 + ((x1 - x0) * (aDias(p.fecha) - desde)) / Math.max(1, dias));
  // Si no varió nada, el trazo va por el medio: no hay rango con qué estirarlo.
  const y = (v: number) =>
    r1(max > min ? base - ((base - tope) * (v - min)) / (max - min) : (base + tope) / 2);
  const primero = puntos[0]!;
  const ultimo = puntos[puntos.length - 1]!;
  return {
    linea: puntos.map((p, i) => `${i === 0 ? "M" : "L"}${x(p)} ${y(p.valor)}`).join(""),
    punto: { x: x(ultimo), y: y(ultimo.valor) },
    explorar: puntos.map((p) =>
      puntoEnLienzo(
        p.fecha,
        x(p),
        y(p.valor),
        `${diaDeLaEtiqueta(p.fecha)}${dias > 330 ? ` ${p.fecha.slice(2, 4)}` : ""} · ₡${fmt2(p.valor)}`,
        { ancho: 318, alto: 90 },
      ),
    ),
    descripcion:
      ultimo.valor === primero.valor
        ? `Serie del tipo de cambio de venta: se mantiene en ₡${fmt2(ultimo.valor)}`
        : `Serie del tipo de cambio de venta: ${ultimo.valor > primero.valor ? "sube" : "baja"} de ₡${fmt2(primero.valor)} a ₡${fmt2(ultimo.valor)}`,
  };
}

export function patrimonioIndicadoresV2(
  entrada: EntradaDeIndicadores,
  fmt: (n: number) => string,
  /** «512,34»: dos decimales con la puntuación de la casa, sin símbolo. */
  fmt2: (n: number) => string,
): PatrimonioIndicadoresV2 {
  const e = entrada;
  const hoy = aDias(e.hoyISO);
  const ultimo = e.venta.at(-1) ?? null;
  const anterior = e.venta.at(-2) ?? null;

  // ── El ojo: de cuándo es el dato ────────────────────────────────────────────────────────
  let cuando = "sin datos todavía";
  if (ultimo) {
    const hace = hoy - aDias(ultimo.fecha);
    cuando =
      hace <= 0
        ? "actualizado hoy"
        : hace === 1
          ? "actualizado ayer"
          : `dato del ${Number(ultimo.fecha.slice(8, 10))} ${MESES[Number(ultimo.fecha.slice(5, 7)) - 1]}`;
  }

  // ── Lo que cambió contra el dato anterior ───────────────────────────────────────────────
  let variacion = "Todavía no hay datos del BCCR";
  if (ultimo && !anterior) variacion = "Primer dato registrado";
  else if (ultimo && anterior) {
    const cambio = Math.round((ultimo.valor - anterior.valor) * 100) / 100;
    // «Ayer» solo si de verdad son días seguidos; un lunes se compara con el viernes.
    const contra =
      aDias(ultimo.fecha) - aDias(anterior.fecha) === 1 ? "a ayer" : "al dato anterior";
    variacion =
      cambio === 0
        ? `Sin cambios frente ${contra}`
        : `${cambio > 0 ? "+" : "−"}₡${fmt2(Math.abs(cambio))} frente ${contra}`;
  }

  // ── La serie ────────────────────────────────────────────────────────────────────────────
  const referencia = ultimo ? aDias(ultimo.fecha) : hoy;
  const desde = (dias: number) => e.venta.filter((p) => aDias(p.fecha) >= referencia - dias);
  const rangos: RangoDelDolar[] = [
    {
      id: "30d",
      etiqueta: "30 D",
      titulo: "Últimos 30 días",
      trazo: trazoDe(desde(DIAS_DEL_RANGO["30d"]), fmt2),
    },
    {
      id: "1a",
      etiqueta: "1 A",
      titulo: "Último año",
      trazo: trazoDe(desde(DIAS_DEL_RANGO["1a"]), fmt2),
    },
    {
      id: "5a",
      etiqueta: "5 A",
      titulo: "Últimos 5 años",
      trazo: trazoDe(desde(DIAS_DEL_RANGO["5a"]), fmt2),
    },
  ];

  // ── Qué significa para vos: un punto más de tasa básica sobre lo que se debe atado a ella ─
  const atadas = e.deudasATasaBasica.filter((d) => d.saldo > 0);
  // Un punto anual sobre el saldo, repartido en doce meses: lo que suben los intereses.
  const masAlMes = Math.round((atadas.reduce((s, d) => s + d.saldo, 0) * 0.01) / 12);
  const paraVos =
    atadas.length === 0 || masAlMes === 0
      ? "No tenés deudas atadas a la tasa básica: si sube, tus cuotas no cambian."
      : atadas.length === 1
        ? `Si la tasa básica sube 1 punto, «${atadas[0]!.nombre}» cuesta unos ${fmt(masAlMes)} más al mes.`
        : `Si la tasa básica sube 1 punto, tus ${atadas.length} deudas atadas a ella cuestan unos ${fmt(masAlMes)} más al mes.`;

  const porcentaje = (v: number | null) => (v === null ? "—" : `${fmt2(v)} %`);
  return {
    ojo: `Fuente: BCCR · ${cuando}`,
    venta: ultimo ? fmt2(ultimo.valor) : null,
    variacion,
    rangos,
    fichas: [
      {
        etiqueta: "Dólar · compra",
        valor: e.compra === null ? "—" : `₡${fmt2(e.compra)}`,
        nota: "Si recibís dólares",
      },
      {
        etiqueta: "Tasa básica pasiva",
        valor: porcentaje(e.tasaBasica),
        nota: "Mueve tu préstamo",
      },
      {
        etiqueta: "Inflación interanual",
        valor: porcentaje(e.inflacion),
        nota: "Lo que pierde tu efectivo",
      },
      {
        etiqueta: "Política monetaria",
        valor: porcentaje(e.politicaMonetaria),
        nota: "Anticipa las tasas",
      },
    ],
    paraVos,
  };
}
