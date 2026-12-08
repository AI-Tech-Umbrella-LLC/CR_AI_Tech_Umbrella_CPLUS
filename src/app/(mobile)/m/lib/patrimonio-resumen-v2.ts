/**
 * Patrimonio · Resumen de `/m` v2 — todo lo que la pantalla escribe. Puro: los componentes
 * (`patrimonio-resumen-v2.tsx` y `como-ha-crecido-v2.tsx`) no deciden un texto, un trazo ni un
 * color.
 *
 * La pantalla es la del mockup `Patrimonio-Resumen.dc.html`: el patrimonio neto con lo que cambió
 * este mes, «Cómo ha crecido» (6 M · 1 A · Todo) y «De qué está hecho».
 *
 * Nada se decide de nuevo: el neto, los activos, las deudas, el cambio contra el último cierre y
 * la composición por clase son los del resumen de patrimonio (`getRichLifeSummary`); la serie es
 * la de cierres mensuales (`getNetWorthHistory`).
 */

import { mesDeLaEtiqueta, puntoEnLienzo, type PuntoExplorable } from "./explorar-v2";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
/** El lienzo del gráfico del mockup: 318 × 120, con la cuadrícula en 20, 65 y 110. */
export const LIENZO_DE_PATRIMONIO = { x0: 6, x1: 312, tope: 20, base: 110 } as const;
/** Cuánto aire deja el trazo abajo y arriba, en partes de lo que varía: como en el mockup. */
const AIRE = { abajo: 0.2, arriba: 0.15 } as const;
/** Los colores de la composición, en el orden del mockup (de la clase mayor a la menor). */
const COLORES = ["var(--c1)", "var(--c4)", "var(--c2)", "var(--c3)", "var(--c6)"] as const;

const r1 = (n: number) => Math.round(n * 10) / 10;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type RangoDePatrimonio = {
  id: "6m" | "1a" | "todo";
  /** «6 M», «1 A», «Todo». */
  etiqueta: string;
  /** El trazo de ese rango; `null` si no hay al menos dos cierres que unir. */
  grafico: {
    linea: string;
    area: string;
    punto: { x: number; y: number };
    descripcion: string;
    eje: { texto: string; ultimo: boolean }[];
    /** Cada cierre, para explorarlo con el dedo: «Ago · ₡18.250.000». */
    explorar: PuntoExplorable[];
  } | null;
};

export type PatrimonioResumenV2 = {
  neto: number;
  veredicto: {
    texto: string;
    tono: "pos" | "neg" | "neutro";
    /** La flecha del mockup, hacia arriba o hacia abajo; sin flecha si no hay con qué comparar. */
    flecha: "sube" | "baja" | null;
  };
  rangos: RangoDePatrimonio[];
  /** El rango que arranca marcado: «1 A», como en el mockup. */
  rangoInicial: RangoDePatrimonio["id"];
  composicion: {
    /** «Activos ₡23.635.000». */
    activos: string;
    tramos: {
      etiqueta: string;
      monto: string;
      /** Ancho en la barra, en porcentaje. */
      ancho: number;
      color: string;
      /** A dónde lleva el renglón, si esa clase tiene su pantalla. */
      href: string | null;
    }[];
    descripcion: string;
    /** «−₡4.490.000»; `null` si no se debe nada. */
    deudas: string | null;
  } | null;
};

/** Cuántos meses mira cada rango; «Todo» no tiene tope. */
const MESES_DEL_RANGO = { "6m": 6, "1a": 12 } as const;

