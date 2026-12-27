/**
 * Patrimonio · Inversiones de `/m` v2 — todo lo que la pantalla escribe. Puro: los componentes
 * (`patrimonio-inversiones-v2.tsx` y `ver-las-posiciones-v2.tsx`) no deciden un texto, un trazo ni
 * un color.
 *
 * La pantalla es la del mockup `Patrimonio-Inversiones.dc.html`: lo que valen las inversiones con
 * lo que ganan sobre lo aportado, «Valor frente a aportes» (los últimos doce meses) y «En qué
 * está» (las clases en una barra y las posiciones mayores).
 *
 * Nada se decide de nuevo: el valor, lo aportado (el costo) y el rendimiento de cada posición son
 * los del portafolio (`getPortfolioReport`); la serie es la de las fotos diarias del portafolio,
 * que guardan las dos cifras.
 */

import { mesDeLaEtiqueta, puntoEnLienzo, type PuntoExplorable } from "./explorar-v2";

/** El lienzo del gráfico del mockup: 318 × 120, con la cuadrícula en 20, 65 y 110. */
export const LIENZO_DE_INVERSIONES = { x0: 6, x1: 312, tope: 20, base: 110 } as const;
/** Cuánto aire deja el trazo abajo y arriba, en partes de lo que varía: en el mockup el mínimo
 * cae en 96 y el máximo en 30, o sea 14 y 10 de los 66 px que los separan. */
const AIRE = { abajo: 14 / 66, arriba: 10 / 66 } as const;
/** Cuántos meses mira el gráfico: «Doce meses», como el mockup. */
export const MESES_A_LA_VISTA = 12;
/** Cuántas posiciones caben en la tarjeta; el resto queda detrás de «Ver las N». */
export const POSICIONES_A_LA_VISTA = 3;
/** Los colores de las clases, en el orden del mockup (de la mayor a la menor). */
const COLORES = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c6)"] as const;
/** Con más clases que colores, las menores se juntan en una sola. */
const LAS_DEMAS = "Otras clases";
const EN_PALABRAS = [
  "Dos",
  "Tres",
  "Cuatro",
  "Cinco",
  "Seis",
  "Siete",
  "Ocho",
  "Nueve",
  "Diez",
  "Once",
  "Doce",
] as const;

const r1 = (n: number) => Math.round(n * 10) / 10;

type Tono = "pos" | "neg" | "neutro";

export type PosicionV2 = {
  id: string;
  nombre: string;
  /** «Renta variable · 46 %»: la clase y cuánto pesa en el total. */
  detalle: string;
  /** El color de su clase, el mismo de la barra. */
  color: string;
  monto: string;
  /** «+18,2 %»; `null` si no hay costo contra qué medirlo. */
  rendimiento: { texto: string; tono: Tono } | null;
  /** «Precio del 26 dic, 14:05», solo si el precio no es reciente. */
  precioConHora?: string;
};

export type PatrimonioInversionesV2 = {
  /** «4 posiciones». */
  ojo: string;
  valor: number;
  veredicto: {
    texto: string;
    tono: Tono;
    /** La flecha del mockup, hacia arriba o hacia abajo; sin flecha si no hay diferencia. */
    flecha: "sube" | "baja" | null;
  };
  /** `null` si no hay posiciones. Con posiciones pero sin dos meses de fotos, no hay `trazo`. */
  frenteAAportes: {
    trazo: {
      valor: string;
      area: string;
      aportado: string;
      punto: { x: number; y: number };
      descripcion: string;
      /** Cada mes, para explorarlo con el dedo: «Jun · ₡5.380.000 · aportado ₡4.850.000». */
      explorar: PuntoExplorable[];
    } | null;
    nota: string;
  } | null;
  enQueEsta: {
    tramos: { etiqueta: string; ancho: number; color: string }[];
    descripcion: string;
    /** Todas, de la mayor a la menor; la tarjeta muestra las primeras. */
    posiciones: PosicionV2[];
    /** «Ver las 4»; `null` si ya están todas a la vista. */
    verTodas: string | null;
  } | null;
  vacio: { titulo: string; nota: string } | null;
};

