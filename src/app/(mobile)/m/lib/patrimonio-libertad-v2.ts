/**
 * Patrimonio · Libertad de `/m` v2 — todo lo que la pantalla escribe. Puro: los componentes
 * (`patrimonio-libertad-v2.tsx` y `el-camino-v2.tsx`) no deciden un texto, un trazo ni un año.
 *
 * La pantalla es la del mockup `Patrimonio-Libertad.dc.html`: el avance hacia el capital
 * objetivo, en qué año se llega, «El camino» (el dato real de los cierres, hoy y la proyección
 * hasta el objetivo) y «Con qué se calcula», con tres aportes para probar.
 *
 * Nada se decide de nuevo: el capital objetivo, el capital que trabaja y el avance son los del
 * motor de patrimonio; los años para llegar con cada aporte son los de la proyección que ya usa
 * el asesor (`yearsToFreedom`). Acá solo se dibuja el camino con esos años.
 */

import { puntoEnLienzo, type PuntoExplorable } from "./explorar-v2";

/** El lienzo del gráfico del mockup: 318 × 120, con el objetivo en 24 y el cero en 110. */
export const LIENZO_DE_LIBERTAD = { x0: 6, x1: 312, objetivo: 24, base: 110 } as const;
/** Cuánto eje sobra después del año de llegada, y cada cuántos años cae un rótulo: como el mockup. */
const HOLGURA_DEL_EJE = 1.15;
const TRAMOS_DEL_EJE = 3;
/** El eje más corto que se dibuja, en años, y el más largo: más allá no se promete un año. */
const EJE_MINIMO = 6;
export const ANIOS_A_LA_VISTA = 80;

const r1 = (n: number) => Math.round(n * 10) / 10;

export type EscenarioDeLibertad = {
  /** «₡210 mil»: lo que dice la píldora. */
  pildora: string;
  llegas: { texto: string; tono: "info" | "pos" | "warn" };
  /** «Con tu aporte actual», «3 años antes». */
  chip: { texto: string; tono: "neu" | "pos" };
  /** El trazo punteado de hoy al objetivo; `null` si no se llega o ya se llegó. */
  proyeccion: string | null;
  /** Dónde cae el punto de llegada sobre la línea del objetivo; `null` si no hay llegada. */
  llegada: number | null;
  /** El dato real, hoy y cada año de la proyección, para explorarlo con el dedo. */
  explorar: PuntoExplorable[];
};

export type PatrimonioLibertadV2 = {
  /** «Capital objetivo ₡285 M». */
  ojo: string;
  /** «5,2»; `null` si no hay objetivo. */
  avance: string | null;
  /** Lo que explica el «?» del titular. */
  queSignifica: string;
  /** El primero es el aporte actual. Vacío si no hay objetivo. */
  escenarios: EscenarioDeLibertad[];
  camino: {
    hoy: { x: number; y: number };
    /** El trazo del dato real: de los cierres guardados hasta hoy; `null` sin cierres. */
    real: string | null;
    /** «Objetivo ₡285 M». */
    objetivo: string;
    eje: string[];
    descripcion: string;
  } | null;
  supuestos: {
    /** «5 % anual». */
    rendimiento: string;
    /** «₡950.000». */
    gasto: string;
    /** «Objetivo: 12,5 veces tu gasto anual. Hoy tenés ₡14.895.000.» */
    nota: string;
  } | null;
  vacio: { titulo: string; nota: string } | null;
};

export type EntradaDeLibertad = {
  hoyISO: string;
  /** El capital objetivo: el de libertad si hay estilo de vida definido; si no, el de independencia. */
  objetivo: number;
  /** El capital que trabaja hoy. */
  capital: number;
  /** El avance que da el motor, de 0 a 1. */
  progreso: number;
  /** El gasto mensual que ese objetivo sostiene. */
  gastoMensual: number;
  /** El rendimiento anual con el que se fija el objetivo, en porcentaje (8). */
  tasaDelObjetivo: number;
  /** El rendimiento anual real que supone la proyección, en porcentaje (5). */
  rendimiento: number;
  /** Los aportes a probar con sus años para llegar (`null`: nunca). El primero es el actual. */
  escenarios: { aporte: number; anios: number | null }[];
  /**
   * El capital que trabajaba en cada cierre guardado, ya en la moneda de la pantalla, en orden.
   * El del mes en curso no se usa: ese punto es el de hoy.
   */
  historia?: readonly { periodo: string; capital: number }[];
};

/** Cuántos años de historia se dibujan como máximo: más atrás el camino se aplasta. */
export const ANIOS_DE_HISTORIA = 10;

