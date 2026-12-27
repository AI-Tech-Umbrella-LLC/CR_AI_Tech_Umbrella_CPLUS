/**
 * «Tu ruta» (H-11) — todo lo que la sección de Hoy · Progreso escribe. Puro: el componente
 * (`ruta-v2.tsx`) no decide un texto, un estado ni un enlace.
 *
 * Las cinco etapas y cuál es la actual salen del motor de acciones (`buildStage`): son una
 * escalera, y la actual es la primera que todavía no se cumple. Acá no se decide ninguna etapa;
 * se dice qué falta, con la cifra de la persona, y se propone un solo lugar a dónde ir.
 *
 * El servicio del plan nunca falla: si una fuente se cae, la reemplaza por un valor neutro (flujo
 * en cero, fondos completos, ningún aporte) y ese valor cambia la etapa. Por eso cada etapa se
 * confirma contra la fuente que la decide; si no coinciden, no hay sección.
 *
 * El flujo libre es el del PRESUPUESTO, no lo que de verdad entró y salió: los textos lo dicen.
 */
import { formatDecimal, formatMoney } from "@/lib/format";
import { CONCENTRACION_ALTA } from "@/lib/insights/detectors";
import { STAGE_LABELS } from "@/modules/actions/engine/action-engine";
import type { ActionPlan, Stage } from "@/modules/actions/types";
import { DEBT_INVEST_THRESHOLD } from "@/modules/wealth/engine/surplus-decision";

export type LecturaDeLaRuta = {
  plan: Pick<ActionPlan, "stage" | "inputs" | "currency">;
  base: {
    /** La moneda de visualización: la de estas cifras y la que tiene que traer el plan. */
    moneda: string;
    flujoLibre: number;
    ingreso: number;
    /** «noviembre» si las cifras todavía son las del mes cerrado; `null` si son del mes en curso. */
    mesCerrado: string | null;
    /** El mes en curso no tiene presupuesto de gastos: su flujo libre sale inflado. */
    incompleto: boolean;
  };
  /** Los fondos de defensa, con SU moneda: la principal, que puede no ser la de visualización. */
  fondos: {
    activeFund: "emergency" | "peace" | "done";
    emergency: { gap: number };
    peace: { gap: number };
    currency: string;
  };
  /** Cuántas posiciones tienen aporte mensual. Solo se lee en la etapa 4; `null` si no se pudo. */
  posicionesConAporte: number | null;
  /**
   * Cuántas posiciones hay y cuánto pesa la mayor (0–1). Solo se lee en la etapa 5; `null` si no se
   * pudo. Va del portafolio y no de los avisos: un aviso descartado no reparte el portafolio.
   */
  portafolio: { posiciones: number; mayor: number } | null;
  /** ¿El plan de la persona incluye Crecimiento? Sin él no se la manda a una pantalla bloqueada. */
  conCrecimiento: boolean;
};

export type EstadoDeEtapa = "hecha" | "actual" | "futura";

export type EtapaDeLaRuta = {
  nivel: number;
  nombre: string;
  /** Qué pide, en infinitivo: vale igual para una etapa cumplida y para una que falta. */
  condicion: string;
  estado: EstadoDeEtapa;
  /** El estado dicho con palabras: nunca va solo en el color. */
  dice: string;
};

export type RutaV2 = {
  /** «Etapa 2 de 5», o «Las cinco cumplidas». */
  avance: string;
  /** El nombre de la etapa actual. */
  etapa: string;
  falta: string;
  accion: { texto: string; href: string };
  etapas: EtapaDeLaRuta[];
};

const TASA_CARA = formatDecimal(DEBT_INVEST_THRESHOLD * 100, 0);
const PESO_ALTO = formatDecimal(CONCENTRACION_ALTA * 100, 0);

/** Qué pide cada etapa, en el orden de `STAGE_LABELS`. */
const CONDICIONES = [
  "Que tu presupuesto del mes deje plata a favor.",
  "Completar los fondos de emergencia y de paz.",
  `No tener deudas con una tasa mayor al ${TASA_CARA} % anual.`,
  "Tener al menos un aporte mensual automático a una inversión.",
  `Que ninguna posición llegue al ${PESO_ALTO} % de tu portafolio.`,
];

const DICE: Record<EstadoDeEtapa, string> = {
  hecha: "Cumplida",
  actual: "Ahora",
  futura: "Después",
};

const VER_METAS = { texto: "Ver tus metas", href: "/m/metas" };

/** «24», «12,5»: sin decimales que no dicen nada. */
const tasa = (n: number) => formatDecimal(n, Number.isInteger(n) ? 0 : 1);

/** Con una sola posición el motor no señala nada, pero tampoco hay un reparto que dar por cumplido. */
const conReparto = (p: LecturaDeLaRuta["portafolio"]) => (p?.posiciones ?? 0) > 1;

/** ¿La etapa del plan es la que dan sus fuentes, leídas aparte? */
function seConfirma(e: LecturaDeLaRuta): boolean {
  const { level, blockers } = e.plan.stage;
  if (e.base.incompleto || e.plan.currency !== e.base.moneda) return false;
  if (e.base.flujoLibre > 0 !== level > 1) return false;
  if (level === 1) return true;
  if ((e.fondos.activeFund === "done") !== level > 2) return false;
  if (level === 3) return e.plan.inputs.expensiveDebt !== null;
  if (level === 4) return e.posicionesConAporte === 0;
  if (level === 5) {
    if (!e.portafolio) return false;
    const concentra = conReparto(e.portafolio) && e.portafolio.mayor >= CONCENTRACION_ALTA;
    return concentra === blockers.length > 0;
  }
  return true;
}

