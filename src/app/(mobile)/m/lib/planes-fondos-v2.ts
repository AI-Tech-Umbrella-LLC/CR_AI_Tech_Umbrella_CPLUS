/**
 * Planes · Fondos de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`planes-fondos-v2.tsx`) no decide un texto, una barra ni un color.
 *
 * La pantalla es la del mockup `Planes-Fondos.dc.html`: cuántos meses de gastos cubren los fondos
 * de defensa, «Meses de gastos cubiertos» (una celda por mes) y cada fondo con su avance.
 *
 * Nada se dimensiona acá: los fondos de emergencia y de paz, sus objetivos y el gasto esencial de
 * un mes son los de `getDefenseFundsReport`; los demás fondos son los frascos de ahorro que se
 * reinician por período (marchamo, mantenimiento…), con la fecha en que vence su período.
 */
import { mesQueLlega } from "./planes-metas-v2";

/** Hasta cuántos días antes un frasco que no llegó a su monto avisa que vence. */
export const DIAS_DE_AVISO = 30;
/** Cuántas celdas de meses se dibujan como máximo. */
export const MESES_A_LA_VISTA = 12;
/** Los colores de las barras de los frascos, en el orden del mockup. */
const COLORES = ["var(--c3)", "var(--c2)", "var(--c4)", "var(--c6)", "var(--c5)"] as const;

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);
const pct = (actual: number, objetivo: number) =>
  objetivo > 0 ? Math.min(100, Math.max(0, Math.round((actual / objetivo) * 100))) : 0;

/** Días de calendario de `desde` a `hasta` (`YYYY-MM-DD`); negativo si ya pasó. */
export function diasHasta(desde: string, hasta: string): number {
  const dia = (iso: string) => {
    const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
    return Date.UTC(a, m - 1, d);
  };
  return Math.round((dia(hasta) - dia(desde)) / 86_400_000);
}

export type TarjetaDeFondo = {
  id: string;
  nombre: string;
  monto: string;
  /** Largo de la barra, 0–100. */
  avance: number;
  /** El color de la barra; `null` es el de la casa (los fondos de defensa). */
  color: string | null;
  /** «65 % de ₡3.600.000» o, si vence pronto, «Faltan ₡125.000 de ₡220.000». */
  detalle: string;
  /** «Sin fecha límite», «Próximo uso: feb 2027» o el aviso «Vence en 13 días». */
  cuando: string;
  /** El «cuando» va como chip de aviso. */
  urgente: boolean;
};

export type PlanesFondosV2 = {
  /** «3 fondos · ₡2.615.000». */
  ojo: string;
  /** «3,9»: los meses que cubren los fondos de defensa; `null` si no se conoce el gasto del mes. */
  cubre: string | null;
  /** Lo mismo, en número: lo usa Patrimonio · Protección para decir cuánto se aguanta sin ingresos. */
  cubreMeses: number | null;
  veredicto: { texto: string; tono: "pos" | "info" | "neutro" };
  /** «Meses de gastos cubiertos»; `null` si no hay con qué medir. */
  meses: {
    /** «₡600.000 por mes». */
    nota: string;
    /** Una celda por mes del objetivo: cuánto de ese mes está cubierto, 0–100. */
    celdas: number[];
    descripcion: string;
  } | null;
  fondos: TarjetaDeFondo[];
  /** Lo que explica el «?» del titular. */
  comoSeCalcula: string;
  /** Lo que se dice si no hay ningún fondo; `null` si hay. */
  vacio: { titulo: string; nota: string } | null;
};

