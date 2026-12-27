/**
 * Planes · Metas de `/m` v2 — todo lo que la pantalla escribe, y la cuenta del simulador. Puro: lo
 * usan el servidor (para armar la pantalla) y el navegador (para mover el deslizador sin volver al
 * servidor).
 *
 * La pantalla es la del mockup `Planes-Metas.dc.html`: lo ahorrado contra el total de las metas,
 * si van a tiempo, un anillo por meta con cuándo llega y el simulador «¿Y si le sumás?».
 *
 * Nada se decide de nuevo: si una meta con fecha va a tiempo lo dice el motor de prioridades
 * (`requiredMonthly`: lo que hay que aportar al mes para llegar en su fecha); la meta del
 * simulador es la más rezagada (`rankSavingsGoalsByLag`). Lo único propio es la cuenta de «llega
 * en»: lo que falta entre lo que se aporta por mes.
 */

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** Los colores de los anillos, en el orden del mockup; después siguen los del resto de la paleta. */
const COLORES = [null, "var(--c2)", "var(--c4)", "var(--c3)", "var(--c6)", "var(--c5)"] as const;

/** «jun 2028»: el mes que cae `meses` después del de `hoyISO`. */
export function mesQueLlega(hoyISO: string, meses: number): string {
  const indice = Number(hoyISO.slice(5, 7)) - 1 + meses;
  return `${MESES[((indice % 12) + 12) % 12]!} ${Number(hoyISO.slice(0, 4)) + Math.floor(indice / 12)}`;
}

/** Cuántos meses faltan aportando `aporte` por mes; `null` si no se aporta nada. */
export function mesesParaLlegar(falta: number, aporte: number): number | null {
  if (!(falta > 0)) return 0;
  return aporte > 0 ? Math.ceil(falta / aporte) : null;
}

/** Un número «redondo» (1, 2 o 5 por una potencia de diez) que no pasa de `n`. */
export function redondoHacia(n: number): number {
  if (!(n > 0)) return 0;
  const potencia = Math.pow(10, Math.floor(Math.log10(n)));
  const cabeza = n / potencia;
  return (cabeza >= 5 ? 5 : cabeza >= 2 ? 2 : 1) * potencia;
}

export type MetaDeEntrada = {
  id: string;
  nombre: string;
  /** 0 si es un sobre de ahorro sin objetivo. */
  objetivo: number;
  ahorrado: number;
  /** Lo que se planea aportar por mes. */
  aporte: number;
  /** Lo que hay que aportar por mes para llegar en su fecha; sin fecha, no hay. */
  requerido?: number;
  /** `YYYY-MM-DD`, si la meta tiene fecha. */
  fecha?: string | null;
};

export type TarjetaDeMeta = {
  id: string;
  nombre: string;
  /** 0–100; `null` en un sobre sin objetivo (no hay contra qué medir). */
  avance: number | null;
  /** El color del anillo; `null` es el de la casa. */
  color: string | null;
  /** «₡510.000 de ₡600.000». */
  detalle: string;
  /** «₡20.000 al mes · llega en may 2027». */
  nota: string;
};

export type SimuladorDeMeta = {
  id: string;
  nombre: string;
  /** «¿Y si le sumás?». */
  pregunta: string;
  falta: number;
  aporte: number;
  /** El recorrido del deslizador: de 0 a `maximo`, de a `paso`, arrancando en `inicial`. */
  maximo: number;
  paso: number;
  inicial: number;
  color: string | null;
};

export type PlanesMetasV2 = {
  /** «3 metas activas». */
  ojo: string;
  /** «Ahorrado para tus metas · 65 % del total». */
  etiqueta: string;
  ahorrado: number;
  veredicto: { texto: string; tono: "pos" | "aviso" | "neutro" };
  /** Cuántas metas con objetivo no llegan con su aporte: la insignia de Planes en la barra. */
  atrasadas: number;
  metas: TarjetaDeMeta[];
  simulador: SimuladorDeMeta | null;
  /** Lo que se dice si no hay ninguna meta; `null` si hay. */
  vacio: { titulo: string; nota: string } | null;
};

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** ¿Le alcanza el aporte para llegar en su fecha? Sin fecha no hay cómo llegar tarde. */
function vaATiempo(m: MetaDeEntrada): boolean {
  if (m.ahorrado >= m.objetivo) return true;
  if (!(m.aporte > 0)) return false;
  // La misma tolerancia de un céntimo del motor de prioridades.
  return m.requerido === undefined || m.aporte + 0.01 >= m.requerido;
}