function flujoEnContra(e: LecturaDeLaRuta): Pick<RutaV2, "falta" | "accion"> {
  const { flujoLibre, ingreso, mesCerrado } = e.base;
  if (ingreso <= 0) {
    return {
      falta:
        "Tu presupuesto todavía no tiene ingresos. Con ellos se ve si el mes deja plata a favor.",
      accion: { texto: "Agregar un ingreso", href: "/m/ingresos?administrar=1" },
    };
  }
  // Sin el signo: en un renglón angosto el «−» se queda solo al final de la línea.
  const cuanto =
    flujoLibre < 0
      ? `${formatMoney(-flujoLibre, e.plan.currency)} por debajo de cero`
      : `en ${formatMoney(0, e.plan.currency)}`;
  return {
    falta: `${
      mesCerrado
        ? `Tu presupuesto de ${mesCerrado} quedó ${cuanto}.`
        : `Tu presupuesto del mes queda ${cuanto}.`
    } Pasás de etapa cuando quede algo a favor.`,
    accion: { texto: "Revisar tus gastos", href: "/m/gastos" },
  };
}

function fondoPorCompletar({ fondos }: LecturaDeLaRuta): Pick<RutaV2, "falta" | "accion"> {
  const esPaz = fondos.activeFund === "peace";
  const brecha = formatMoney((esPaz ? fondos.peace : fondos.emergency).gap, fondos.currency);
  return {
    falta:
      `Te faltan ${brecha} para completar tu fondo de ${esPaz ? "paz" : "emergencia"}.` +
      (!esPaz && fondos.peace.gap > 0 ? " Después sigue el de paz." : ""),
    accion: { texto: "Ver tus fondos", href: "/m/fondos" },
  };
}

function deudaCara(e: LecturaDeLaRuta): Pick<RutaV2, "falta" | "accion"> {
  const d = e.plan.inputs.expensiveDebt!;
  const otras = e.plan.stage.blockers.length - 1;
  return {
    falta:
      `Te falta terminar de pagar «${d.name}»: ${formatMoney(d.balance, e.plan.currency)} al ${tasa(d.apr)} % anual.` +
      (otras > 0
        ? ` ${otras === 1 ? "Hay otra deuda" : `Hay otras ${otras} deudas`} por encima del ${TASA_CARA} %.`
        : ""),
    accion: { texto: "Ver tus deudas", href: "/m/deudas" },
  };
}

function primerAporte(e: LecturaDeLaRuta): Pick<RutaV2, "falta" | "accion"> {
  const { flujoLibre, mesCerrado } = e.base;
  const monto = formatMoney(flujoLibre, e.plan.currency);
  const libre = mesCerrado
    ? `Tu presupuesto de ${mesCerrado} dejó ${monto} libres.`
    : `Tu presupuesto del mes deja ${monto} libres.`;
  return e.conCrecimiento
    ? {
        falta: `Te falta un aporte mensual automático a una inversión. ${libre}`,
        accion: { texto: "Programar un aporte", href: "/m/inversiones?administrar=1" },
      }
    : {
        falta: `Esta etapa se cumple con un aporte mensual a una inversión, y tu plan no incluye inversiones. ${libre}`,
        accion: VER_METAS,
      };
}

function repartoDelPortafolio(e: LecturaDeLaRuta): Pick<RutaV2, "falta" | "accion"> {
  const mayor = e.portafolio?.mayor ?? 0;
  const pendiente = !conReparto(e.portafolio) || mayor >= CONCENTRACION_ALTA;
  if (!e.conCrecimiento) {
    return {
      falta: pendiente
        ? "Esta etapa mira el reparto de tus inversiones, y tu plan no las incluye."
        : "Si algo cambia en tus números, lo vas a ver acá.",
      accion: VER_METAS,
    };
  }
  if (!pendiente) {
    return {
      falta: "Si algo cambia en tus números, lo vas a ver acá.",
      accion: { texto: "Ver tu libertad financiera", href: "/m/libertad" },
    };
  }
  return {
    falta: conReparto(e.portafolio)
      ? `Una sola posición es el ${formatDecimal(mayor * 100, 0)} % de tu portafolio. La etapa se cumple cuando baje del ${PESO_ALTO} %.`
      : "Tenés una sola posición. El reparto se mide a partir de la segunda.",
    accion: { texto: "Revisar tu portafolio", href: "/m/inversiones" },
  };
}

const QUE_FALTA: Record<Stage["level"], (e: LecturaDeLaRuta) => Pick<RutaV2, "falta" | "accion">> =
  {
    1: flujoEnContra,
    2: fondoPorCompletar,
    3: deudaCara,
    4: primerAporte,
    5: repartoDelPortafolio,
  };

/** La sección, o `null` si la etapa del plan no se pudo confirmar. */
export function rutaV2(e: LecturaDeLaRuta): RutaV2 | null {
  if (!seConfirma(e)) return null;
  const { level, label, blockers } = e.plan.stage;
  const completa =
    level === STAGE_LABELS.length && blockers.length === 0 && conReparto(e.portafolio);

  return {
    avance: completa ? "Las cinco cumplidas" : `Etapa ${level} de ${STAGE_LABELS.length}`,
    etapa: label,
    ...QUE_FALTA[level](e),
    etapas: STAGE_LABELS.map((nombre, i) => {
      const nivel = i + 1;
      const estado: EstadoDeEtapa =
        nivel < level || completa ? "hecha" : nivel === level ? "actual" : "futura";
      return { nivel, nombre, condicion: CONDICIONES[i] ?? "", estado, dice: DICE[estado] };
    }),
  };
}