export function planesFondosV2(
  entrada: {
    hoyISO: string;
    /** Lo que se gasta en lo esencial en un mes; 0 si no se conoce. */
    gastoMensual: number;
    /** Los dos fondos de defensa: lo que tienen, su objetivo y si existen. */
    emergencia: { actual: number; objetivo: number; registrado: boolean };
    paz: { actual: number; objetivo: number; registrado: boolean };
    /** Los frascos que se reinician por período, con el día en que vence el período. */
    frascos: {
      id: string;
      nombre: string;
      actual: number;
      objetivo: number;
      vence: string | null;
    }[];
  },
  fmt: (n: number) => string,
  /** «3,9»: un decimal con la puntuación de la casa. */
  fmtMeses: (n: number) => string,
): PlanesFondosV2 {
  const e = entrada;
  const defensa = [
    { id: "emergencia", nombre: "Fondo de emergencia", ...e.emergencia },
    { id: "paz", nombre: "Fondo de paz", ...e.paz },
  ].filter((f) => f.registrado || f.actual > 0);

  const enDefensa = defensa.reduce((s, f) => s + Math.max(0, f.actual), 0);
  const objetivo = e.emergencia.objetivo + e.paz.objetivo;
  const falta = Math.max(0, objetivo - enDefensa);
  const conGasto = e.gastoMensual > 0;
  const cubre = conGasto ? enDefensa / e.gastoMensual : 0;
  const mesesObjetivo = conGasto ? objetivo / e.gastoMensual : 0;
  // «6 meses» si es entero (o casi); si no, con su decimal.
  const enMeses = (n: number) =>
    Math.abs(n - Math.round(n)) < 0.05
      ? `${Math.round(n)} ${plural(Math.round(n), "mes", "meses")}`
      : `${fmtMeses(n)} meses`;

  const veredicto: PlanesFondosV2["veredicto"] = !conGasto
    ? { texto: "Falta saber cuánto gastás en lo esencial", tono: "neutro" }
    : !(objetivo > 0)
      ? { texto: "Todavía no hay un objetivo", tono: "neutro" }
      : falta === 0
        ? { texto: `Objetivo cumplido: ${enMeses(mesesObjetivo)}`, tono: "pos" }
        : { texto: `Objetivo: ${enMeses(mesesObjetivo)} · faltan ${fmt(falta)}`, tono: "info" };

  // ── Meses de gastos cubiertos ───────────────────────────────────────────────────────────
  let meses: PlanesFondosV2["meses"] = null;
  if (conGasto && mesesObjetivo > 0) {
    const cuantas = Math.min(MESES_A_LA_VISTA, Math.max(1, Math.ceil(mesesObjetivo - 0.05)));
    const celdas = Array.from({ length: cuantas }, (_, i) =>
      Math.round(Math.min(1, Math.max(0, cubre - i)) * 100),
    );
    const completos = celdas.filter((c) => c === 100).length;
    const parcial = celdas.find((c) => c > 0 && c < 100);
    const vacios = celdas.filter((c) => c === 0).length;
    meses = {
      nota: `${fmt(e.gastoMensual)} por mes`,
      celdas,
      descripcion: [
        completos > 0
          ? `${completos} ${plural(completos, "mes completo", "meses completos")}`
          : null,
        parcial !== undefined ? `el siguiente al ${parcial} por ciento` : null,
        vacios > 0 ? `${vacios} sin cubrir` : null,
      ]
        .filter(Boolean)
        .join(", "),
    };
  }

  // ── Cada fondo ──────────────────────────────────────────────────────────────────────────
  const fondos: TarjetaDeFondo[] = [
    ...defensa.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      monto: fmt(Math.max(0, f.actual)),
      avance: pct(f.actual, f.objetivo),
      color: null,
      detalle:
        f.objetivo > 0 ? `${pct(f.actual, f.objetivo)} % de ${fmt(f.objetivo)}` : "Sin objetivo",
      cuando: "Sin fecha límite",
      urgente: false,
    })),
    ...e.frascos.map((f, i) => {
      const dias = f.vence ? diasHasta(e.hoyISO, f.vence) : null;
      const leFalta = Math.max(0, f.objetivo - f.actual);
      const urgente = dias !== null && dias <= DIAS_DE_AVISO && leFalta > 0;
      return {
        id: f.id,
        nombre: f.nombre,
        monto: fmt(Math.max(0, f.actual)),
        avance: pct(f.actual, f.objetivo),
        color: COLORES[i % COLORES.length]!,
        detalle: !(f.objetivo > 0)
          ? "Sin objetivo"
          : urgente
            ? `Faltan ${fmt(leFalta)} de ${fmt(f.objetivo)}`
            : `${pct(f.actual, f.objetivo)} % de ${fmt(f.objetivo)}`,
        cuando:
          dias === null
            ? "Sin fecha límite"
            : urgente
              ? dias <= 0
                ? "Vence hoy"
                : `Vence en ${dias} ${plural(dias, "día", "días")}`
              : `Próximo uso: ${mesQueLlega(f.vence!, 0)}`,
        urgente,
      };
    }),
  ];
  const total = enDefensa + e.frascos.reduce((s, f) => s + Math.max(0, f.actual), 0);

  return {
    ojo:
      fondos.length === 0
        ? "Sin fondos"
        : `${plural(fondos.length, "1 fondo", `${fondos.length} fondos`)} · ${fmt(total)}`,
    cubre: conGasto ? fmtMeses(cubre) : null,
    cubreMeses: conGasto ? cubre : null,
    veredicto,
    meses,
    fondos,
    comoSeCalcula: conGasto
      ? `Lo que hay en tus fondos de emergencia y de paz (${fmt(enDefensa)}) entre lo que gastás en lo esencial en un mes (${fmt(e.gastoMensual)}). El objetivo es el de los dos fondos sumados.`
      : "Lo que hay en tus fondos de emergencia y de paz entre lo que gastás en lo esencial en un mes. Todavía no hay gastos esenciales con qué medirlo.",
    vacio:
      fondos.length > 0
        ? null
        : {
            titulo: "Todavía no hay fondos",
            nota: "El primero es el de emergencia: lo que te sostiene si un mes el ingreso no llega.",
          },
  };
}