export function planesMetasV2(
  entrada: {
    hoyISO: string;
    /** Todas las metas y sobres de ahorro, ya en la moneda de la cuenta. */
    metas: MetaDeEntrada[];
    /** El id de la meta más rezagada, según `rankSavingsGoalsByLag`. */
    masRezagada: string | null;
  },
  fmt: (n: number) => string,
): PlanesMetasV2 {
  const e = entrada;
  // Primero las metas con objetivo, en el orden en que llegaron; los sobres sin objetivo, al final.
  const conObjetivo = e.metas.filter((m) => m.objetivo > 0);
  const sobres = e.metas.filter((m) => !(m.objetivo > 0));
  const n = conObjetivo.length;

  const ahorrado = conObjetivo.reduce((s, m) => s + Math.max(0, m.ahorrado), 0);
  const objetivo = conObjetivo.reduce((s, m) => s + m.objetivo, 0);
  const aporte = conObjetivo.reduce((s, m) => s + Math.max(0, m.aporte), 0);
  const atrasadas = conObjetivo.filter((m) => !vaATiempo(m)).length;

  let veredicto: PlanesMetasV2["veredicto"];
  if (n === 0) veredicto = { texto: "Todavía no hay metas con objetivo", tono: "neutro" };
  else if (atrasadas === 0)
    veredicto = {
      texto: `${plural(n, "Va a tiempo", `Las ${n} van a tiempo`)} con ${fmt(aporte)} al mes`,
      tono: "pos",
    };
  else
    veredicto = {
      texto:
        n === 1
          ? "Necesita más aporte para llegar a tiempo"
          : `${atrasadas} de ${n} ${plural(atrasadas, "necesita", "necesitan")} más aporte`,
      tono: "aviso",
    };

  const tarjeta = (m: MetaDeEntrada, i: number): TarjetaDeMeta => {
    const color = COLORES[i % COLORES.length] ?? null;
    if (!(m.objetivo > 0))
      return {
        id: m.id,
        nombre: m.nombre,
        avance: null,
        color,
        detalle: `${fmt(Math.max(0, m.ahorrado))} ahorrados`,
        nota: m.aporte > 0 ? `${fmt(m.aporte)} al mes · sin objetivo` : "Sin objetivo",
      };
    const falta = Math.max(0, m.objetivo - m.ahorrado);
    const meses = mesesParaLlegar(falta, m.aporte);
    const nota =
      falta === 0
        ? "Meta cumplida"
        : meses === null
          ? "Sin aporte mensual"
          : vaATiempo(m)
            ? `${fmt(m.aporte)} al mes · llega en ${mesQueLlega(e.hoyISO, meses)}`
            : // Va tarde: cuándo llega así, y cuánto pide llegar en su fecha.
              `Llega en ${mesQueLlega(e.hoyISO, meses)} · necesita ${fmt(m.requerido ?? 0)} al mes`;
    return {
      id: m.id,
      nombre: m.nombre,
      avance: Math.min(100, Math.max(0, Math.round((m.ahorrado / m.objetivo) * 100))),
      color,
      detalle: `${fmt(Math.max(0, m.ahorrado))} de ${fmt(m.objetivo)}`,
      nota,
    };
  };
  const metas = [...conObjetivo, ...sobres].map(tarjeta);

  // ── El simulador: la meta más rezagada que todavía no se cumplió ────────────────────────
  const elegida =
    conObjetivo.find((m) => m.id === e.masRezagada && m.ahorrado < m.objetivo) ??
    conObjetivo.find((m) => m.ahorrado < m.objetivo) ??
    null;
  let simulador: SimuladorDeMeta | null = null;
  if (elegida) {
    const falta = elegida.objetivo - elegida.ahorrado;
    // El deslizador llega hasta una vez y media el aporte de hoy, en un número redondo, en veinte
    // pasos (₡70.000 al mes → hasta ₡100.000 de a ₡5.000, como en el mockup). Sin aporte, se mide
    // contra lo que haría falta para llegar en un año.
    const maximo = redondoHacia(elegida.aporte > 0 ? elegida.aporte * 1.5 : falta / 12);
    const paso = maximo / 20;
    simulador = {
      id: elegida.id,
      nombre: elegida.nombre,
      // El mockup dice «¿Y si le sumás al viaje?»: un apodo que no se puede sacar del nombre. La
      // meta se nombra entera en el renglón de abajo; la pregunta queda corta, en un renglón.
      pregunta: "¿Y si le sumás?",
      falta,
      aporte: Math.max(0, elegida.aporte),
      maximo,
      paso,
      inicial: paso * 5,
      color: metas.find((t) => t.id === elegida.id)?.color ?? null,
    };
  }

  return {
    ojo: n === 0 ? "Sin metas" : plural(n, "1 meta activa", `${n} metas activas`),
    etiqueta:
      objetivo > 0
        ? `Ahorrado para tus metas · ${Math.round((ahorrado / objetivo) * 100)} % del total`
        : "Ahorrado para tus metas",
    ahorrado,
    veredicto,
    atrasadas,
    metas,
    simulador,
    vacio:
      e.metas.length > 0
        ? null
        : {
            titulo: "Todavía no hay metas",
            nota: "Creá la primera: un monto, cuánto le ponés por mes y, si querés, una fecha.",
          },
  };
}

/**
 * Lo que dice el simulador con `extra` de más por mes: cuándo llega y cuánto antes que hoy. La
 * misma cuenta del mockup: lo que falta entre lo que se aporta, redondeado hacia arriba.
 */
export function simularAporte(
  s: Pick<SimuladorDeMeta, "falta" | "aporte">,
  extra: number,
  hoyISO: string,
): { llega: string | null; antes: string; mejora: boolean } {
  const base = mesesParaLlegar(s.falta, s.aporte);
  const meses = mesesParaLlegar(s.falta, s.aporte + extra);
  if (meses === null) return { llega: null, antes: "Sin aporte", mejora: false };
  const llega = mesQueLlega(hoyISO, meses);
  // Sin aporte hoy no hay «antes» que medir: con algo de más, la meta empieza a tener fecha.
  if (base === null) return { llega, antes: "Empieza a avanzar", mejora: true };
  const antes = base - meses;
  return antes > 0
    ? { llega, antes: `${antes} ${plural(antes, "mes", "meses")} antes`, mejora: true }
    : { llega, antes: "Sin cambio", mejora: false };
}