export type EntradaDeInversiones = {
  /** Lo que vale hoy el portafolio y lo que costó, en la moneda de la persona. */
  valor: number;
  aportado: number;
  /** Un punto por mes, del más viejo al de este mes (que lleva las cifras de hoy). */
  historia: { mes: string; valor: number; aportado: number }[];
  posiciones: {
    id: string;
    nombre: string;
    clase: string;
    valor: number;
    aportado: number;
    /** Cotiza, pero hoy no hay precio: su valor es el costo, de relleno. */
    sinPrecio: boolean;
    precioConHora?: string;
  }[];
};

/**
 * De las fotos diarias, el cierre de cada mes: la última fecha con foto. En un hogar cada persona
 * tiene su foto del día con sus propias posiciones, así que las de una misma fecha se suman. El
 * mes en curso va con las cifras de hoy, haya o no foto todavía.
 */
export function cierresDeMes(
  fotos: { fecha: string; valor: number; aportado: number }[],
  hoy: { mes: string; valor: number; aportado: number },
): EntradaDeInversiones["historia"] {
  const porFecha = new Map<string, { valor: number; aportado: number }>();
  for (const f of fotos) {
    const d = porFecha.get(f.fecha) ?? { valor: 0, aportado: 0 };
    porFecha.set(f.fecha, { valor: d.valor + f.valor, aportado: d.aportado + f.aportado });
  }
  const porMes = new Map<string, { valor: number; aportado: number }>();
  for (const fecha of [...porFecha.keys()].sort()) {
    const mes = fecha.slice(0, 7);
    if (mes < hoy.mes) porMes.set(mes, porFecha.get(fecha)!);
  }
  return [...[...porMes.entries()].map(([mes, d]) => ({ mes, ...d })), hoy];
}

