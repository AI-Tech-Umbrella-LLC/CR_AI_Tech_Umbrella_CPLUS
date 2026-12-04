/**
 * Hoy · Acciones de `/m` v2 — todo lo que la pantalla escribe. Puro: los componentes
 * (`hoy-acciones-v2.tsx`, `accion-v2.tsx`) no deciden un texto, un tono ni un ícono.
 *
 * La pantalla es la del mockup `Hoy-Acciones.dc.html` y el detalle es la página empujada de
 * `Movimiento.dc.html` («Hoy · Acción»). Las acciones son las del motor de siempre
 * (`modules/actions`): acá no se genera ni se reordena ninguna, solo se les da la forma del mockup.
 */
import type { Action, ActionPlan } from "@/modules/actions/types";

import { ojoDeHoy } from "./hoy-panel-v2";
import { aRutaMobile } from "./rutas-web-a-mobile";

export type TonoDeAccion = "warn" | "info" | "pos";
export type IconoDeAccion = "rayo" | "calendario" | "tendencia" | "escudo";

type Familia = {
  tono: TonoDeAccion;
  icono: IconoDeAccion;
  /** El verbo de la píldora de la tarjeta: una palabra, a lo sumo dos. */
  verbo: string;
  /** El botón principal del detalle: el verbo con su objeto. */
  paso: string;
};

/**
 * A qué familia pertenece una acción: de ahí salen su color, su ícono y su verbo. La familia la
 * dan el motor que la generó (`source`) y su dominio (`kind`), que es lo que el motor publica.
 *
 * El criterio de color es el del mockup: ocre para lo que ya se salió de lo previsto y pide
 * orden, azul para lo que hay que atender o proteger, verde para lo que hace ganar.
 */
export function familiaDe(action: Pick<Action, "source" | "kind">): Familia {
  if (action.source === "surplus")
    return { tono: "pos", icono: "tendencia", verbo: "Programar", paso: "Programar el abono" };
  if (action.source === "control") {
    if (action.kind === "deuda")
      return { tono: "pos", icono: "tendencia", verbo: "Pausar", paso: "Pausar la meta" };
    if (action.kind === "crecer")
      return { tono: "pos", icono: "tendencia", verbo: "Evaluar", paso: "Evaluar la inversión" };
    return { tono: "warn", icono: "rayo", verbo: "Ajustar", paso: "Ajustar el aporte" };
  }
  switch (action.kind) {
    case "orden":
      return { tono: "warn", icono: "rayo", verbo: "Balancear", paso: "Balancear los sobres" };
    case "deuda":
      return { tono: "info", icono: "calendario", verbo: "Revisar", paso: "Revisar la deuda" };
    case "proteger":
      return { tono: "info", icono: "escudo", verbo: "Definir aporte", paso: "Definir el aporte" };
    default:
      return { tono: "pos", icono: "tendencia", verbo: "Revisar", paso: "Revisar el portafolio" };
  }
}

/**
 * El chip de la tarjeta dice el impacto. Verde cuando el impacto es lo que se GANA al hacerla
 * (las acciones que nacen de comparar escenarios: «₡19.000 de interés que no pagás»); neutro
 * cuando describe la situación («₡8.500 por encima del sobre», «Brecha de ₡400.000»).
 */
export function tonoDelChip(action: Pick<Action, "source">): "pos" | "neu" {
  return action.source === "surplus" || action.source === "control" ? "pos" : "neu";
}

/** La dirección del detalle de una acción. La clave viaja codificada: lleva `:` y puede llevar más. */
export function hrefDeAccion(clave: string): string {
  return `/m/mis-acciones?accion=${encodeURIComponent(clave)}`;
}

export type TarjetaDeAccion = {
  clave: string;
  titulo: string;
  /** Por qué importa, con su dato. */
  por: string;
  tono: TonoDeAccion;
  icono: IconoDeAccion;
  chip: { texto: string; tono: "pos" | "neu" };
  verbo: string;
  /** La primera lleva la píldora llena (`go`): es la que se propone hacer ya. */
  principal: boolean;
  href: string;
};