export function patrimonioLibertadV2(
  entrada: EntradaDeLibertad,
  fmt: (n: number) => string,
  /** «₡285 M»: el importe abreviado de la casa. */
  fmtCorto: (n: number) => string,
  /** «5,2»: un decimal con la puntuación de la casa. */
  fmtDecimal: (n: number) => string,
): PatrimonioLibertadV2 {
  const e = entrada;
  if (!(e.objetivo > 0))
    return {
      ojo: "Sin objetivo todavía",
      avance: null,
      queSignifica:
        "Es cuánto de tu capital objetivo ya tenés trabajando. Todavía no hay con qué calcular el objetivo.",
      escenarios: [],
      camino: null,
      supuestos: null,
      vacio: {
        titulo: "Falta saber cuánto gastás",
        nota: "Con tus gastos del mes, o con el estilo de vida que querés, sale el capital que necesitás y en qué año llegás.",
      },
    };

  const { x0, x1, objetivo: yObjetivo, base } = LIENZO_DE_LIBERTAD;
  const anioHoy = Number(e.hoyISO.slice(0, 4));
  // Dónde está hoy dentro del año: en diciembre ya pasó casi todo.
  const hoy = anioHoy + (Number(e.hoyISO.slice(5, 7)) - 1) / 12;
  const capital = Math.max(0, e.capital);
  const yaLlego = capital >= e.objetivo;

  // ── El dato real: los cierres anteriores a este mes, como mucho diez años atrás ─────────
  const mesDeHoy = e.hoyISO.slice(0, 7);
  const historia = (e.historia ?? [])
    .filter((h) => h.periodo.slice(0, 7) < mesDeHoy && Number.isFinite(h.capital))
    .map((h) => ({
      cuando: Number(h.periodo.slice(0, 4)) + (Number(h.periodo.slice(5, 7)) - 1) / 12,
      capital: Math.max(0, h.capital),
    }))
    .filter((h) => h.cuando >= anioHoy - ANIOS_DE_HISTORIA);
  // El eje arranca el año del primer cierre (como el mockup, que empieza dos años atrás).
  const anioInicio = Math.min(anioHoy, ...historia.map((h) => Math.floor(h.cuando)));

  // El aporte actual, y solo los que de verdad son más que ese.
  const [actual, ...mas] = e.escenarios;
  const aProbar = actual ? [actual, ...mas.filter((s) => s.aporte > actual.aporte)] : [];
  const cuandoLlega = (anios: number | null) =>
    anios === null || anios > ANIOS_A_LA_VISTA ? null : hoy + anios;
  const llegadaBase = actual ? cuandoLlega(actual.anios) : null;

  // ── El eje: del primer cierre a un poco después de la llegada más lejana, en tres tramos ──
  // El largo es el de siempre (de hoy a la llegada, con su holgura); el dato real entra en esa
  // holgura, como en el mockup (2024 a 2060 con llegada en 2057). Solo si no cabe, se alarga.
  const tramos = (anios: number) =>
    Math.ceil((anios * HOLGURA_DEL_EJE) / TRAMOS_DEL_EJE) * TRAMOS_DEL_EJE;
  const lejos = Math.max(anioHoy, ...aProbar.map((s) => cuandoLlega(s.anios) ?? anioHoy)) - anioHoy;
  const necesario = lejos + (anioHoy - anioInicio);
  const deSiempre = Math.max(EJE_MINIMO, tramos(lejos));
  const alcance = necesario > deSiempre ? tramos(necesario) : deSiempre;
  const x = (anio: number) => r1(x0 + ((x1 - x0) * (anio - anioInicio)) / alcance);
  const y = (cap: number) => r1(base - (base - yObjetivo) * Math.min(1, cap / e.objetivo));
  const aqui = { x: x(hoy), y: y(capital) };
  const real = historia.length
    ? [...historia.map((h) => `${x(h.cuando)} ${y(h.capital)}`), `${aqui.x} ${aqui.y}`]
        .map((p, i) => `${i === 0 ? "M" : "L"}${p}`)
        .join("")
    : null;

  // ── Cada aporte: en qué año se llega y por dónde va el camino ───────────────────────────
  const tasaMensual = e.rendimiento / 100 / 12;
  const escenarios: EscenarioDeLibertad[] = aProbar.map((s, i) => {
    const llega = cuandoLlega(s.anios);
    const esActual = i === 0;
    let llegas: EscenarioDeLibertad["llegas"];
    let chip: EscenarioDeLibertad["chip"] = { texto: "Con tu aporte actual", tono: "neu" };
    if (yaLlego) llegas = { texto: "Ya llegaste", tono: "pos" };
    else if (llega === null)
      llegas = {
        texto: s.anios === null ? "Con este aporte no se llega" : "Faltan más de 80 años",
        tono: "warn",
      };
    else llegas = { texto: `Llegás en ${Math.floor(llega)}`, tono: "info" };

    if (!esActual && !yaLlego) {
      const antes =
        llega !== null && llegadaBase !== null ? Math.floor(llegadaBase) - Math.floor(llega) : null;
      chip =
        antes === null
          ? llega !== null
            ? { texto: "Con este aporte sí se llega", tono: "pos" }
            : { texto: "Tampoco alcanza", tono: "neu" }
          : antes > 0
            ? { texto: `${antes} ${antes === 1 ? "año" : "años"} antes`, tono: "pos" }
            : { texto: "El mismo año", tono: "neu" };
    }

    // El camino: el capital al final de cada año, con el rendimiento supuesto y ese aporte.
    let proyeccion: string | null = null;
    const explorar: PuntoExplorable[] = [
      ...historia.map((h, k) =>
        puntoEnLienzo(
          `r${k}`,
          x(h.cuando),
          y(h.capital),
          `${Math.floor(h.cuando)} · ${fmtCorto(h.capital)} · dato real`,
        ),
      ),
      puntoEnLienzo("hoy", aqui.x, aqui.y, `Hoy · ${fmtCorto(capital)}`),
    ];
    if (!yaLlego && llega !== null && s.anios !== null) {
      const puntos = [`M${aqui.x} ${aqui.y}`];
      for (let k = 1; k < s.anios; k += 1) {
        const crecio = (1 + tasaMensual) ** (12 * k);
        const cap =
          tasaMensual > 0
            ? capital * crecio + (s.aporte * (crecio - 1)) / tasaMensual
            : capital + s.aporte * 12 * k;
        puntos.push(`L${x(hoy + k)} ${y(cap)}`);
        explorar.push(
          puntoEnLienzo(`p${k}`, x(hoy + k), y(cap), `${Math.floor(hoy + k)} · ${fmtCorto(cap)}`),
        );
      }
      puntos.push(`L${x(llega)} ${yObjetivo}`);
      explorar.push(
        puntoEnLienzo(
          "llega",
          x(llega),
          yObjetivo,
          `${Math.floor(llega)} · llegás · ${fmtCorto(e.objetivo)}`,
        ),
      );
      proyeccion = puntos.join("");
    }

    return {
      pildora: fmtCorto(s.aporte),
      llegas,
      chip,
      proyeccion,
      llegada: yaLlego || llega === null ? null : x(llega),
      explorar,
    };
  });

  const veces = e.gastoMensual > 0 ? e.objetivo / (e.gastoMensual * 12) : 0;
  const enteroODecimal = (n: number) =>
    Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : fmtDecimal(n);
  const principal = escenarios[0];

  return {
    ojo: `Capital objetivo ${fmtCorto(e.objetivo)}`,
    avance: fmtDecimal(Math.min(1, Math.max(0, e.progreso)) * 100),
    queSignifica: `Es cuánto de tu capital objetivo ya tenés trabajando: ${fmt(capital)} de ${fmt(e.objetivo)}. El objetivo es el capital que, rindiendo ${enteroODecimal(e.tasaDelObjetivo)} % al año, paga ${fmt(e.gastoMensual)} al mes sin gastarse.`,
    escenarios,
    camino: {
      hoy: aqui,
      real,
      objetivo: `Objetivo ${fmtCorto(e.objetivo)}`,
      eje: Array.from({ length: TRAMOS_DEL_EJE + 1 }, (_, i) =>
        String(anioInicio + (alcance / TRAMOS_DEL_EJE) * i),
      ),
      descripcion: `${real ? `Dato real desde ${anioInicio}. ` : ""}${
        yaLlego
          ? "El capital ya alcanzó el objetivo"
          : principal?.proyeccion
            ? `Capital proyectado hasta alcanzar el objetivo: ${principal.llegas.texto.toLowerCase()}`
            : "El capital de hoy frente al objetivo; con este aporte no hay proyección"
      }`,
    },
    supuestos: {
      rendimiento: `${enteroODecimal(e.rendimiento)} % anual`,
      gasto: fmt(e.gastoMensual),
      nota: `${veces > 0 ? `Objetivo: ${enteroODecimal(veces)} veces tu gasto anual. ` : ""}Hoy tenés ${fmt(capital)}.`,
    },
    vacio: null,
  };
}