function graficoDe(
  serie: { mes: string; neto: number }[],
  cuantos: string,
  fmt: (n: number) => string,
): RangoDePatrimonio["grafico"] {
  if (serie.length < 2) return null;
  const { x0, x1, tope, base } = LIENZO_DE_PATRIMONIO;
  const valores = serie.map((p) => p.neto);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  // Si no varió nada, el trazo va por el medio: no hay rango con qué estirarlo.
  const rango = max - min || Math.max(1, Math.abs(max));
  const piso = min - rango * AIRE.abajo;
  const techo = max + rango * AIRE.arriba;
  const x = (i: number) => r1(x0 + ((x1 - x0) * i) / (serie.length - 1));
  const y = (v: number) => r1(base - ((base - tope) * (v - piso)) / (techo - piso));

  const puntos = serie.map((p, i) => ({ x: x(i), y: y(p.neto) }));
  const linea = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join("");
  const ultimo = puntos[puntos.length - 1]!;
  const primero = serie[0]!;
  const final = serie[serie.length - 1]!;
  const verbo = final.neto > primero.neto ? "sube" : final.neto < primero.neto ? "baja" : null;

  // Con más de un año a la vista, el mes lleva su año.
  const conAnio = primero.mes.slice(0, 4) !== final.mes.slice(0, 4) && serie.length > 12;
  const rotulo = (mes: string) =>
    mayuscula(MESES[Number(mes.slice(5, 7)) - 1] ?? "") + (conAnio ? ` ${mes.slice(2, 4)}` : "");
  // Un rótulo cada tanto (cada tres meses en un año, como el mockup) y siempre el último; el
  // anterior al último se omite si le queda pegado.
  const paso = Math.max(1, Math.ceil((serie.length - 1) / 4));
  const fin = serie.length - 1;
  const indices = [
    ...Array.from({ length: Math.ceil(fin / paso) }, (_, i) => i * paso).filter(
      (i) => fin - i >= paso / 2,
    ),
    fin,
  ];

  return {
    linea,
    area: `${linea}L${ultimo.x} ${base}L${puntos[0]!.x} ${base}Z`,
    punto: ultimo,
    descripcion: `Patrimonio neto de ${cuantos}: ${
      verbo
        ? `${verbo} de ${fmt(primero.neto)} a ${fmt(final.neto)}`
        : `se mantiene en ${fmt(final.neto)}`
    }`,
    eje: indices.map((i) => ({ texto: rotulo(serie[i]!.mes), ultimo: i === serie.length - 1 })),
    explorar: serie.map((p, i) =>
      puntoEnLienzo(
        p.mes,
        puntos[i]!.x,
        puntos[i]!.y,
        `${mesDeLaEtiqueta(p.mes, conAnio)} · ${fmt(p.neto)}`,
      ),
    ),
  };
}

export function patrimonioResumenV2(
  entrada: {
    neto: number;
    activos: number;
    deudas: number;
    /** Lo que cambió contra el último cierre (`wealthVelocity`); `null` si no hay cierre anterior. */
    cambio: number | null;
    /** Un punto por mes, del más viejo al de este mes (que lleva el neto de hoy). */
    historia: { mes: string; neto: number }[];
    /** Los activos por clase, con el nombre que les da la app. */
    clases: { etiqueta: string; valor: number }[];
  },
  fmt: (n: number) => string,
  /** «1,7»: un decimal con la puntuación de la casa. */
  fmtPct: (n: number) => string,
): PatrimonioResumenV2 {
  const e = entrada;

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  let veredicto: PatrimonioResumenV2["veredicto"];
  const cambio = e.cambio === null ? null : Math.round(e.cambio);
  if (cambio === null)
    veredicto = { texto: "Primer mes con registro", tono: "neutro", flecha: null };
  else if (cambio === 0)
    veredicto = { texto: "Sin cambios este mes", tono: "neutro", flecha: null };
  else {
    const signo = cambio > 0 ? "+" : "−";
    const antes = e.neto - cambio;
    // El porcentaje es contra lo que había al cierre; si ahí no había nada (o era negativo), no
    // hay porcentaje que valga.
    const parte = antes > 0 ? ` · ${signo}${fmtPct(Math.abs(cambio / antes) * 100)} %` : "";
    veredicto = {
      texto: `${signo}${fmt(Math.abs(cambio))} este mes${parte}`,
      tono: cambio > 0 ? "pos" : "neg",
      flecha: cambio > 0 ? "sube" : "baja",
    };
  }

  // ── Cómo ha crecido ─────────────────────────────────────────────────────────────────────
  const ultimos = (n: number) => e.historia.slice(-n);
  const rangos: RangoDePatrimonio[] = [
    {
      id: "6m",
      etiqueta: "6 M",
      grafico: graficoDe(ultimos(MESES_DEL_RANGO["6m"]), "los últimos seis meses", fmt),
    },
    {
      id: "1a",
      etiqueta: "1 A",
      grafico: graficoDe(ultimos(MESES_DEL_RANGO["1a"]), "los últimos doce meses", fmt),
    },
    { id: "todo", etiqueta: "Todo", grafico: graficoDe(e.historia, "todo el registro", fmt) },
  ];

  // ── De qué está hecho ───────────────────────────────────────────────────────────────────
  const clases = e.clases.filter((c) => c.valor > 0).sort((a, b) => b.valor - a.valor);
  const total = clases.reduce((s, c) => s + c.valor, 0);
  const tramos = clases.map((c, i) => ({
    etiqueta: c.etiqueta,
    monto: fmt(c.valor),
    ancho: r1((c.valor / total) * 100),
    color: COLORES[i % COLORES.length]!,
    href: /invers/i.test(c.etiqueta) ? "/m/inversiones" : null,
  }));

  return {
    neto: e.neto,
    veredicto,
    rangos,
    rangoInicial: "1a",
    composicion:
      tramos.length > 0 || e.deudas > 0
        ? {
            activos: `Activos ${fmt(e.activos)}`,
            tramos,
            descripcion: clases
              .map((c) => `${c.etiqueta} ${Math.round((c.valor / total) * 100)} %`)
              .join(", "),
            deudas: e.deudas > 0 ? `−${fmt(e.deudas)}` : null,
          }
        : null,
  };
}