export type HoyAccionesV2 = {
  ojo: string;
  /** «3 pendientes», «1 pendiente», «Al día». */
  pendientes: string;
  tarjetas: TarjetaDeAccion[];
  /** «2 acciones hechas esta semana»; `null` si esta semana todavía no se hizo ninguna. */
  hechas: string | null;
};

/** Las acciones que se proponen hoy, en el orden del motor: la principal y las de «ahora». */
export function accionesDeHoy(plan: Pick<ActionPlan, "hero" | "now">): Action[] {
  return [...(plan.hero ? [plan.hero] : []), ...plan.now].filter((a) => !a.locked);
}

/** El lunes de la semana de `hoyISO`, en `YYYY-MM-DD`. La semana va de lunes a domingo. */
export function lunesDe(hoyISO: string): string {
  const [y, m, d] = hoyISO.split("-").map(Number);
  const fecha = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  const desdeLunes = (fecha.getUTCDay() + 6) % 7;
  fecha.setUTCDate(fecha.getUTCDate() - desdeLunes);
  return fecha.toISOString().slice(0, 10);
}

/** Cuántas de esas fechas (`YYYY-MM-DD`, ya en la zona de la persona) caen en la semana de hoy. */
export function hechasEstaSemana(fechas: string[], hoyISO: string): number {
  const lunes = lunesDe(hoyISO);
  return fechas.filter((f) => f >= lunes && f <= hoyISO).length;
}

export function hoyAccionesV2(
  plan: Pick<ActionPlan, "hero" | "now">,
  /** El día en que se marcó hecha cada acción, en la zona de la persona. */
  fechasHechas: string[],
  hoyISO: string,
): HoyAccionesV2 {
  const acciones = accionesDeHoy(plan);
  const n = hechasEstaSemana(fechasHechas, hoyISO);
  return {
    ojo: ojoDeHoy(hoyISO),
    pendientes:
      acciones.length === 0
        ? "Al día"
        : acciones.length === 1
          ? "1 pendiente"
          : `${acciones.length} pendientes`,
    tarjetas: acciones.map((a, i) => {
      const familia = familiaDe(a);
      return {
        clave: a.key,
        titulo: a.title,
        por: a.why,
        tono: familia.tono,
        icono: familia.icono,
        chip: { texto: a.impact.label, tono: tonoDelChip(a) },
        verbo: familia.verbo,
        principal: i === 0,
        href: hrefDeAccion(a.key),
      };
    }),
    hechas:
      n === 0 ? null : n === 1 ? "1 acción hecha esta semana" : `${n} acciones hechas esta semana`,
  };
}

export type DetalleDeAccion = {
  clave: string;
  titulo: string;
  por: string;
  /** Lo que cambia si se hace y lo que pide hacerla: dos renglones, etiqueta y dato. */
  filas: { etiqueta: string; dato: string }[];
  /** Por qué esto va primero, en texto llano (el motor lo escribe con negritas de markdown). */
  nota: string;
  /** El botón principal y a dónde lleva: la pantalla de la app donde se hace. */
  paso: string;
  href: string;
};

/**
 * La acción que se pidió ver, buscada entre las que el plan propone hoy o más adelante. Una clave
 * que ya no está (se hizo, se descartó, dejó de aplicar) da `null`: la pantalla vuelve a la lista.
 */
export function buscarAccion(
  plan: Pick<ActionPlan, "hero" | "now" | "later">,
  clave: string,
): Action | null {
  const todas = [...(plan.hero ? [plan.hero] : []), ...plan.now, ...plan.later];
  return todas.find((a) => a.key === clave && !a.locked) ?? null;
}

export function detalleDeAccion(action: Action): DetalleDeAccion {
  return {
    clave: action.key,
    titulo: action.title,
    por: action.why,
    filas: [
      { etiqueta: "Lo que cambia", dato: action.impact.label },
      { etiqueta: "Lo que pide", dato: action.effort },
    ],
    nota: action.teach.replace(/\*\*?/g, ""),
    paso: familiaDe(action).paso,
    href: aRutaMobile(action.route),
  };
}