function trazoDe(
  serie: EntradaDeInversiones["historia"],
  fmt: (n: number) => string,
): NonNullable<PatrimonioInversionesV2["frenteAAportes"]>["trazo"] {
  if (serie.length < 2) return null;
  const { x0, x1, tope, base } = LIENZO_DE_INVERSIONES;
  // Las dos líneas comparten escala: la distancia entre ellas es la ganancia.
  const todos = serie.flatMap((p) => [p.valor, p.aportado]);
  const min = Math.min(...todos);
  const max = Math.max(...todos);
  // Si no varió nada, el trazo va por el medio: no hay rango con qué estirarlo.
  const rango = max - min || Math.max(1, Math.abs(max));
  const piso = min - rango * AIRE.abajo;
  const techo = max + rango * AIRE.arriba;
  const x = (i: number) => r1(x0 + ((x1 - x0) * i) / (serie.length - 1));
  const y = (v: number) => r1(base - ((base - tope) * (v - piso)) / (techo - piso));
  const camino = (de: (p: EntradaDeInversiones["historia"][number]) => number) =>
    serie.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)} ${y(de(p))}`).join("");

  const valor = camino((p) => p.valor);
  const final = serie[serie.length - 1]!;
  const punto = { x: x(serie.length - 1), y: y(final.valor) };
  const diferencia = Math.round(final.valor - final.aportado);
  return {
    valor,
    area: `${valor}L${punto.x} ${base}L${x(0)} ${base}Z`,
    explorar: serie.map((p, i) =>
      puntoEnLienzo(
        p.mes,
        x(i),
        y(p.valor),
        `${mesDeLaEtiqueta(p.mes, serie[0]!.mes.slice(0, 4) !== p.mes.slice(0, 4))} · ${fmt(p.valor)} · aportado ${fmt(p.aportado)}`,
      ),
    ),
    aportado: camino((p) => p.aportado),
    punto,
    descripcion: `${EN_PALABRAS[serie.length - 2]} meses: el valor termina ${
      diferencia > 0
        ? "por encima de lo aportado"
        : diferencia < 0
          ? "por debajo de lo aportado"
          : "igual que lo aportado"
    }`,
  };
}

export function patrimonioInversionesV2(
  entrada: EntradaDeInversiones,
  fmt: (n: number) => string,
  /** «14,6»: un decimal con la puntuación de la casa. */
  fmtPct: (n: number) => string,
): PatrimonioInversionesV2 {
  const e = entrada;
  const cuantas = e.posiciones.length;

  if (cuantas === 0)
    return {
      ojo: "Sin inversiones",
      valor: 0,
      veredicto: { texto: "Todavía no hay inversiones registradas", tono: "neutro", flecha: null },
      frenteAAportes: null,
      enQueEsta: null,
      vacio: {
        titulo: "Empezá por la primera",
        nota: "Registrá una inversión y acá vas a ver cuánto vale frente a lo que aportaste.",
      },
    };

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  const ganancia = Math.round(e.valor - e.aportado);
  let veredicto: PatrimonioInversionesV2["veredicto"];
  if (ganancia === 0) veredicto = { texto: "Igual a lo aportado", tono: "neutro", flecha: null };
  else {
    const signo = ganancia > 0 ? "+" : "−";
    // El porcentaje es contra lo aportado; sin costo anotado no hay porcentaje que valga.
    const parte =
      e.aportado > 0 ? ` · ${signo}${fmtPct(Math.abs(ganancia / e.aportado) * 100)} %` : "";
    veredicto = {
      texto: `${signo}${fmt(Math.abs(ganancia))} ${ganancia > 0 ? "sobre" : "bajo"} lo aportado${parte}`,
      tono: ganancia > 0 ? "pos" : "neg",
      flecha: ganancia > 0 ? "sube" : "baja",
    };
  }

  // ── Valor frente a aportes ──────────────────────────────────────────────────────────────
  const trazo = trazoDe(e.historia.slice(-MESES_A_LA_VISTA), fmt);
  const nota = !trazo
    ? "Todavía no hay historia para dibujar: las dos líneas aparecen con el segundo mes de registro."
    : ganancia > 0
      ? `La distancia entre las dos líneas es lo que ganaste: ${fmt(ganancia)}.`
      : ganancia < 0
        ? `La distancia entre las dos líneas es lo que vas perdiendo: ${fmt(-ganancia)}.`
        : "Las dos líneas terminan juntas: vale lo mismo que aportaste.";

  // ── En qué está ─────────────────────────────────────────────────────────────────────────
  const total = e.posiciones.reduce((s, p) => s + Math.max(0, p.valor), 0);
  const porClase = new Map<string, number>();
  for (const p of e.posiciones)
    porClase.set(p.clase, (porClase.get(p.clase) ?? 0) + Math.max(0, p.valor));
  const ordenadas = [...porClase.entries()].sort((a, b) => b[1] - a[1]);
  // Tantas clases como colores; si sobran, las menores van juntas en el último color.
  const propias = ordenadas.length > COLORES.length ? COLORES.length - 1 : ordenadas.length;
  const clases = ordenadas.slice(0, propias);
  // Si no sobra ninguna queda en cero, y una clase en cero no ocupa lugar en la barra.
  clases.push([LAS_DEMAS, ordenadas.slice(propias).reduce((s, [, v]) => s + v, 0)]);
  const colorDe = (clase: string) => {
    const i = clases.findIndex(([c]) => c === clase);
    return COLORES[i === -1 ? COLORES.length - 1 : i]!;
  };
  const conValor = clases.filter(([, v]) => v > 0);
  const parteDe = (v: number) => (total > 0 ? (Math.max(0, v) / total) * 100 : 0);

  const posiciones: PosicionV2[] = [...e.posiciones]
    .sort((a, b) => b.valor - a.valor)
    .map((p) => {
      let rendimiento: PosicionV2["rendimiento"] = null;
      if (p.sinPrecio) rendimiento = { texto: "Sin precio hoy", tono: "neutro" };
      else if (p.aportado > 0) {
        const pct = r1(((p.valor - p.aportado) / p.aportado) * 100);
        rendimiento = {
          texto: `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${fmtPct(Math.abs(pct))} %`,
          tono: pct > 0 ? "pos" : pct < 0 ? "neg" : "neutro",
        };
      }
      return {
        id: p.id,
        nombre: p.nombre,
        detalle: `${p.clase} · ${Math.round(parteDe(p.valor))} %`,
        color: colorDe(p.clase),
        monto: fmt(p.valor),
        rendimiento,
        ...(p.precioConHora ? { precioConHora: p.precioConHora } : {}),
      };
    });

  return {
    ojo: cuantas === 1 ? "1 posición" : `${cuantas} posiciones`,
    valor: e.valor,
    veredicto,
    frenteAAportes: { trazo, nota },
    enQueEsta: {
      tramos: conValor.map(([etiqueta, v]) => ({
        etiqueta,
        ancho: r1(parteDe(v)),
        color: colorDe(etiqueta),
      })),
      descripcion: conValor.map(([c, v]) => `${c} ${Math.round(parteDe(v))} %`).join(", "),
      posiciones,
      verTodas: cuantas > POSICIONES_A_LA_VISTA ? `Ver las ${cuantas}` : null,
    },
    vacio: null,
  };
}
